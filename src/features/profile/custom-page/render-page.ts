/**
 * Turns a profile's own design (web "Profile designer": canvas or code mode) into one self-contained
 * HTML document for a WebView. Mirrors the web app's `ProfileCanvasView`, `ProfileCodeView` and
 * `SandboxedHtml`, without React DOM.
 *
 * The document is inert: the WebView runs with JavaScript off, the CSP allows no scripts, forms,
 * frames-from-the-network or fetches, and blocked tags are stripped as a second line of defence.
 * Links are made absolute against the server, so the app can route its own ones (see `linkTarget`).
 */
import type { ProfilePage } from '@/core/content/social';
import type { Palette } from '@/ui/theme';

import {
  CANVAS_DEFAULT_HEIGHT,
  CANVAS_FONTS,
  canvasStyleSheet,
  layerAnimation,
  renderProfileTemplate,
  type CanvasLayer,
  type ProfileCanvas,
  type TemplateData,
} from './profile-canvas';
import { scopeCss } from './scope-css';

export interface RenderOptions {
  /** Server origin, e.g. `https://social.example`: relative links and media resolve against it. */
  origin: string;
  palette: Palette;
  followers: number;
  following: number;
}

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (value: unknown): string => String(value ?? '').replace(/[&<>"']/g, (c) => ESCAPES[c] ?? c);

/** Only http(s) addresses (made absolute against the server) reach the page. */
export function safeUrl(value: unknown, origin: string): string {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  try {
    const url = new URL(raw, `${origin}/`);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : '';
  } catch {
    return '';
  }
}

/** A value going into a `style` attribute: nothing that could end the declaration or the attribute. */
const cssValue = (value: unknown) => String(value ?? '').replace(/[;{}<>"\\]/g, '');
const num = (value: unknown, fallback = 0) => (typeof value === 'number' && Number.isFinite(value) ? value : fallback);

// Same list as the web's SandboxedHtml. <style> stays: owners write their page CSS inside the HTML.
const BLOCKED_WITH_CONTENT = /<(script|noscript|template|iframe|object|applet|frameset|noembed|noframes)\b[\s\S]*?<\/\1\s*>/gi;
const BLOCKED_TAGS = /<\/?(script|iframe|frame|frameset|object|embed|applet|meta|base|link|form|noscript|template|portal|dialog)\b[^>]*>/gi;
const EVENT_ATTRS = /\s(on[a-z]+|srcdoc|formaction)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi;
const SCRIPT_URLS = /\s(href|src|xlink:href|action)\s*=\s*("\s*(javascript|vbscript|data:text)[^"]*"|'\s*(javascript|vbscript|data:text)[^']*'|(javascript|vbscript|data:text)[^\s>]*)/gi;

/** Strip anything that could run, navigate or load a document. The CSP and disabled JavaScript are what contain it. */
export function cleanHtml(html: string): string {
  // Repeat until nothing changes: removing one tag must not stitch the remains into another (`<me<meta>ta>`).
  let current = html;
  for (let pass = 0; pass < 20; pass++) {
    const next = current.replace(BLOCKED_WITH_CONTENT, '').replace(BLOCKED_TAGS, '').replace(EVENT_ATTRS, '').replace(SCRIPT_URLS, '');
    if (next === current) return next;
    current = next;
  }
  // Still changing after many passes: hostile input. Show it as text rather than markup.
  return esc(html);
}

/** CSS going into a <style> element: no `<` at all, so it can never close the element. `\3C ` is the CSS escape for it. */
const styleText = (css: string) => css.replace(/</g, '\\3C ');

function policy(origin: string): string {
  const own = /^https?:\/\/[\w.-]+(:\d{1,5})?$/.test(origin) ? ` ${origin}` : '';
  return `default-src 'none'; img-src https: data:${own}; media-src https:${own}; style-src 'unsafe-inline'; font-src data: https:; script-src 'none'; form-action 'none'; base-uri 'none'; frame-src 'self' about: data:`;
}

function themeVars(p: Palette): string {
  return `:root{--color-text-primary:${p.text};--color-text-secondary:${p.textSecondary};--color-text-tertiary:${p.textTertiary};--color-accent:${p.accent};--color-accent-hover:${p.accentHover};--color-accent-strong:${p.accentStrong};--color-accent-foreground:${p.accentForeground};--color-surface:${p.surface};--color-surface-soft:${p.surfaceSoft};--color-border-strong:${p.borderStrong};--color-background:${p.background};--color-danger:${p.danger};}`;
}

function documentShell(head: string, body: string, origin: string): string {
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy(origin)}"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">${head}</head><body>${body}</body></html>`;
}

/* ----------------------------------------------------------------- canvas */

/** The viewing (not editing) rules of the web's profilecanvas.css. */
const CANVAS_CSS = `
html,body{margin:0;min-height:100%;-webkit-text-size-adjust:100%}
body{font:16px/1.5 system-ui,-apple-system,sans-serif;color:var(--color-text-primary);background:var(--color-background)}
.pcv-page{min-height:100vh}
.pcv-wrap{container-type:inline-size;width:100%;max-width:1100px;margin:0 auto}
.pcv{position:relative;width:100%;overflow:hidden;color:var(--color-text-primary)}
.pcv-pos{position:absolute;box-sizing:border-box}
.pcv-l{box-sizing:border-box;width:100%;height:100%;overflow-wrap:anywhere;line-height:1.35;transform-origin:50% 50%}
.pcv-l h1,.pcv-l h2,.pcv-l p{margin:0;font:inherit;line-height:inherit;white-space:pre-wrap}
.pcv-l h1,.pcv-l h2{line-height:1.1;letter-spacing:-.02em}
.pcv-l a{color:inherit;text-decoration:underline;text-underline-offset:.2em}
.pcv-l img,.pcv-l video{display:block;width:100%;height:100%;object-fit:cover;border-radius:inherit}
.pcv-t-avatar{aspect-ratio:1;overflow:hidden}
.pcv-t-cover,.pcv-t-moments,.pcv-t-image,.pcv-t-shape{overflow:hidden}
.pcv-t-button{display:grid;place-items:center;font-weight:650;line-height:1.2}
.pcv-t-button a,.pcv-t-button span{display:grid;place-items:center;box-sizing:border-box;width:100%;height:100%;padding:.55em .9em;text-decoration:none}
.pcv-t-emoji{display:grid;place-items:center;line-height:1}
.pcv-t-html iframe{display:block;width:100%;height:100%;min-height:20cqw;border:0}
.pcv-t-avatar .pcv-fallback{font-size:calc(var(--pcv-w,16cqw) * .42)}
.pcv-fallback{display:grid;place-items:center;width:100%;height:100%;color:var(--color-accent-foreground);background:var(--color-accent);font-weight:650;font-size:1.6em;text-align:center}
.pcv-cover-empty{background:var(--color-surface-soft)}
.pcv-list{display:grid;gap:.7em;margin:0;padding:0;list-style:none}
.pcv-list li{display:grid;gap:.15em;min-width:0}
.pcv-list small{color:var(--color-text-tertiary);font-size:.8em}
.pcv-list a{text-decoration:none}
.pcv-moments{display:grid;grid-template-columns:repeat(auto-fill,minmax(8cqw,1fr));gap:.8cqw;width:100%;height:100%;overflow:hidden}
.pcv-moments img,.pcv-moments video{aspect-ratio:1;height:auto;border-radius:.8cqw}
.pf-counts{display:flex;flex-wrap:wrap;gap:.3em 1.2em;margin:0;padding:0;list-style:none;font-size:inherit}
.pf-counts strong{font-weight:700}
@keyframes pcv-float{50%{transform:translateY(-6%)}}
@keyframes pcv-spin{to{transform:rotate(360deg)}}
@keyframes pcv-pulse{50%{transform:scale(1.08)}}
@keyframes pcv-wiggle{0%,100%{transform:rotate(-4deg)}50%{transform:rotate(4deg)}}
@keyframes pcv-bounce{0%,100%{transform:translateY(0)}40%{transform:translateY(-14%)}60%{transform:translateY(-6%)}}
@keyframes pcv-fade{from{opacity:0}to{opacity:1}}
@keyframes pcv-slide{from{opacity:0;transform:translateY(14%)}to{opacity:1;transform:none}}
@keyframes pcv-glow{50%{filter:drop-shadow(0 0 1.4cqw currentColor) brightness(1.15)}}
@keyframes pcv-swing{0%,100%{transform:rotate(-8deg)}50%{transform:rotate(8deg)}}
@keyframes pcv-shake{0%,100%{transform:translateX(0)}25%{transform:translateX(-2%)}75%{transform:translateX(2%)}}
@media (prefers-reduced-motion:reduce){.pcv-l{animation:none!important}}
`;

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
};
const shortDate = (value: string | null) => (value ? new Date(value).toLocaleDateString() : '');

function boxStyle(layer: CanvasLayer): string {
  const h = layer.h ? `height:${num(layer.h)}cqw;` : '';
  return `left:${num(layer.x, 50)}%;top:${num(layer.y)}cqw;width:${num(layer.w, 30)}cqw;${h}transform:translate(-50%,-50%) rotate(${num(layer.rotation)}deg);opacity:${num(layer.opacity, 1)}`;
}

function faceStyle(layer: CanvasLayer): string {
  const style: string[] = [`--pcv-w:${num(layer.w, 30)}cqw`];
  const animation = layerAnimation(layer);
  if (animation) style.push(`animation:${cssValue(animation)}`);
  if (layer.size) style.push(`font-size:${num(layer.size)}cqw`);
  const font = layer.font ? CANVAS_FONTS[layer.font] : undefined;
  if (font) style.push(`font-family:${cssValue(font.family)}`, `font-weight:${font.weight}`);
  if (layer.align === 'left' || layer.align === 'center' || layer.align === 'right') style.push(`text-align:${layer.align}`);
  if (layer.color) style.push(`color:${cssValue(layer.color)}`);
  if (layer.bg) style.push(`background:${cssValue(layer.bg)}`);
  if (layer.radius !== undefined) style.push(`border-radius:${num(layer.radius)}cqw`);
  if (layer.border_width) style.push(`border:${num(layer.border_width)}px solid ${cssValue(layer.border_color || 'currentColor')}`);
  if (layer.shadow) style.push('box-shadow:0 .6cqw 2.2cqw rgb(0 0 0 / 38%)');
  return style.join(';');
}

/** An owner's HTML element: its own sandboxed frame, so its markup and styles stay inside it. */
function htmlFrame(markup: string, o: RenderOptions): string {
  const inner = documentShell(
    `<style>html,body{margin:0;background:transparent}body{color:${o.palette.text};font:16px/1.6 system-ui,-apple-system,sans-serif;overflow-wrap:anywhere}img,video{max-width:100%;height:auto}</style>`,
    cleanHtml(markup),
    o.origin,
  );
  return `<iframe sandbox="" referrerpolicy="no-referrer" title="Custom HTML element" srcdoc="${esc(inner)}"></iframe>`;
}

function layerBody(layer: CanvasLayer, page: ProfilePage, o: RenderOptions): string {
  const owner = page.owner;
  const name = owner.display_name || `@${owner.handle}`;
  const link = (href: string, text: string) => (href ? `<a href="${esc(href)}">${esc(text)}</a>` : `<strong>${esc(text)}</strong>`);
  switch (layer.type) {
    case 'avatar': {
      const src = safeUrl(owner.avatar, o.origin);
      return src ? `<img src="${esc(src)}" alt="${esc(name)}">` : `<span class="pcv-fallback" aria-hidden="true">${esc(name.slice(0, 1).toUpperCase())}</span>`;
    }
    case 'cover': {
      const src = safeUrl(owner.cover, o.origin);
      return src ? `<img src="${esc(src)}" alt="">` : '<span class="pcv-fallback pcv-cover-empty" aria-hidden="true"></span>';
    }
    case 'name':
      return `<h1>${esc(name)}</h1>`;
    case 'handle':
      return `@${esc(owner.handle)}`;
    case 'bio':
      return `<p>${esc(owner.bio)}</p>`;
    case 'about':
      return `<p>${esc(page.about)}</p>`;
    case 'stats':
      return `<ul class="pf-counts" aria-label="Followers"><li><strong>${o.followers}</strong> ${o.followers === 1 ? 'follower' : 'followers'}</li><li><strong>${o.following}</strong> following</li></ul>`;
    case 'actions':
      // Follow / message / edit live in the app's own bar above the page, so they always work.
      return '';
    case 'website': {
      const href = safeUrl(owner.website, o.origin);
      return href ? link(href, hostOf(href)) : '';
    }
    case 'links':
      return page.links.length ? `<ul class="pcv-list">${page.links.map((l) => `<li>${link(safeUrl(l.url, o.origin), l.label)}</li>`).join('')}</ul>` : '';
    case 'writing':
      return page.articles.length
        ? `<ul class="pcv-list">${page.articles.map((a) => `<li>${link(a.path ? safeUrl(a.path, o.origin) : '', a.title)}${a.excerpt ? `<small>${esc(a.excerpt)}</small>` : ''}</li>`).join('')}</ul>`
        : '';
    case 'posts':
      return page.posts.length
        ? `<ul class="pcv-list">${page.posts.map((p) => `<li>${link(safeUrl(`/posts/${p.id}`, o.origin), p.body)}<small>${esc(shortDate(p.created_at))}</small></li>`).join('')}</ul>`
        : '';
    case 'moments':
      return page.moments.length
        ? `<div class="pcv-moments">${page.moments
            .map((m) => {
              const src = safeUrl(m.media, o.origin);
              const label = esc(m.alt_text || m.caption || (m.media_type === 'video' ? 'Shared video' : 'Shared photo'));
              if (!src) return '';
              return m.media_type === 'video' ? `<video src="${esc(src)}" preload="metadata" muted playsinline aria-label="${label}"></video>` : `<img src="${esc(src)}" alt="${label}" loading="lazy">`;
            })
            .join('')}</div>`
        : '';
    case 'text':
      return `<p>${esc(layer.text)}</p>`;
    case 'heading':
      return `<h2>${esc(layer.text)}</h2>`;
    case 'emoji':
      return esc(layer.text);
    case 'image': {
      const src = safeUrl(layer.url, o.origin);
      return src ? `<img src="${esc(src)}" alt="${esc(layer.alt)}" loading="lazy">` : '';
    }
    case 'button': {
      const href = safeUrl(layer.url, o.origin);
      return href ? `<a href="${esc(href)}">${esc(layer.text)}</a>` : `<span>${esc(layer.text)}</span>`;
    }
    case 'html':
      return htmlFrame(String(layer.text ?? ''), o);
    default:
      return '';
  }
}

/** Layer ids end up in class names and selectors; keep them to safe characters. */
const safeId = (id: unknown) => String(id ?? '').replace(/[^\w-]/g, '');

export function renderCanvasDocument(page: ProfilePage, o: RenderOptions): string {
  const canvas = page.canvas as ProfileCanvas;
  const layers = (canvas.layers ?? []).map((l) => ({ ...l, id: safeId(l.id) }));
  const height = num(canvas.height, CANVAS_DEFAULT_HEIGHT);
  const userCss = styleText(`${page.custom_css ? scopeCss(page.custom_css, '.pcv-page') : ''}\n${canvasStyleSheet({ ...canvas, layers })}`);

  const pageStyle: string[] = [];
  if (canvas.background) pageStyle.push(`background:${cssValue(canvas.background)}`);
  const image = safeUrl(canvas.background_image, o.origin);
  if (image) {
    pageStyle.push(`background-image:url('${image.replace(/['()\s]/g, encodeURIComponent)}')`);
    if (canvas.background_fit === 'tile') pageStyle.push('background-repeat:repeat');
    else pageStyle.push('background-size:cover', 'background-position:center', 'background-repeat:no-repeat');
  }

  const body = layers
    .filter((l) => !l.hidden)
    .map((l) => `<div class="pcv-pos" style="${esc(boxStyle(l))}"><div class="pcv-l pcv-l-${l.id} pcv-t-${esc(safeId(l.type))}" style="${esc(faceStyle(l))}">${layerBody(l, page, o)}</div></div>`)
    .join('');

  return documentShell(
    `<style>${themeVars(o.palette)}${CANVAS_CSS}</style>${userCss.trim() ? `<style>${userCss}</style>` : ''}`,
    `<div class="pcv-page" style="${esc(pageStyle.join(';'))}"><div class="pcv-wrap"><div class="pcv" style="height:${height}cqw">${body}</div></div></div>`,
    o.origin,
  );
}

/* ------------------------------------------------------------------- code */

/** The values a code-mode template can use; the same as the web's `templateData`. */
export function templateData(page: ProfilePage, o: RenderOptions): TemplateData {
  const owner = page.owner;
  const profileUrl = safeUrl(`/profiles/${encodeURIComponent(owner.handle)}`, o.origin);
  return {
    display_name: owner.display_name || owner.handle,
    handle: owner.handle,
    bio: owner.bio,
    about: page.about,
    title: page.title,
    subtitle: page.subtitle,
    avatar: safeUrl(owner.avatar, o.origin),
    cover: safeUrl(owner.cover, o.origin),
    website: owner.website,
    followers: o.followers,
    following: o.following,
    profile_url: profileUrl,
    articles: page.articles.map((a) => ({ title: a.title, excerpt: a.excerpt, url: a.path ? safeUrl(a.path, o.origin) : profileUrl, cover: safeUrl(a.cover, o.origin), date: shortDate(a.published_at) })),
    posts: page.posts.map((p) => ({ body: p.body, date: shortDate(p.created_at), url: safeUrl(`/posts/${p.id}`, o.origin) })),
    moments: page.moments.map((m) => ({ media: safeUrl(m.media, o.origin), caption: m.caption, alt: m.alt_text || m.caption, is_video: m.media_type === 'video' })),
    links: page.links.map((l) => ({ label: l.label, url: l.url })),
  };
}

export function renderCodeDocument(page: ProfilePage, o: RenderOptions): string {
  const markup = cleanHtml(renderProfileTemplate(page.custom_html, templateData(page, o)));
  const css = styleText(page.custom_css);
  return documentShell(
    `<style>html,body{margin:0;background:transparent}body{min-height:100vh;color:${o.palette.text};font:16px/1.6 system-ui,-apple-system,sans-serif;overflow-wrap:anywhere}img,video{max-width:100%;height:auto}</style><style>${css}</style>`,
    markup,
    o.origin,
  );
}

export function renderProfileDocument(page: ProfilePage, o: RenderOptions): string {
  return page.mode === 'canvas' ? renderCanvasDocument(page, o) : renderCodeDocument(page, o);
}

/* ------------------------------------------------------------------ links */

export type LinkTarget = { kind: 'app'; path: string } | { kind: 'external'; url: string } | { kind: 'ignore' };

/**
 * Where a tapped link in the page should go. The server's own posts, articles and profiles open in
 * the app; other http(s) links open in the browser; anything else is dropped.
 */
const decodePart = (part: string) => {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
};

export function linkTarget(raw: string, origin: string): LinkTarget {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { kind: 'ignore' };
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return { kind: 'ignore' };
  let own = false;
  try {
    own = url.origin === new URL(origin).origin;
  } catch {
    own = false;
  }
  if (own) {
    const parts = url.pathname.split('/').filter(Boolean).map(decodePart);
    const [first = '', second = ''] = parts;
    const last = parts[parts.length - 1] ?? '';
    if (first === 'posts' && /^\d+$/.test(second)) return { kind: 'app', path: `/post/${encodeURIComponent(`post:${second}`)}` };
    if (first === 'blogs' && parts.length >= 4) return { kind: 'app', path: `/article/${encodeURIComponent(last)}` };
    if (first === 'profiles' && second) return { kind: 'app', path: `/profile/${encodeURIComponent(second.replace(/^@/, ''))}` };
    if (parts.length === 1 && first.startsWith('@')) return { kind: 'app', path: `/profile/${encodeURIComponent(first.slice(1))}` };
  }
  return { kind: 'external', url: url.href };
}
