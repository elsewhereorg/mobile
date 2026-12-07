import { describe, expect, test } from 'bun:test';

import { nodeId, parseNodeId } from './ids';
import { applyInteraction, currentInteraction } from './interactions';
import { astToPlainText, markdownToAst, parseInline } from './markdown';
import { DEFAULT_VIEWER_STATE, EMPTY_METRICS, type PostNode } from './types';

const basePost: PostNode = {
  id: 'post:1',
  remoteId: '1',
  kind: 'post',
  author: { id: '1', handle: 'a', displayName: 'A', avatarUrl: null },
  title: null,
  bodyText: 'hi',
  bodyAst: null,
  media: [],
  parentId: null,
  rootId: null,
  depth: 0,
  visibility: 'public',
  metrics: { ...EMPTY_METRICS, likes: 5, score: 3 },
  viewerState: { ...DEFAULT_VIEWER_STATE },
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: null,
};

describe('node ids', () => {
  test('round-trips and rejects junk', () => {
    expect(nodeId('article', 12)).toBe('article:12');
    expect(parseNodeId('article:12')).toEqual({ kind: 'article', remoteId: '12' });
    expect(() => parseNodeId('nope:1')).toThrow();
    expect(() => parseNodeId('post:')).toThrow();
  });
});

describe('applyInteraction', () => {
  test('like/unlike adjusts count and is idempotent', () => {
    const liked = applyInteraction(basePost, { type: 'like', value: true });
    expect(liked.viewerState.liked).toBe(true);
    expect(liked.metrics.likes).toBe(6);
    expect(applyInteraction(liked, { type: 'like', value: true })).toBe(liked);
    expect(applyInteraction(liked, { type: 'like', value: false }).metrics.likes).toBe(5);
  });

  test('vote switches from up to down by 2', () => {
    const up = applyInteraction(basePost, { type: 'vote', value: 1 });
    expect(up.metrics.score).toBe(4);
    const down = applyInteraction(up, { type: 'vote', value: -1 });
    expect(down.metrics.score).toBe(2);
    expect(applyInteraction(down, { type: 'vote', value: 0 }).metrics.score).toBe(3);
  });

  test('rollback via currentInteraction restores the prior value relatively', () => {
    const rollback = currentInteraction(basePost, 'like');
    const optimistic = applyInteraction(basePost, { type: 'like', value: true });
    // Someone else's like lands meanwhile (server refetch bumps count).
    const concurrent = { ...optimistic, metrics: { ...optimistic.metrics, likes: optimistic.metrics.likes + 1 } };
    const rolledBack = applyInteraction(concurrent, rollback);
    expect(rolledBack.viewerState.liked).toBe(false);
    expect(rolledBack.metrics.likes).toBe(6); // 5 original + 1 concurrent
  });
});

describe('markdownToAst', () => {
  test('parses the block subset', () => {
    const ast = markdownToAst(
      [
        '# Title',
        '',
        'Para **bold** and *it* with [link](https://x.y).',
        'continues here.',
        '',
        '- one',
        '- two',
        '',
        '1. first',
        '',
        '> quoted',
        '',
        '```ts',
        'const a = 1;',
        '```',
        '',
        '![alt](https://img/x.png "cap")',
        '',
        '---',
      ].join('\n'),
    );
    expect(ast.blocks.map((b) => b.type)).toEqual([
      'heading',
      'paragraph',
      'list',
      'list',
      'quote',
      'code',
      'image',
      'divider',
    ]);
    const para = ast.blocks[1];
    expect(para?.type === 'paragraph' && para.children.some((c) => c.type === 'link')).toBe(true);
    expect(astToPlainText(ast)).toContain('continues here.');
    const code = ast.blocks[5];
    expect(code).toEqual({ type: 'code', language: 'ts', code: 'const a = 1;' });
  });

  test('nested inline marks accumulate', () => {
    expect(parseInline('**bold `code`**')).toEqual([
      { type: 'text', text: 'bold ', marks: ['bold'] },
      { type: 'text', text: 'code', marks: ['bold', 'code'] },
    ]);
  });

  test('unterminated fence does not loop forever', () => {
    const ast = markdownToAst('```\nnever closed');
    expect(ast.blocks).toEqual([{ type: 'code', language: null, code: 'never closed' }]);
  });
});
