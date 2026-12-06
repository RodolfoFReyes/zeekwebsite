#!/usr/bin/env node
// Builds the Instagram feed for the site at deploy time. Runs in GitHub Actions
// (see .github/workflows/deploy.yml); no dependencies, Node 22+.
//
//   node scripts/instagram-feed.mjs                     fetch posts (own + accepted collabs) -> <SITE_DIR>/instagram/
//   node scripts/instagram-feed.mjs --live <site-url>   same, and if Instagram fails, copy the
//                                                       feed from the live site instead; also
//                                                       reports whether posts changed vs. live
//   node scripts/instagram-feed.mjs --mock              sample posts, no token needed
//
// Env: IG_ACCESS_TOKEN  Business Integration System User token from the Meta app's
//                       "API setup with Unified login" (Instagram API with Unified Login).
//                       It doesn't expire, so there is no refresh step.
//      IG_USERNAME      which account to show if the token covers several (default: the first)
//      SITE_DIR         where to write (default: repo root)
//      IG_MAX_ITEMS (default 12), IG_API_VERSION (default v27.0), GITHUB_OUTPUT (set by Actions).
//
// The feed and images are deployed straight to GitHub Pages and never committed,
// so deleted posts leave no trace in the repo's history. Instagram's image links
// expire after a few days, which is why images are copied rather than hot-linked.

import { appendFile, mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(process.env.SITE_DIR || fileURLToPath(new URL('..', import.meta.url)));
const FEED_DIR = path.join(ROOT, 'instagram');
const FEED_FILE = path.join(FEED_DIR, 'feed.json');
// Image paths in the feed are relative to feed.json, which is how the widget resolves them.
const MEDIA_DIR = path.join(FEED_DIR, 'media');

const GRAPH_HOST = 'https://graph.facebook.com';
const API_VERSION = process.env.IG_API_VERSION || 'v27.0';
// The feed only needs instagram_basic; Unified Login always adds instagram_manage_messages.
const EXPECTED_PERMISSIONS = new Set(['instagram_basic', 'instagram_manage_messages', 'public_profile']);
const MAX_ITEMS = Math.min(50, Math.max(1, Number(process.env.IG_MAX_ITEMS) || 12));
const TIMEOUT_MS = 15_000;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
// Raster formats only: an SVG served from the site's own domain could carry script.
const IMAGE_TYPES = { 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/png': 'png' };
const MEDIA_PATH = /^media\/[\w-]+\.(jpg|webp|png)$/;

class InstagramError extends Error {
  constructor(message, code) {
    super(message);
    this.code = code; // 190 = invalid or expired token
  }
}

async function getJson(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.error) {
    throw new InstagramError(body.error?.message || `HTTP ${res.status} from ${new URL(url).host}`, body.error?.code);
  }
  return body;
}

function graphUrl(p, token, params = {}) {
  const url = new URL(`${GRAPH_HOST}/${API_VERSION}/${p}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  url.searchParams.set('access_token', token);
  return url;
}

function requireToken() {
  const token = process.env.IG_ACCESS_TOKEN?.trim();
  if (!token) throw new Error('IG_ACCESS_TOKEN is not set. Add it as a repository secret (see README).');
  return token;
}

async function setOutput(name, value) {
  if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `${name}=${value}\n`);
}

// --- Instagram -------------------------------------------------------------

// With a Unified Login token, /me is a system user; the Instagram accounts it can
// read are listed separately.
async function resolveAccount(token) {
  const { data = [] } = await getJson(graphUrl('me/assigned_instagram_accounts', token, { fields: 'id,username' }));
  const wanted = process.env.IG_USERNAME?.trim().replace(/^@/, '').toLowerCase();
  const account = wanted ? data.find((a) => a.username?.toLowerCase() === wanted) : data[0];
  if (!account) {
    throw new Error(wanted
      ? `The token doesn't cover @${wanted} (it covers: ${data.map((a) => '@' + a.username).join(', ') || 'no accounts'}).`
      : 'The token has no Instagram accounts assigned. Regenerate it and share the Instagram account during login.');
  }
  if (!wanted && data.length > 1) console.log(`Token covers ${data.length} accounts; using @${account.username} (set IG_USERNAME to choose).`);
  return account;
}

// Safety check: report what the token can actually do, and warn about anything
// beyond what the feed needs. Never fatal.
async function checkPermissions(token) {
  try {
    const { data = [] } = await getJson(graphUrl('me/permissions', token));
    const granted = data.filter((p) => p.status === 'granted').map((p) => p.permission);
    const extra = granted.filter((p) => !EXPECTED_PERMISSIONS.has(p));
    console.log(`Token permissions: ${granted.join(', ') || '(none reported)'}`);
    if (extra.length) {
      console.log(`::warning::The Instagram token has permissions the feed doesn't need: ${extra.join(', ')}. Remove them from the app's Unified Login configuration and generate a new token.`);
    }
  } catch (err) {
    console.log(`Could not list token permissions (not fatal): ${err.message}`);
  }
}

const shortcodeOf = (permalink) => permalink?.match(/instagram\.com\/(?:[\w.]+\/)?(?:p|reel|tv)\/([\w-]+)/)?.[1] ?? null;

// Posts hidden by hand: comma-separated shortcodes (the part after /p/ or /reel/ in
// the post's link), from the IG_HIDE repository variable.
const HIDDEN = new Set((process.env.IG_HIDE ?? '').split(/[\s,]+/).filter(Boolean));

// Trial reels are shown only to non-followers and never appear on the profile, so
// they're excluded. The API has no "trial" flag; the signal is is_shared_to_feed,
// which is false for reels that aren't on the account's feed.
function exclusionReason(m) {
  if (HIDDEN.has(shortcodeOf(m.permalink))) return 'hidden (IG_HIDE)';
  if (m.is_shared_to_feed === false) return 'not shared to feed (trial reel)';
  return null;
}

async function fetchPosts(token, igId) {
  const base = 'id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,is_shared_to_feed,children{media_type,media_url,thumbnail_url}';
  const pageSize = Math.min(50, MAX_ITEMS * 2); // headroom for excluded posts
  // media_product_type is documented for Facebook Login only; drop it if this API rejects it.
  let fields = `${base},media_product_type`;
  let next = graphUrl(`${igId}/media`, token, { fields, limit: pageSize });
  const kept = [];
  const excluded = [];
  for (let page = 0; next && kept.length < MAX_ITEMS && page < 5; page++) {
    let body;
    try {
      body = await getJson(next);
    } catch (err) {
      if (page > 0 || fields === base || err.code !== 100) throw err;
      fields = base;
      next = graphUrl(`${igId}/media`, token, { fields, limit: pageSize });
      body = await getJson(next);
    }
    for (const m of body.data ?? []) {
      const reason = exclusionReason(m);
      (reason ? excluded : kept).push({ m, reason });
    }
    next = body.paging?.next ?? null;
  }

  // Counts only: Actions logs are public on a public repo, and listing excluded
  // posts would point straight at trial reels and hidden posts.
  const trial = excluded.filter((e) => e.reason.startsWith('not shared')).length;
  console.log(`Posts checked: ${kept.length + excluded.length}; kept ${Math.min(kept.length, MAX_ITEMS)}; excluded ${excluded.length} (trial reels: ${trial}, hidden: ${excluded.length - trial}).`);
  return kept.slice(0, MAX_ITEMS).map(({ m }) => m);
}

// Collab posts created by someone else that this account accepted. They show on the
// profile but aren't in /media (that only lists posts the account owns). Optional:
// if Meta rejects the request, the feed carries on with the account's own posts.
async function fetchCollabPosts(token, igId) {
  const base = 'id,caption,media_type,media_url,thumbnail_url,permalink,timestamp';
  let fields = `${base},children{media_type,media_url,thumbnail_url}`;
  const url = () => graphUrl(`${igId}/collaborative_media`, token, { fields, limit: Math.min(50, MAX_ITEMS * 2) });
  try {
    let body;
    try {
      body = await getJson(url());
    } catch (err) {
      if (err.code !== 100) throw err; // children may not be offered here; retry without
      fields = base;
      body = await getJson(url());
    }
    const all = body.data ?? [];
    const kept = all.filter((m) => !exclusionReason(m));
    console.log(`Collab posts checked: ${all.length}; hidden ${all.length - kept.length}.`);
    return kept;
  } catch (err) {
    console.warn(`Collab posts skipped (not fatal): ${err.message}`);
    return [];
  }
}

// Newest first across own and collab posts, without duplicates, capped at MAX_ITEMS.
function mergePosts(own, collab) {
  const seen = new Set();
  const imageOf = (m) => (m.media_type === 'VIDEO' ? m.thumbnail_url : m.media_url);
  return [...own, ...collab]
    .filter((m) => !seen.has(m.id) && seen.add(m.id))
    .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))
    .slice(0, MAX_ITEMS)
    .map((m) => ({
      id: String(m.id).replace(/[^\w-]/g, ''),
      type: m.media_type, // IMAGE | VIDEO | CAROUSEL_ALBUM
      caption: m.caption ?? '',
      permalink: m.permalink,
      timestamp: m.timestamp,
      source: imageOf(m) || m.children?.data?.map(imageOf).find(Boolean) || null,
    }));
}

async function fetchProfile(token, igId) {
  try {
    const p = await getJson(graphUrl(igId, token, { fields: 'username,name' }));
    return p.username ? { username: p.username, name: p.name ?? null, url: `https://www.instagram.com/${p.username}/` } : null;
  } catch (err) {
    console.warn(`Profile fetch failed (not fatal): ${err.message}`);
    return null;
  }
}

// --- Writing the feed ----------------------------------------------------------

async function download(url, id) {
  // https only (plain http allowed for localhost so the fallback can be tested locally).
  if (!/^(https:\/\/|http:\/\/(localhost|127\.0\.0\.1)[:/])/.test(url ?? '')) return null;
  const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  const ext = IMAGE_TYPES[res.headers.get('content-type')?.split(';')[0].trim()];
  if (!res.ok || !ext) throw new Error(`image download failed (HTTP ${res.status}, ${res.headers.get('content-type')})`);
  const bytes = Buffer.from(await res.arrayBuffer());
  if (bytes.length > MAX_IMAGE_BYTES) throw new Error('image too large');
  await writeFile(path.join(MEDIA_DIR, `${id}.${ext}`), bytes);
  return `media/${id}.${ext}`;
}

// posts: [{ id, type, caption, permalink, timestamp, source }] where source is an
// https URL to copy the image from. Starts from an empty instagram/ folder.
async function writeFeed(profile, posts, { mock = false } = {}) {
  await rm(FEED_DIR, { recursive: true, force: true });
  await mkdir(MEDIA_DIR, { recursive: true });

  const items = [];
  for (const { source, ...post } of posts) {
    if (!/^https:\/\//.test(post.permalink ?? '')) continue;
    try {
      const image = mock ? await writeMockImage(post) : await download(source, post.id);
      if (image) items.push({ ...post, image }); // posts without an image (some reels) are skipped
    } catch (err) {
      console.warn(`Skipping post ${post.id}: ${err.message}`);
    }
  }
  if (!items.length && posts.length) throw new Error('No post images could be downloaded.');

  const feed = { profile, items };
  await writeFile(FEED_FILE, JSON.stringify(feed, null, 2) + '\n');
  return feed;
}

async function fetchLiveFeed(site) {
  try {
    const feed = await getJson(new URL('instagram/feed.json', site));
    return Array.isArray(feed.items) ? feed : null;
  } catch (err) {
    console.warn(`No live feed at ${site} (${err.message}).`);
    return null;
  }
}

// Fallback when Instagram can't be reached: republish what the site already shows.
async function restoreFromLive(live, site) {
  const base = new URL('instagram/', site);
  const posts = live.items
    .filter((i) => MEDIA_PATH.test(i.image ?? ''))
    .map(({ image, ...rest }) => ({ ...rest, source: new URL(image, base).href }));
  return writeFeed(live.profile ?? null, posts);
}

const sameFeed = (a, b) => JSON.stringify({ p: a?.profile ?? null, i: a?.items }) === JSON.stringify({ p: b?.profile ?? null, i: b?.items });

async function build({ mock, live }) {
  if (mock) {
    const { posts, profile } = mockData();
    const feed = await writeFeed(profile, posts, { mock: true });
    console.log(`Wrote ${feed.items.length} sample posts to ${path.relative(process.cwd(), FEED_FILE)}.`);
    return;
  }

  const liveFeed = live ? await fetchLiveFeed(live) : null;
  try {
    const token = requireToken();
    await checkPermissions(token);
    const account = await resolveAccount(token);
    const [own, collab, profile] = await Promise.all([fetchPosts(token, account.id), fetchCollabPosts(token, account.id), fetchProfile(token, account.id)]);
    const posts = mergePosts(own, collab);
    const feed = await writeFeed(profile, posts);
    const changed = !liveFeed || !sameFeed(feed, liveFeed);
    console.log(`Fetched ${feed.items.length} posts${live ? (changed ? '; changed since last deploy.' : '; same as the live site.') : '.'}`);
    await setOutput('fetched', 'true');
    await setOutput('changed', String(changed));
  } catch (err) {
    const hint = err.code === 190 ? ' The token is invalid or was revoked (app removed, account moved to another portfolio, or tester removed): generate a new one and update the IG_ACCESS_TOKEN secret.' : '';
    console.log(`::error::Instagram fetch failed: ${err.message}${hint}`);
    await setOutput('fetched', 'false');
    await setOutput('changed', 'false');
    if (!liveFeed) {
      await rm(FEED_DIR, { recursive: true, force: true }); // section stays hidden
      console.log('No live feed to fall back to; deploying without Instagram posts.');
      return;
    }
    const kept = await restoreFromLive(liveFeed, live).catch(async (e) => {
      console.log(`::warning::Could not copy the live feed (${e.message}); deploying without Instagram posts.`);
      await rm(FEED_DIR, { recursive: true, force: true });
      return null;
    });
    if (kept) console.log(`Kept the ${kept.items.length} posts currently on the live site.`);
  }
}

// --- Sample data for local testing ------------------------------------------

function mockData() {
  const colors = [['#A66BFF', '#FF3EA5'], ['#1F1B26', '#A66BFF'], ['#FF3EA5', '#2B2733'], ['#332E3B', '#FF3EA5']];
  const types = ['IMAGE', 'VIDEO', 'CAROUSEL_ALBUM', 'IMAGE'];
  const posts = Array.from({ length: 8 }, (_, i) => ({
    id: `mock${i + 1}`,
    type: types[i % 4],
    caption: `Sample post ${i + 1}: fight week, pads and a long caption to check the hover overlay clamps nicely.`,
    permalink: 'https://www.instagram.com/zeekbrawler/',
    timestamp: new Date(Date.UTC(2026, 10, 30 - i)).toISOString(),
    colors: colors[i % 4],
  }));
  return { posts, profile: { username: 'zeekbrawler', name: 'Coach Zeek', url: 'https://www.instagram.com/zeekbrawler/' } };
}

async function writeMockImage({ id, colors: [a, b] }) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1080"><defs><linearGradient id="g" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="1080" height="1080" fill="url(#g)"/><text x="540" y="580" font-family="Impact,sans-serif" font-size="140" fill="#fff" text-anchor="middle">${id.toUpperCase()}</text></svg>`;
  await writeFile(path.join(MEDIA_DIR, `${id}.svg`), svg);
  return `media/${id}.svg`;
}

// --- Main ----------------------------------------------------------------------

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(name);
  return i === -1 ? null : args[i + 1];
};
try {
  await build({ mock: args.includes('--mock'), live: flag('--live') });
} catch (err) {
  const hint = err.code === 190 ? ' The token is invalid or was revoked (app removed, account moved to another portfolio, or tester removed): generate a new one and update the IG_ACCESS_TOKEN secret.' : '';
  console.error(`::error::${err.message}${hint}`);
  process.exit(1);
}
