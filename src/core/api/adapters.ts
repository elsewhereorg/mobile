import { nodeId } from '../content/ids';
import { astToPlainText, markdownToAst, readingTimeMinutes } from '../content/markdown';
import {
  DEFAULT_VIEWER_STATE,
  EMPTY_METRICS,
  type AnswerNode,
  type ArticleNode,
  type Author,
  type ContentNode,
  type DiscussionNode,
  type MediaAsset,
  type NodeId,
  type PostNode,
  type QuestionNode,
  type ReelNode,
  type ReplyNode,
} from '../content/types';
import type {
  AnswerDTO,
  BlogArticleDTO,
  DiscussionDTO,
  DiscussionReplyDTO,
  MomentAuthorDTO,
  MomentDTO,
  PostDTO,
  QuestionDTO,
} from './dto';

/** Turns server-relative media paths (`/media/...`) into absolute URLs. */
export type UrlResolver = (pathOrUrl: string) => string;

const identity: UrlResolver = (u) => u;

export function makeUrlResolver(baseUrl: string): UrlResolver {
  const base = baseUrl.replace(/\/+$/, '');
  return (u) => (/^[a-z][a-z0-9+.-]*:/i.test(u) ? u : `${base}${u.startsWith('/') ? '' : '/'}${u}`);
}

export function toAuthor(dto: MomentAuthorDTO, resolve: UrlResolver = identity): Author {
  return {
    id: String(dto.id),
    handle: dto.handle,
    displayName: dto.display_name || dto.handle,
    avatarUrl: dto.avatar ? resolve(dto.avatar) : null,
  };
}

export function postToNode(dto: PostDTO, resolve: UrlResolver = identity): PostNode {
  const nested = dto.reposted_post ?? null;
  const original = nested && !('unavailable' in nested) ? nested : null;
  // A plain repost is shown as the original post with a "reposted by" line; likes and
  // reposts on that card act on the original.
  if (!dto.body && dto.repost_of != null && original) {
    return { ...postToNode(original, resolve), repostedBy: toAuthor(dto.author, resolve), feedKey: `repost:${dto.id}` };
  }
  const id = nodeId('post', dto.id);
  return {
    id,
    remoteId: String(dto.id),
    kind: 'post',
    author: toAuthor(dto.author, resolve),
    title: null,
    bodyText: dto.body,
    bodyAst: null,
    media: (dto.media ?? []).map((m): MediaAsset => {
      const url = resolve(m.url);
      const altText = m.alt_text || null;
      const width = m.width ?? null;
      const height = m.height ?? null;
      return m.type === 'video'
        ? {
            type: 'video',
            url,
            posterUrl: m.poster ? resolve(m.poster) : null,
            width,
            height,
            durationMs: m.duration_ms ?? null,
            altText,
          }
        : { type: 'image', url, width, height, altText, blurhash: null };
    }),
    parentId: dto.reply_to != null ? nodeId('post', dto.reply_to) : null,
    rootId: null,
    depth: dto.reply_to != null ? 1 : 0,
    visibility: dto.visibility,
    metrics: { ...EMPTY_METRICS, likes: dto.like_count, replies: dto.reply_count, reposts: dto.repost_count ?? 0 },
    viewerState: { ...DEFAULT_VIEWER_STATE, liked: dto.liked, bookmarked: dto.bookmarked, reposted: dto.reposted ?? false },
    createdAt: dto.created_at,
    updatedAt: dto.updated_at,
    quoted: dto.repost_of != null ? (original ? postToNode(original, resolve) : 'unavailable') : null,
  };
}

export function momentToNode(dto: MomentDTO, resolve: UrlResolver = identity): ReelNode {
  const media: MediaAsset[] = [];
  if (dto.media) {
    const url = resolve(dto.media);
    const altText = dto.alt_text || null;
    media.push(
      dto.media_type === 'video'
        ? { type: 'video', url, posterUrl: null, width: null, height: null, durationMs: null, altText }
        : { type: 'image', url, width: null, height: null, altText, blurhash: null },
    );
  }
  return {
    id: nodeId('reel', dto.id),
    remoteId: String(dto.id),
    kind: 'reel',
    author: toAuthor(dto.author, resolve),
    title: null,
    bodyText: dto.caption || null,
    bodyAst: null,
    media,
    parentId: null,
    rootId: null,
    depth: 0,
    visibility: dto.visibility,
    metrics: {
      ...EMPTY_METRICS,
      likes: dto.like_count,
      replies: dto.comment_count,
      views: dto.view_count,
    },
    viewerState: { ...DEFAULT_VIEWER_STATE, liked: dto.liked, seen: dto.viewed },
    createdAt: dto.created_at,
    updatedAt: null,
    expiresAt: dto.expires_at,
  };
}

export function articleToNode(dto: BlogArticleDTO, resolve: UrlResolver = identity): ArticleNode {
  const bodyAst = markdownToAst(dto.body);
  return {
    id: nodeId('article', dto.id),
    remoteId: String(dto.id),
    kind: 'article',
    author: toAuthor(dto.author, resolve),
    title: dto.title,
    bodyText: dto.body,
    bodyAst,
    media: [],
    parentId: null,
    rootId: null,
    depth: 0,
    // Articles have no visibility field; only published ones are listed publicly.
    visibility: 'public',
    metrics: { ...EMPTY_METRICS },
    viewerState: { ...DEFAULT_VIEWER_STATE },
    createdAt: dto.published_at ?? dto.created_at,
    updatedAt: dto.updated_at,
    article: {
      slug: dto.slug,
      status: dto.status,
      excerpt: dto.excerpt || null,
      coverUrl: dto.cover ? resolve(dto.cover) : null,
      tags: dto.tags,
      readingTimeMinutes: readingTimeMinutes(astToPlainText(bodyAst)),
    },
  };
}

export function answerToNode(dto: AnswerDTO, resolve: UrlResolver = identity): AnswerNode {
  const parent = nodeId('question', dto.question);
  return {
    id: nodeId('answer', dto.id),
    remoteId: String(dto.id),
    kind: 'answer',
    author: toAuthor(dto.author, resolve),
    title: null,
    bodyText: dto.body,
    bodyAst: null,
    media: [],
    parentId: parent,
    rootId: parent,
    depth: 1,
    visibility: 'public',
    metrics: { ...EMPTY_METRICS, score: dto.vote_score },
    viewerState: { ...DEFAULT_VIEWER_STATE, vote: dto.viewer_vote },
    createdAt: dto.created_at,
    updatedAt: null,
    answer: { questionTitle: dto.question_title, isAccepted: dto.is_accepted },
  };
}

/** A question plus its answers, as separate nodes. */
export function questionToNodes(
  dto: QuestionDTO,
  resolve: UrlResolver = identity,
): { question: QuestionNode; answers: AnswerNode[] } {
  const answers = dto.answers.map((a) => answerToNode(a, resolve));
  const accepted = answers.find((a) => a.answer.isAccepted);
  const question: QuestionNode = {
    id: nodeId('question', dto.id),
    remoteId: String(dto.id),
    kind: 'question',
    author: toAuthor(dto.author, resolve),
    title: dto.title,
    bodyText: dto.body || null,
    bodyAst: null,
    media: [],
    parentId: null,
    rootId: null,
    depth: 0,
    visibility: 'public',
    metrics: { ...EMPTY_METRICS, replies: answers.length },
    viewerState: { ...DEFAULT_VIEWER_STATE },
    createdAt: dto.created_at,
    updatedAt: null,
    question: {
      topics: dto.topics,
      acceptedAnswerId: accepted?.id ?? null,
      answerCount: answers.length,
    },
  };
  return { question, answers };
}

/**
 * A discussion and its recursive reply tree, flattened depth-first into nodes
 * with `parentId`/`depth` set. This is the shape the FlashList tree view consumes.
 */
export function discussionToNodes(
  dto: DiscussionDTO,
  resolve: UrlResolver = identity,
): { discussion: DiscussionNode; replies: ReplyNode[] } {
  const rootId = nodeId('discussion', dto.id);
  const replies: ReplyNode[] = [];

  const visit = (reply: DiscussionReplyDTO, parentId: NodeId, depth: number) => {
    replies.push({
      id: nodeId('reply', reply.id),
      remoteId: String(reply.id),
      kind: 'reply',
      author: toAuthor(reply.author, resolve),
      title: null,
      bodyText: reply.body,
      bodyAst: null,
      media: [],
      parentId,
      rootId,
      depth,
      visibility: 'public',
      metrics: { ...EMPTY_METRICS, replies: reply.children.length },
      viewerState: { ...DEFAULT_VIEWER_STATE },
      createdAt: reply.created_at,
      updatedAt: null,
    });
    for (const child of reply.children) visit(child, nodeId('reply', reply.id), depth + 1);
  };
  for (const reply of dto.replies) visit(reply, rootId, 1);

  const discussion: DiscussionNode = {
    id: rootId,
    remoteId: String(dto.id),
    kind: 'discussion',
    author: toAuthor(dto.author, resolve),
    title: dto.title,
    bodyText: dto.body,
    bodyAst: null,
    media: [],
    parentId: null,
    rootId: null,
    depth: 0,
    visibility: 'public',
    metrics: { ...EMPTY_METRICS, replies: dto.reply_count, score: dto.vote_score },
    viewerState: { ...DEFAULT_VIEWER_STATE, vote: dto.viewer_vote },
    createdAt: dto.created_at,
    updatedAt: dto.updated_at,
    discussion: { communityId: String(dto.world), isPinned: dto.is_pinned },
  };
  return { discussion, replies };
}

/** Newest-first merge used to interleave the per-kind REST feeds into one stream. */
export function byNewest(a: ContentNode, b: ContentNode): number {
  // Parse rather than string-compare: Django may emit differing offsets/precision.
  return Date.parse(b.createdAt) - Date.parse(a.createdAt);
}
