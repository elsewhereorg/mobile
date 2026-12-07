import { describe, expect, test } from 'bun:test';

import { buildMockNodes } from '@/core/mocks/mock-repository';
import { formatCount } from './format';
import { getFeedItemType } from './item-types';
import { flattenUnique } from './use-home-feed';

const nodes = buildMockNodes();
const byId = (id: string) => nodes.find((n) => n.id === id)!;

describe('feed helpers', () => {
  test('item types separate structurally different cards', () => {
    expect(getFeedItemType(byId('post:101'))).toBe('post-text');
    expect(getFeedItemType(byId('post:102'))).toBe('post-gallery');
    expect(getFeedItemType(byId('post:103'))).toBe('post-video');
    expect(getFeedItemType(byId('reel:201'))).toBe('reel-video');
    expect(getFeedItemType(byId('reel:204'))).toBe('reel-image');
    expect(getFeedItemType(byId('article:301'))).toBe('article');
    expect(getFeedItemType(byId('question:401'))).toBe('question');
  });

  test('flattenUnique drops duplicates that shifted across pages', () => {
    const a = byId('post:101');
    const b = byId('post:102');
    const flat = flattenUnique({
      pages: [
        { nodes: [a, b], nextCursor: 'x' },
        { nodes: [b, byId('post:103')], nextCursor: null },
      ],
      pageParams: [null, 'x'],
    });
    expect(flat.map((n) => n.id)).toEqual(['post:101', 'post:102', 'post:103']);
  });

  test('formatCount keeps small numbers exact like the web', () => {
    expect(formatCount(1204)).toBe('1204');
    expect(formatCount(18_400)).toBe('18.4K');
    expect(formatCount(20_000)).toBe('20K');
    expect(formatCount(2_500_000)).toBe('2.5M');
  });
});
