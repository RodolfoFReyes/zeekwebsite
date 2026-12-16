/**
 * <instagram-feed> — embeddable Instagram feed widget.
 *
 * Copied from the metaapiintegration project, adapted for a static feed file:
 * relative image paths, limit applied client-side.
 *
 *   <script type="module" src="assets/instagram-feed.js"></script>
 *   <instagram-feed src="instagram/feed.json" layout="carousel"></instagram-feed>
 *
 * Attributes
 *   src              Feed API URL (required)
 *   layout           carousel | grid | masonry | list           (default: grid)
 *   limit            Number of posts                             (default: 12)
 *   columns          Columns for grid / masonry                  (default: 3)
 *   slides-per-view  Visible slides in carousel on wide screens  (default: 3)
 *   autoplay         Carousel: ms per post, 0 = off (default: 0). Pauses on hover,
 *                    focus, interaction, off-screen and hidden tabs; off for reduced motion.
 *   captions         hover | always | none                       (default: hover)
 *   show-header      Show profile header (boolean attribute)
 *   curve            Carousel: 0–1, curved "inside of a cylinder" look (default: 0)
 *
 * Carousel: endless loop with an eased glide; navigate by swipe, mouse drag,
 * arrow keys or the dots (which double as the autoplay timer).
 *
 * Styling (set on the element from your page's CSS)
 *   --ig-gap, --ig-radius, --ig-accent, --ig-font, --ig-text, --ig-muted, --ig-placeholder,
 *   --ig-dot (carousel dots), --ig-progress (timer fill; a color or gradient),
 *   --ig-aspect (tile shape, e.g. 4/5; default 1)
 *   ::part(header) ::part(tile) ::part(image) ::part(caption)
 *
 * Events
 *   ig-loaded (detail: feed data), ig-error (detail: Error)
 */

const ICONS = {
  VIDEO:
    '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.14v13.72a1 1 0 0 0 1.5.86l11-6.86a1 1 0 0 0 0-1.72l-11-6.86A1 1 0 0 0 8 5.14z"/></svg>',
  CAROUSEL_ALBUM:
    '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M19 3H9a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2zM5 7H3v12a2 2 0 0 0 2 2h12v-2H5z"/></svg>',
  prev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>',
  next: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>',
  pause: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>',
  play: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.14v13.72a1 1 0 0 0 1.5.86l11-6.86a1 1 0 0 0 0-1.72l-11-6.86A1 1 0 0 0 8 5.14z"/></svg>',
};

const STYLES = `
:host { display: block; container-type: inline-size; font-family: var(--ig-font, inherit); color: var(--ig-text, inherit); }
:host([hidden]) { display: none; }
* { box-sizing: border-box; }

.header { display: flex; align-items: center; gap: 12px; margin-bottom: var(--ig-gap, 12px); }
.avatar { width: 44px; height: 44px; border-radius: 50%; object-fit: cover; background: var(--ig-placeholder, #e5e5e5); }
.who { display: flex; flex-direction: column; min-width: 0; }
.username { font-weight: 600; color: inherit; text-decoration: none; }
.name { font-size: 13px; color: var(--ig-muted, #737373); }
.follow { margin-left: auto; padding: 7px 16px; border-radius: 8px; background: var(--ig-accent, #0095f6);
  color: #fff; font-size: 14px; font-weight: 600; text-decoration: none; white-space: nowrap; }

.tile { position: relative; display: block; overflow: hidden; border-radius: var(--ig-radius, 8px);
  background: var(--ig-placeholder, #e5e5e5); color: #fff; text-decoration: none; }
.tile img { display: block; width: 100%; height: auto; transition: transform .35s ease; }
.square { aspect-ratio: var(--ig-aspect, 1); }
.square img { height: 100%; object-fit: cover; }
.tile:hover img { transform: scale(1.04); }
.tile:focus-visible { outline: 3px solid var(--ig-accent, #0095f6); outline-offset: 2px; }
.badge { position: absolute; top: 10px; right: 10px; width: 22px; height: 22px; filter: drop-shadow(0 1px 2px rgba(0,0,0,.6)); }

.overlay { position: absolute; inset: auto 0 0 0; padding: 32px 12px 12px; font-size: 13px; line-height: 1.4;
  background: linear-gradient(transparent, rgba(0,0,0,.75)); opacity: 0; transition: opacity .2s; }
.overlay span { display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.tile:hover .overlay, .tile:focus-visible .overlay, .captions-always .overlay { opacity: 1; }

/* Grid */
.grid { display: grid; gap: var(--ig-gap, 12px); grid-template-columns: repeat(var(--cols), minmax(0, 1fr)); }
@container (max-width: 600px) { .grid { grid-template-columns: repeat(var(--cols-sm), minmax(0, 1fr)); } }

/* Masonry */
.masonry { columns: var(--cols) 160px; column-gap: var(--ig-gap, 12px); }
.masonry .tile { break-inside: avoid; margin-bottom: var(--ig-gap, 12px); }

/* List */
.list { display: grid; gap: calc(var(--ig-gap, 12px) * 2); max-width: 640px; margin-inline: auto; }
.card-meta { padding: 8px 2px 0; }
.card-meta p { margin: 0 0 4px; font-size: 14px; line-height: 1.45; white-space: pre-line; }
.card-meta time { font-size: 12px; color: var(--ig-muted, #737373); }

/* Carousel */
.carousel { position: relative; }
.viewport { position: relative; }
.track { --per: var(--per-lg, 3); position: relative; display: grid; grid-auto-flow: column; gap: var(--ig-gap, 12px);
  grid-auto-columns: calc((100% - (var(--per) - 1) * var(--ig-gap, 12px)) / var(--per));
  overflow-x: auto; scroll-snap-type: x mandatory; overscroll-behavior-x: contain; scrollbar-width: none; }
.track::-webkit-scrollbar { display: none; }
.track > * { scroll-snap-align: start; }
.track:focus-visible { outline: 3px solid var(--ig-accent, #0095f6); outline-offset: 4px; border-radius: var(--ig-radius, 8px); }
.loop .track { cursor: grab; }
.track.dragging { cursor: grabbing; scroll-snap-type: none; user-select: none; }
.track.gliding { scroll-snap-type: none; } /* our eased animation moves it; snapping would fight it */
/* Curved ("inside of a cylinder") presentation: JS sets each tile's tilt and size. */
.curved .track > * { scroll-snap-align: center; will-change: transform; backface-visibility: hidden; }
.curved .viewport { -webkit-mask-image: linear-gradient(90deg, transparent, #000 7%, #000 93%, transparent);
  mask-image: linear-gradient(90deg, transparent, #000 7%, #000 93%, transparent); }
.track.dragging .tile { pointer-events: none; }
.track img { -webkit-user-drag: none; }
/* Fewer, larger posts as the space narrows (tablets 3, small tablets 2, phones 1 with a peek). */
@container (max-width: 900px) { .track { --per: var(--per-md); } }
@container (max-width: 560px) { .track { --per: var(--per-sm); } }
@container (max-width: 420px) { .track { --per: 1.15; } }

/* Dots double as the autoplay timer: the active one stretches and fills. */
.controls { display: flex; align-items: center; justify-content: center; gap: 14px; margin-top: calc(var(--ig-gap, 12px) + 10px); }
.dots { display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 16px; }
.dot { position: relative; width: 8px; height: 8px; padding: 0; border: 0; border-radius: 999px; cursor: pointer;
  background: var(--ig-dot, rgba(128,128,128,.45)); transition: width .35s ease; }
.dot::before { content: ""; position: absolute; inset: -12px -8px; } /* bigger tap target */
.dot .fill { position: absolute; inset: 0; border-radius: inherit; transform: scaleX(0); transform-origin: left;
  background: var(--ig-progress, var(--ig-accent, #0095f6)); }
.dot[aria-current="true"] { width: 30px; }
@media (max-width: 480px) { .dot[aria-current="true"] { width: 16px; } } /* 12 dots fit on one line */
.dot[aria-current="true"] .fill { transform: scaleX(1); }
.autoplay .dot[aria-current="true"] .fill { animation: ig-fill var(--interval) linear forwards; }
.autoplay.paused .dot[aria-current="true"] .fill { animation-play-state: paused; }
@keyframes ig-fill { from { transform: scaleX(0); } to { transform: scaleX(1); } }
.toggle { flex: none; width: 40px; height: 40px; padding: 11px; border-radius: 50%; cursor: pointer; display: grid; place-items: center;
  border: 1px solid var(--ig-dot, rgba(128,128,128,.45)); background: transparent; color: inherit; }
.dot:focus-visible, .toggle:focus-visible { outline: 3px solid var(--ig-accent, #0095f6); outline-offset: 3px; }

/* States */
.skeleton { aspect-ratio: 1; border-radius: var(--ig-radius, 8px); background: var(--ig-placeholder, #e5e5e5);
  animation: pulse 1.4s ease-in-out infinite; }
@keyframes pulse { 50% { opacity: .5; } }
.message { padding: 24px; text-align: center; color: var(--ig-muted, #737373); font-size: 14px; }

@media (prefers-reduced-motion: reduce) {
  .dot { transition: none; }
  .tile img, .overlay { transition: none; }
  .tile:hover img { transform: none; }
  .skeleton { animation: none; }
}
`;

const LAYOUTS = ['carousel', 'grid', 'masonry', 'list'];
const prefersReducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k === 'html') node.innerHTML = v; // only used with static ICONS
    // setProperty is required for custom properties (--cols etc.); plain assignment ignores them.
    else if (k === 'style') for (const [p, val] of Object.entries(v)) node.style.setProperty(p, String(val));
    else node.setAttribute(k, v === true ? '' : v);
  }
  node.append(...children);
  return node;
}

// Only allow URLs we expect; feed content is third-party data.
const safeLink = (u) => (/^https:\/\//i.test(u ?? '') ? u : null);
// Images may be absolute https URLs, or paths relative to the feed file (static
// feeds store downloaded copies next to the site). Plain http is only allowed
// same-origin, e.g. a local preview.
const safeImage = (u, base = document.baseURI) => {
  if (/^data:image\//i.test(u ?? '')) return u;
  try {
    const url = new URL(u, base);
    return url.protocol === 'https:' || url.origin === location.origin ? url.href : null;
  } catch {
    return null;
  }
};

class InstagramFeed extends HTMLElement {
  static observedAttributes = ['src', 'layout', 'limit', 'columns', 'slides-per-view', 'autoplay', 'captions', 'show-header'];

  #root = this.attachShadow({ mode: 'open' });
  #data = null;
  #base = document.baseURI;
  #abort = null;
  #cleanup = []; // teardown for the current render (observers, timers, listeners)

  connectedCallback() {
    this.#load();
  }

  disconnectedCallback() {
    this.#abort?.abort();
    this.#teardown();
  }

  attributeChangedCallback(name, oldValue, newValue) {
    if (!this.isConnected || oldValue === newValue) return;
    if (name === 'src' || name === 'limit') this.#load();
    else if (this.#data) this.#render();
  }

  /** Re-fetch the feed. */
  refresh() {
    return this.#load();
  }

  // --- options -------------------------------------------------------------
  get #layout() {
    const l = this.getAttribute('layout');
    return LAYOUTS.includes(l) ? l : 'grid';
  }
  #int(name, fallback, min, max) {
    const n = Number.parseInt(this.getAttribute(name), 10);
    return Number.isNaN(n) ? fallback : Math.min(max, Math.max(min, n));
  }

  // --- data ----------------------------------------------------------------
  async #load() {
    const src = this.getAttribute('src');
    if (!src) return this.#showMessage('Missing "src" attribute.');

    this.#abort?.abort();
    this.#abort = new AbortController();
    this.#renderSkeleton();

    try {
      const url = new URL(src, document.baseURI);
      // Static .json feeds ignore query strings; only API endpoints get ?limit.
      if (!url.pathname.endsWith('.json')) url.searchParams.set('limit', this.#int('limit', 12, 1, 100));
      const res = await fetch(url, { signal: this.#abort.signal });
      if (!res.ok) throw new Error(`Feed request failed (HTTP ${res.status})`);
      this.#base = url.href;
      this.#data = await res.json();
      this.#render();
      this.dispatchEvent(new CustomEvent('ig-loaded', { detail: this.#data, bubbles: true }));
    } catch (err) {
      if (err.name === 'AbortError') return;
      this.#showMessage('Instagram posts could not be loaded right now.');
      this.dispatchEvent(new CustomEvent('ig-error', { detail: err, bubbles: true }));
    }
  }

  // --- rendering -------------------------------------------------------------
  #mount(...nodes) {
    this.#teardown();
    this.#root.replaceChildren(el('style', { text: STYLES }), ...nodes);
  }

  #showMessage(text) {
    this.#mount(el('div', { class: 'message', role: 'status', text }));
  }

  #renderSkeleton() {
    const n = Math.min(this.#int('limit', 12, 1, 100), 6);
    const cols = this.#int('columns', 3, 1, 8);
    this.#mount(
      el(
        'div',
        { class: 'grid', 'aria-busy': 'true', style: { '--cols': cols, '--cols-sm': Math.min(cols, 2) } },
        Array.from({ length: n }, () => el('div', { class: 'skeleton' })),
      ),
    );
  }

  #render() {
    this.#teardown(); // before building: the new layout registers its own cleanup
    const { profile } = this.#data ?? {};
    const items = (this.#data?.items ?? []).slice(0, this.#int('limit', 12, 1, 100));
    const nodes = [];
    if (this.hasAttribute('show-header') && profile?.username) nodes.push(this.#header(profile));

    if (!items.length) {
      nodes.push(el('div', { class: 'message', text: 'No posts yet.' }));
      return this.#mount(...nodes);
    }

    const layout = this.#layout;
    const body =
      layout === 'carousel' ? this.#carousel(items)
      : layout === 'masonry' ? this.#masonry(items)
      : layout === 'list' ? this.#list(items)
      : this.#grid(items);

    const captions = this.getAttribute('captions');
    if (captions === 'always') body.classList.add('captions-always');

    this.#root.replaceChildren(el('style', { text: STYLES }), ...nodes, body);
  }

  #header(p) {
    const link = safeLink(p.url);
    return el('div', { class: 'header', part: 'header' }, [
      safeImage(p.avatar, this.#base) ? el('img', { class: 'avatar', src: safeImage(p.avatar, this.#base), alt: '', loading: 'lazy' }) : '',
      el('div', { class: 'who' }, [
        el('a', { class: 'username', href: link, target: '_blank', rel: 'noopener noreferrer', text: `@${p.username}` }),
        p.name ? el('span', { class: 'name', text: p.name }) : '',
      ]),
      link ? el('a', { class: 'follow', href: link, target: '_blank', rel: 'noopener noreferrer', text: 'Follow' }) : '',
    ]);
  }

  #tile(item, { square = true, overlay = true } = {}) {
    const caption = item.caption?.trim() ?? '';
    const alt = caption ? caption.slice(0, 120) : 'Instagram post';
    const showOverlay = overlay && caption && this.getAttribute('captions') !== 'none';

    return el(
      'a',
      {
        class: `tile${square ? ' square' : ''}`,
        part: 'tile',
        href: safeLink(item.permalink),
        target: '_blank',
        rel: 'noopener noreferrer',
        'aria-label': `${alt} (opens Instagram)`,
      },
      [
        el('img', { src: safeImage(item.image, this.#base), alt, loading: 'lazy', decoding: 'async', part: 'image' }),
        ICONS[item.type] ? el('span', { class: 'badge', html: ICONS[item.type] }) : '',
        showOverlay ? el('div', { class: 'overlay', part: 'caption' }, [el('span', { text: caption })]) : '',
      ],
    );
  }

  #grid(items) {
    const cols = this.#int('columns', 3, 1, 8);
    return el(
      'div',
      { class: 'grid', style: { '--cols': cols, '--cols-sm': Math.min(cols, 2) } },
      items.map((i) => this.#tile(i)),
    );
  }

  #masonry(items) {
    return el(
      'div',
      { class: 'masonry', style: { '--cols': this.#int('columns', 3, 1, 8) } },
      items.map((i) => this.#tile(i, { square: false })),
    );
  }

  #list(items) {
    const fmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
    return el(
      'div',
      { class: 'list' },
      items.map((item) =>
        el('article', {}, [
          this.#tile(item, { overlay: false }),
          el('div', { class: 'card-meta' }, [
            item.caption && this.getAttribute('captions') !== 'none'
              ? el('p', { part: 'caption', text: item.caption })
              : '',
            item.timestamp
              ? el('time', { datetime: item.timestamp, text: fmt.format(new Date(item.timestamp)) })
              : '',
          ]),
        ]),
      ),
    );
  }

  #teardown() {
    for (const fn of this.#cleanup.splice(0)) fn();
  }

  // Endless carousel: the posts are rendered three times (copy, real, copy) and the
  // scroll position is quietly moved back to the middle copy whenever it settles in
  // an outer one, so it never visibly rewinds. Swipe, mouse drag, arrows, keyboard
  // and dots all work; with `autoplay`, the active dot fills up as the timer.
  #carousel(items) {
    const n = items.length;
    const per = this.#int('slides-per-view', 3, 1, 8);
    const interval = this.#int('autoplay', 0, 0, 60_000);
    const loop = n > per;
    const autoplay = loop && interval > 0 && !prefersReducedMotion();
    // curve: 0 = flat row, 1 = full curve (edges tilt toward the viewer and grow).
    const curve = loop ? Math.min(1, Math.max(0, Number.parseFloat(this.getAttribute('curve')) || 0)) : 0;

    const tileFor = (item, isCopy) => {
      const t = this.#tile(item);
      t.querySelector('img')?.setAttribute('draggable', 'false');
      if (isCopy) {
        t.setAttribute('aria-hidden', 'true');
        t.tabIndex = -1;
        t.inert = true;
      }
      return t;
    };
    const track = el('div', {
      class: 'track',
      role: 'region',
      'aria-roledescription': 'carousel',
      'aria-label': 'Instagram posts',
      tabindex: '0',
      style: { '--per-lg': per, '--per-md': Math.min(per, 3), '--per-sm': Math.min(per, 2) },
    });
    for (const isCopy of loop ? [true, false, true] : [false]) track.append(...items.map((i) => tileFor(i, isCopy)));

    const wrapper = el('div', { class: `carousel${loop ? ' loop' : ''}${autoplay ? ' autoplay' : ''}${curve ? ' curved' : ''}` });
    const viewport = el('div', { class: 'viewport' }, [track]);
    wrapper.append(viewport);
    if (!loop) return wrapper; // everything fits: a plain row

    // --- geometry ---------------------------------------------------------------
    const stepPx = () => track.children[1].offsetLeft - track.children[0].offsetLeft;
    const setPx = () => track.children[n].offsetLeft - track.children[0].offsetLeft;
    // Scroll position that brings post `abs` into place: its left edge, or its centre when curved.
    const offset0 = () => (curve ? (track.children[0].offsetWidth - track.clientWidth) / 2 : 0);
    const posOf = (abs) => abs * stepPx() + offset0();
    const absIndex = () => Math.round((track.scrollLeft - offset0()) / (stepPx() || 1));
    const realOf = (abs) => (((abs - n) % n) + n) % n;
    const jump = (left) => track.scrollTo({ left, behavior: 'instant' });
    // Eased glide between posts (the browser's own smooth scroll is quick and abrupt).
    let programmatic = false; // a glide we started is in flight
    let glide = 0;
    const GLIDE_MS = 700;
    const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2); // ease-in-out cubic
    const stopGlide = () => {
      cancelAnimationFrame(glide);
      glide = 0;
      track.classList.remove('gliding');
    };
    const scrollToAbs = (abs) => {
      const to = posOf(abs);
      stopGlide();
      programmatic = true;
      if (prefersReducedMotion()) return jump(to);
      const from = track.scrollLeft;
      const start = performance.now();
      track.classList.add('gliding');
      const frameStep = (now) => {
        const t = Math.min(1, (now - start) / GLIDE_MS);
        track.scrollLeft = from + (to - from) * ease(t);
        if (t < 1) glide = requestAnimationFrame(frameStep);
        else stopGlide();
      };
      glide = requestAnimationFrame(frameStep);
    };

    // --- dots / active post -----------------------------------------------------------
    const dots = items.map((_, i) =>
      el('button', { class: 'dot', type: 'button', 'aria-label': `Show post ${i + 1} of ${n}` }, [el('span', { class: 'fill' })]),
    );
    let active = -1;
    const setActive = (i) => {
      if (i === active) return;
      dots[active]?.removeAttribute('aria-current');
      active = i;
      dots[i].setAttribute('aria-current', 'true'); // starting to match restarts the fill animation
    };
    const step = (dir) => {
      setActive((((active + dir) % n) + n) % n);
      scrollToAbs(absIndex() + dir);
    };
    const goTo = (i) => {
      let delta = i - realOf(absIndex());
      if (delta > n / 2) delta -= n;
      if (delta < -n / 2) delta += n;
      setActive(i);
      scrollToAbs(absIndex() + delta);
    };

    // --- pausing ------------------------------------------------------------------
    const reasons = new Set();
    const setPaused = (reason, on) => {
      if (on) reasons.add(reason);
      else reasons.delete(reason);
      wrapper.classList.toggle('paused', reasons.size > 0);
    };
    let idleTimer;
    const interact = () => {
      // Hold the timer while someone is flipping through, then carry on.
      setPaused('interact', true);
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => setPaused('interact', false), 5000);
    };

    // --- scrolling: live dot updates, and recentring once the scroll settles -----------
    let mouseHeld = false;
    let touchHeld = false;
    let settleTimer;
    let frame = 0;
    const settle = () => {
      if (glide) return; // still gliding; the last frame's scroll event settles it
      programmatic = false;
      if (mouseHeld || touchHeld) return;
      const W = setPx();
      const s = stepPx();
      const x = track.scrollLeft - offset0();
      if (x < W - s / 2) jump(track.scrollLeft + W);
      else if (x >= 2 * W - s / 2) jump(track.scrollLeft - W);
      setActive(realOf(absIndex()));
    };
    // Each tile is tilted and scaled by its distance from the centre, so the row reads
    // as the inside of a cylinder. Strength eases off as fewer tiles fit (flat on phones).
    let curveStrength = 0;
    const renderCurve = () => {
      if (!curveStrength) return;
      const half = track.clientWidth / 2;
      const center = track.scrollLeft + half;
      for (const t of track.children) {
        const d = Math.max(-1.6, Math.min(1.6, (t.offsetLeft + t.offsetWidth / 2 - center) / half));
        const k = curveStrength;
        // Growing tiles get wider; push each outward by roughly the growth of the tiles
        // between it and the centre, so the gaps stay even.
        const tx = d * Math.abs(d) * k * t.offsetWidth * 0.24;
        t.style.transform = `translateX(${tx.toFixed(1)}px) perspective(1100px) rotateY(${(-d * 34 * k).toFixed(2)}deg) scale(${(1 + 0.5 * k * d * d).toFixed(4)})`;
        t.style.zIndex = String(Math.round(Math.abs(d) * 10)); // nearer (edge) tiles in front
      }
    };
    const measureCurve = () => {
      if (!curve) return;
      const visible = track.clientWidth / (stepPx() || 1);
      curveStrength = curve * Math.max(0, Math.min(1, (visible - 1.6) / 3));
      if (!curveStrength) {
        for (const t of track.children) t.style.transform = t.style.zIndex = '';
        track.style.paddingBlock = '';
        return;
      }
      // Room above and below for the enlarged edge tiles (the scroller clips overflow).
      const h = track.children[0].offsetHeight;
      track.style.paddingBlock = `${Math.ceil((0.5 * curveStrength * 0.81 * h) / 2) + 6}px`;
    };

    track.addEventListener('scroll', () => {
      clearTimeout(settleTimer);
      settleTimer = setTimeout(settle, 140);
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        renderCurve();
        if (!programmatic) setActive(realOf(absIndex()));
      });
    });

    // --- manual controls ----------------------------------------------------------------
    dots.forEach((d, i) => d.addEventListener('click', () => { interact(); goTo(i); }));

    track.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      interact();
      step(e.key === 'ArrowRight' ? 1 : -1);
    });
    track.addEventListener('wheel', () => { stopGlide(); interact(); }, { passive: true });
    track.addEventListener('touchstart', () => { stopGlide(); touchHeld = true; interact(); }, { passive: true });
    const touchEnd = () => { touchHeld = false; interact(); };
    track.addEventListener('touchend', touchEnd, { passive: true });
    track.addEventListener('touchcancel', touchEnd, { passive: true });

    // Mouse drag (touch screens scroll natively). A drag doesn't count as a click.
    let drag = null;
    let swallowClick = false;
    track.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      stopGlide();
      mouseHeld = true;
      interact();
      drag = { x: e.clientX, left: track.scrollLeft, id: e.pointerId, moved: false };
    });
    track.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x;
      if (!drag.moved && Math.abs(dx) > 5) {
        drag.moved = true;
        track.classList.add('dragging');
        track.setPointerCapture(drag.id);
      }
      if (drag.moved) track.scrollLeft = drag.left - dx;
    });
    const dragEnd = () => {
      if (!drag) return;
      mouseHeld = false;
      if (drag.moved) {
        swallowClick = true;
        setTimeout(() => (swallowClick = false), 0);
        const target = absIndex();
        track.classList.remove('dragging');
        setActive(realOf(target));
        scrollToAbs(target);
      }
      drag = null;
    };
    track.addEventListener('pointerup', dragEnd);
    track.addEventListener('pointercancel', dragEnd);
    track.addEventListener('click', (e) => {
      if (!swallowClick) return;
      e.preventDefault();
      e.stopPropagation();
    }, true);

    const controls = el('div', { class: 'controls' }, [el('div', { class: 'dots' }, dots)]);
    wrapper.append(controls);

    // --- autoplay ---------------------------------------------------------------------
    if (autoplay) {
      // The first move comes sooner (2.5 s), so the carousel feels alive as soon as
      // it scrolls into view; after that, the full interval.
      const full = Math.max(interval, 1500);
      wrapper.style.setProperty('--interval', `${Math.min(full, 2500)}ms`);
      controls.addEventListener('animationend', (e) => {
        if (e.animationName !== 'ig-fill' || reasons.size) return;
        wrapper.style.setProperty('--interval', `${full}ms`);
        step(1);
      });

      const toggle = el('button', { class: 'toggle', type: 'button', 'aria-label': 'Pause slideshow', html: ICONS.pause });
      toggle.addEventListener('click', () => {
        const stop = !reasons.has('user');
        setPaused('user', stop);
        toggle.innerHTML = stop ? ICONS.play : ICONS.pause;
        toggle.setAttribute('aria-label', stop ? 'Play slideshow' : 'Pause slideshow');
      });
      controls.append(toggle);

      wrapper.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && setPaused('hover', true));
      wrapper.addEventListener('pointerleave', (e) => e.pointerType === 'mouse' && setPaused('hover', false));
      // Keyboard focus holds the slideshow; a mouse click or drag shouldn't hold it forever.
      wrapper.addEventListener('focusin', (e) => e.target.matches(':focus-visible') && setPaused('focus', true));
      wrapper.addEventListener('focusout', (e) => !wrapper.contains(e.relatedTarget) && setPaused('focus', false));

      const onVisibility = () => setPaused('hidden', document.hidden);
      document.addEventListener('visibilitychange', onVisibility);
      onVisibility();
      const io = new IntersectionObserver(([entry]) => setPaused('offscreen', !entry.isIntersecting), { threshold: 0.3 });
      io.observe(wrapper);
      this.#cleanup.push(() => {
        document.removeEventListener('visibilitychange', onVisibility);
        io.disconnect();
      });
    }

    // Start loading the photos a couple of screens before the carousel scrolls into
    // view, so they're ready when it starts moving (lazy loading alone waits longer).
    const preload = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      for (const img of track.querySelectorAll('img')) img.loading = 'eager';
      preload.disconnect();
    }, { rootMargin: '1500px 0px' });
    preload.observe(wrapper);
    this.#cleanup.push(() => preload.disconnect());

    // Start on the first real post, and keep the current post in place on resize
    // (also runs when the carousel first becomes visible).
    const ro = new ResizeObserver(() => {
      if (!stepPx()) return;
      measureCurve();
      jump(posOf(n + Math.max(active, 0)));
      if (active < 0) setActive(0);
      renderCurve();
    });
    ro.observe(track);
    this.#cleanup.push(() => {
      ro.disconnect();
      clearTimeout(idleTimer);
      clearTimeout(settleTimer);
      cancelAnimationFrame(frame);
      stopGlide();
    });

    return wrapper;
  }
}

if (!customElements.get('instagram-feed')) customElements.define('instagram-feed', InstagramFeed);
