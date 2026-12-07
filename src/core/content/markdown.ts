import type { ArticleAst, ArticleBlock, InlineMark, InlineNode } from './types';

/**
 * Minimal Markdown → ArticleAst converter for the subset the Elsewhere web
 * editor produces (headings, paragraphs, quotes, lists, fenced code, images,
 * rules; bold/italic/strike/code/link inlines). Pure TS so it runs in tests.
 */
export function markdownToAst(markdown: string): ArticleAst {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  const blocks: ArticleBlock[] = [];
  let i = 0;

  const at = (n: number): string => lines[n] ?? '';

  while (i < lines.length) {
    const line = at(i);
    const trimmed = line.trim();

    if (trimmed === '') {
      i++;
      continue;
    }

    const fence = /^```\s*([\w+-]*)\s*$/.exec(trimmed);
    if (fence) {
      const code: string[] = [];
      i++;
      while (i < lines.length && at(i).trim() !== '```') code.push(at(i++));
      i++; // closing fence (or EOF)
      blocks.push({ type: 'code', language: fence[1] || null, code: code.join('\n') });
      continue;
    }

    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ type: 'divider' });
      i++;
      continue;
    }

    const heading = /^(#{1,6})\s+(.*)$/.exec(trimmed);
    if (heading) {
      const level = Math.min(heading[1]!.length, 3) as 1 | 2 | 3;
      blocks.push({ type: 'heading', level, children: parseInline(heading[2]!) });
      i++;
      continue;
    }

    const image = /^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)$/.exec(trimmed);
    if (image) {
      blocks.push({
        type: 'image',
        url: image[2]!,
        altText: image[1] || null,
        caption: image[3] ?? null,
      });
      i++;
      continue;
    }

    if (trimmed.startsWith('>')) {
      const quote: string[] = [];
      while (i < lines.length && at(i).trim().startsWith('>')) {
        quote.push(at(i++).trim().replace(/^>\s?/, ''));
      }
      blocks.push({ type: 'quote', children: parseInline(quote.join(' ')) });
      continue;
    }

    const listItem = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
    const firstItem = listItem.exec(line);
    if (firstItem) {
      const ordered = /\d/.test(firstItem[2]!);
      const items: InlineNode[][] = [];
      let m: RegExpExecArray | null;
      while (i < lines.length && (m = listItem.exec(at(i))) && /\d/.test(m[2]!) === ordered) {
        items.push(parseInline(m[3]!));
        i++;
      }
      blocks.push({ type: 'list', ordered, items });
      continue;
    }

    const para: string[] = [];
    while (i < lines.length && at(i).trim() !== '' && !startsBlock(at(i))) {
      para.push(at(i++).trim());
    }
    if (para.length === 0) {
      // A line that looked like a block start but matched nothing above.
      para.push(at(i++).trim());
    }
    blocks.push({ type: 'paragraph', children: parseInline(para.join(' ')) });
  }

  return { version: 1, blocks };
}

function startsBlock(line: string): boolean {
  const t = line.trim();
  return (
    /^#{1,6}\s/.test(t) ||
    t.startsWith('```') ||
    t.startsWith('>') ||
    /^(-{3,}|\*{3,}|_{3,})$/.test(t) ||
    /^([-*+]|\d+[.)])\s+/.test(t) ||
    /^!\[[^\]]*\]\([^)]+\)$/.test(t)
  );
}

const INLINE_TOKEN = /(`[^`]+`)|(\*\*[^*]+\*\*)|(__[^_]+__)|(~~[^~]+~~)|(\*[^*]+\*)|(_[^_]+_)|(\[[^\]]+\]\([^)\s]+\))/;

export function parseInline(text: string, marks: InlineMark[] = []): InlineNode[] {
  const out: InlineNode[] = [];
  let rest = text;

  const pushText = (t: string) => {
    if (!t) return;
    out.push(marks.length ? { type: 'text', text: t, marks: [...marks] } : { type: 'text', text: t });
  };

  while (rest.length > 0) {
    const m = INLINE_TOKEN.exec(rest);
    if (!m) {
      pushText(rest);
      break;
    }
    pushText(rest.slice(0, m.index));
    const tok = m[0];
    if (m[1]) {
      out.push({ type: 'text', text: tok.slice(1, -1), marks: [...marks, 'code'] });
    } else if (m[2] || m[3]) {
      out.push(...parseInline(tok.slice(2, -2), [...marks, 'bold']));
    } else if (m[4]) {
      out.push(...parseInline(tok.slice(2, -2), [...marks, 'strike']));
    } else if (m[5] || m[6]) {
      out.push(...parseInline(tok.slice(1, -1), [...marks, 'italic']));
    } else {
      const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(tok)!;
      out.push({ type: 'link', href: link[2]!, children: parseInline(link[1]!, marks) });
    }
    rest = rest.slice(m.index + tok.length);
  }
  return out;
}

/** Plain-text projection of an AST (search, previews, reading time). */
export function astToPlainText(ast: ArticleAst): string {
  const inline = (nodes: InlineNode[]): string =>
    nodes.map((n) => (n.type === 'text' ? n.text : inline(n.children))).join('');
  return ast.blocks
    .map((b) => {
      switch (b.type) {
        case 'heading':
        case 'paragraph':
        case 'quote':
          return inline(b.children);
        case 'list':
          return b.items.map(inline).join('\n');
        case 'code':
          return b.code;
        case 'image':
          return b.caption ?? '';
        case 'divider':
          return '';
      }
    })
    .filter(Boolean)
    .join('\n\n');
}

export function readingTimeMinutes(text: string, wordsPerMinute = 230): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / wordsPerMinute));
}
