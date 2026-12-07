import { describe, expect, test } from 'bun:test';

import { hasCustomDesign, type ProfilePage } from '../../../core/content/social';
import type { Palette } from '../../../ui/theme';
import { cleanHtml, linkTarget, renderCanvasDocument, renderCodeDocument, safeUrl } from './render-page';

const origin = 'https://social.example';
const palette = new Proxy({}, { get: () => '#000000' }) as Palette;
const opts = { origin, palette, followers: 3, following: 1 };

function page(patch: Partial<ProfilePage> = {}): ProfilePage {
  return {
    mode: 'standard',
    canvas: {},
    custom_html: '',
    custom_css: '',
    title: 'Ada',
    subtitle: '',
    about: 'About me',
    links: [{ label: 'Site', url: 'https://ada.example' }],
    owner: { handle: 'ada', display_name: 'Ada <Lovelace>', bio: 'Engines', avatar: '/media/a.png', cover: null, website: '' },
    articles: [{ title: 'Notes', excerpt: '', path: '/blogs/@ada/main/notes', cover: null, published_at: null }],
    posts: [{ id: 7, body: 'Hello', created_at: '2026-01-02T00:00:00Z' }],
    moments: [],
    ...patch,
  };
}

describe('hasCustomDesign', () => {
  test('standard page, empty canvas and blank code fall back to the default profile', () => {
    expect(hasCustomDesign(page())).toBe(false);
    expect(hasCustomDesign(page({ mode: 'canvas', canvas: { layers: [] } }))).toBe(false);
    expect(hasCustomDesign(page({ mode: 'code', custom_html: '  ' }))).toBe(false);
    expect(hasCustomDesign(null)).toBe(false);
  });
  test('a canvas with layers or non-empty HTML is custom', () => {
    expect(hasCustomDesign(page({ mode: 'canvas', canvas: { layers: [{ id: 'name-1', type: 'name' }] } }))).toBe(true);
    expect(hasCustomDesign(page({ mode: 'code', custom_html: '<h1>{{display_name}}</h1>' }))).toBe(true);
  });
});

describe('renderCanvasDocument', () => {
  const doc = renderCanvasDocument(
    page({
      mode: 'canvas',
      custom_css: 'body { background: red }',
      canvas: {
        height: 90,
        background: '#123456',
        layers: [
          { id: 'name-1', type: 'name', x: 50, y: 10, w: 50 },
          { id: 'avatar-1', type: 'avatar', x: 20, y: 20, w: 18, h: 18 },
          { id: 'posts-1', type: 'posts', x: 50, y: 50, w: 40 },
          { id: 'stats-1', type: 'stats', x: 50, y: 60, w: 40 },
          { id: 'text-1', type: 'text', x: 50, y: 70, w: 40, text: '<script>alert(1)</script>', css: '& { color: blue }' },
          { id: 'hide-1', type: 'heading', x: 0, y: 0, w: 10, text: 'secret', hidden: true },
          { id: 'html-1', type: 'html', x: 50, y: 80, w: 40, h: 10, text: '<b>hi</b><script>x()</script>' },
        ],
      },
    }),
    opts,
  );
  test('escapes profile data and free text', () => {
    expect(doc).toContain('Ada &lt;Lovelace&gt;');
    expect(doc).not.toContain('<script>');
  });
  test('resolves media and links against the server', () => {
    expect(doc).toContain('src="https://social.example/media/a.png"');
    expect(doc).toContain('href="https://social.example/posts/7"');
  });
  test('scopes page and element CSS, and skips hidden layers', () => {
    expect(doc).toContain('.pcv-page { background: red }');
    expect(doc).toContain('.pcv-l-text-1 { color: blue }');
    expect(doc).not.toContain('secret');
    expect(doc).toContain('<strong>3</strong> followers');
  });
  test('owner HTML goes into a sandboxed frame, cleaned', () => {
    expect(doc).toContain('<iframe sandbox=""');
    expect(doc).toContain('&lt;b&gt;hi&lt;/b&gt;');
    expect(doc).not.toContain('x()');
  });
  test('blocks scripts by policy', () => {
    expect(doc).toContain("script-src 'none'");
  });
});

describe('renderCodeDocument', () => {
  test('fills the template with escaped values and keeps the owner CSS', () => {
    const doc = renderCodeDocument(page({ mode: 'code', custom_html: '<h1>{{display_name}}</h1>{{#posts}}<a href="{{url}}">{{body}}</a>{{/posts}}', custom_css: 'h1 { color: gold }' }), opts);
    expect(doc).toContain('<h1>Ada &lt;Lovelace&gt;</h1>');
    expect(doc).toContain('<a href="https://social.example/posts/7">Hello</a>');
    expect(doc).toContain('h1 { color: gold }');
  });
  test('cannot close its style tag early', () => {
    const doc = renderCodeDocument(page({ mode: 'code', custom_html: '<p>x</p>', custom_css: 'p{}</style><script>bad()</script>' }), opts);
    expect(doc).not.toContain('</style><script>');
  });
});

describe('cleanHtml', () => {
  test('removes scripts, handlers, refreshes and script URLs', () => {
    const out = cleanHtml('<p onclick="x()">a</p><meta http-equiv="refresh" content="0;url=https://e.x"><a href="javascript:alert(1)">b</a><script>y()</script><form><input></form>');
    expect(out).not.toMatch(/onclick|<meta|javascript:|<script|<form/i);
    expect(out).toContain('<p>a</p>');
  });
});

test('keeps the style block owners put inside their HTML (their page CSS)', () => {
  const doc = renderCodeDocument(page({ mode: 'code', custom_html: '<!doctype html><html><head><style>.hero { color: lime }</style></head><body><p class="hero">x</p></body></html>' }), opts);
  expect(doc).toContain('<style>.hero { color: lime }</style>');
});

describe('cleanHtml against nested tags', () => {
  test.each([
    '<me<meta>ta http-equiv="refresh" content="0;url=https://e.x">',
    '<scr<script>x</script>ipt>bad()</scr<script>y</script>ipt>',
    '<a o<b onclick="1">nclick="x()">a</a>',
    '<a href="javas<script></script>cript:alert(1)">b</a>',
  ])('%p', (input) => {
    expect(cleanHtml(input)).not.toMatch(/<meta|<script|onclick=|href="javascript:/i);
  });
});

describe('style text', () => {
  test('no `<` from owner CSS survives in either mode', () => {
    const css = 'p{} </sty</style>le><img src=x>';
    const code = renderCodeDocument(page({ mode: 'code', custom_html: '<p>x</p>', custom_css: css }), opts);
    const canvas = renderCanvasDocument(page({ mode: 'canvas', custom_css: css, canvas: { layers: [{ id: 'n', type: 'name', x: 1, y: 1, w: 1 }] } }), opts);
    for (const doc of [code, canvas]) {
      expect(doc).not.toContain('<img src=x>');
      expect(doc.match(/<\/style>/g)?.length).toBe(doc.match(/<style>/g)?.length);
    }
  });
});

describe('safeUrl', () => {
  test('keeps http(s) and resolves relative paths; drops other schemes', () => {
    expect(safeUrl('/media/x.png', origin)).toBe('https://social.example/media/x.png');
    expect(safeUrl('javascript:alert(1)', origin)).toBe('');
    expect(safeUrl('data:text/html,hi', origin)).toBe('');
    expect(safeUrl('', origin)).toBe('');
  });
});

describe('linkTarget', () => {
  test.each([
    ['https://social.example/posts/7', { kind: 'app', path: '/post/post%3A7' }],
    ['https://social.example/blogs/@ada/main/notes', { kind: 'app', path: '/article/notes' }],
    ['https://social.example/profiles/bob', { kind: 'app', path: '/profile/bob' }],
    ['https://social.example/@bob', { kind: 'app', path: '/profile/bob' }],
    ['https://other.example/x', { kind: 'external', url: 'https://other.example/x' }],
    ['https://social.example/%E0%A4%A', { kind: 'external', url: 'https://social.example/%E0%A4%A' }],
    ['mailto:a@b.c', { kind: 'ignore' }],
    ['not a url', { kind: 'ignore' }],
  ])('%p', (url, expected) => {
    expect(linkTarget(url, origin)).toEqual(expected as ReturnType<typeof linkTarget>);
  });
});
