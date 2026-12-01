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
 *   autoplay         Carousel autoplay interval in ms, 0 = off   (default: 0)
 *   captions         hover | always | none                       (default: hover)
 *   show-header      Show profile header (boolean attribute)
 *
 * Styling (set on the element from your page's CSS)
 *   --ig-gap, --ig-radius, --ig-accent, --ig-font, --ig-text, --ig-muted, --ig-placeholder
 *   ::part(header) ::part(tile) ::part(image) ::part(caption) ::part(nav)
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
.square { aspect-ratio: 1; }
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
.track { --per: var(--per-lg, 3); display: grid; grid-auto-flow: column; gap: var(--ig-gap, 12px);
  grid-auto-columns: calc((100% - (var(--per) - 1) * var(--ig-gap, 12px)) / var(--per));
  overflow-x: auto; scroll-snap-type: x mandatory; scroll-behavior: smooth;
  overscroll-behavior-x: contain; scrollbar-width: none; }
.track::-webkit-scrollbar { display: none; }
.track > * { scroll-snap-align: start; }
@container (max-width: 700px) { .track { --per: var(--per-md); } }
@container (max-width: 420px) { .track { --per: 1.15; } }
.nav { position: absolute; top: 50%; translate: 0 -50%; z-index: 1; width: 40px; height: 40px; padding: 9px;
  border: 0; border-radius: 50%; background: rgba(255,255,255,.92); color: #111; cursor: pointer;
  box-shadow: 0 2px 8px rgba(0,0,0,.2); display: grid; place-items: center; }
.nav:hover { background: #fff; }
.nav:focus-visible { outline: 3px solid var(--ig-accent, #0095f6); outline-offset: 2px; }
.prev { left: 8px; } .next { right: 8px; }
@media (hover: none) { .nav { display: none; } }

/* States */
.skeleton { aspect-ratio: 1; border-radius: var(--ig-radius, 8px); background: var(--ig-placeholder, #e5e5e5);
  animation: pulse 1.4s ease-in-out infinite; }
@keyframes pulse { 50% { opacity: .5; } }
.message { padding: 24px; text-align: center; color: var(--ig-muted, #737373); font-size: 14px; }

@media (prefers-reduced-motion: reduce) {
  .track { scroll-behavior: auto; }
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
  #autoplayTimer = null;
  #paused = false;

  connectedCallback() {
    this.#load();
  }

  disconnectedCallback() {
    this.#abort?.abort();
    this.#stopAutoplay();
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
    this.#stopAutoplay();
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

    this.#mount(...nodes, body);
    if (layout === 'carousel') this.#startAutoplay(body);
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

  #carousel(items) {
    const per = this.#int('slides-per-view', 3, 1, 8);
    const track = el(
      'div',
      {
        class: 'track',
        role: 'region',
        'aria-roledescription': 'carousel',
        'aria-label': 'Instagram posts',
        tabindex: '0',
        // --per-lg, not --per: an inline --per would override the narrow-width container queries.
        style: { '--per-lg': per, '--per-md': Math.min(per, 2) },
      },
      items.map((i) => this.#tile(i)),
    );

    const step = (dir) => {
      const slide = track.firstElementChild;
      if (!slide) return;
      const gap = Number.parseFloat(getComputedStyle(track).columnGap) || 0;
      const atEnd = track.scrollLeft + track.clientWidth >= track.scrollWidth - 2;
      const atStart = track.scrollLeft <= 2;
      if (dir > 0 && atEnd) track.scrollTo({ left: 0 });
      else if (dir < 0 && atStart) track.scrollTo({ left: track.scrollWidth });
      else track.scrollBy({ left: dir * (slide.offsetWidth + gap) });
    };

    track.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
    });

    const wrapper = el('div', { class: 'carousel' }, [
      el('button', { class: 'nav prev', part: 'nav', type: 'button', 'aria-label': 'Previous posts', html: ICONS.prev }),
      track,
      el('button', { class: 'nav next', part: 'nav', type: 'button', 'aria-label': 'Next posts', html: ICONS.next }),
    ]);
    wrapper.querySelector('.prev').addEventListener('click', () => step(-1));
    wrapper.querySelector('.next').addEventListener('click', () => step(1));
    wrapper._step = step;

    // Pause autoplay while the user is interacting.
    const pause = () => (this.#paused = true);
    const resume = () => (this.#paused = false);
    wrapper.addEventListener('pointerenter', pause);
    wrapper.addEventListener('pointerleave', resume);
    wrapper.addEventListener('focusin', pause);
    wrapper.addEventListener('focusout', resume);
    track.addEventListener('touchstart', pause, { passive: true });

    return wrapper;
  }

  #startAutoplay(wrapper) {
    const ms = this.#int('autoplay', 0, 0, 60_000);
    if (!ms || prefersReducedMotion()) return;
    this.#paused = false;
    this.#autoplayTimer = setInterval(() => {
      if (!this.#paused && !document.hidden) wrapper._step(1);
    }, Math.max(ms, 1500));
  }

  #stopAutoplay() {
    clearInterval(this.#autoplayTimer);
    this.#autoplayTimer = null;
  }
}

if (!customElements.get('instagram-feed')) customElements.define('instagram-feed', InstagramFeed);
