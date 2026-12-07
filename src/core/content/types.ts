/**
 * Unified polymorphic content model.
 *
 * Every piece of user content the app renders (microblog posts, reels,
 * long-form articles, questions, answers, discussion threads and their replies) is
 * normalized into a single `ContentNode` shape. Feeds, caches, cards and the
 * interaction mutation pipeline all operate on this one type, keyed by a
 * namespaced `NodeId`.
 */

/** The format a node is rendered in. */
export type ContentKind =
  | 'post' // microblog (X-style)
  | 'reel' // vertical video / image moment (Instagram-style)
  | 'article' // long-form (Medium-style)
  | 'question' // Q&A prompt (Quora-style)
  | 'answer' // answer to a question
  | 'discussion' // community thread root (Reddit-style)
  | 'reply'; // nested reply inside a discussion or post thread

/**
 * Backend IDs are integers scoped per table, so `post 12` and `article 12`
 * would collide in a shared cache. A NodeId namespaces them: `"post:12"`.
 */
export type NodeId = `${ContentKind}:${string}`;

export interface Author {
  id: string;
  handle: string;
  displayName: string;
  avatarUrl: string | null;
}

export type MediaAsset =
  | {
      type: 'image';
      url: string;
      width: number | null;
      height: number | null;
      altText: string | null;
      blurhash: string | null;
    }
  | {
      type: 'video';
      /** Progressive MP4 or HLS (.m3u8) playlist. */
      url: string;
      posterUrl: string | null;
      width: number | null;
      height: number | null;
      durationMs: number | null;
      altText: string | null;
    };

export interface Metrics {
  likes: number;
  replies: number;
  reposts: number;
  bookmarks: number;
  views: number;
  /** Net up/down votes for questions, answers and discussions. */
  score: number;
}

export type Vote = -1 | 0 | 1;

export interface ViewerState {
  liked: boolean;
  bookmarked: boolean;
  reposted: boolean;
  vote: Vote;
  /** Reels/stories only: the viewer has already watched it. */
  seen: boolean;
}

export type Visibility = 'public' | 'followers' | 'private';

/** Block-level AST for long-form articles (rendered/edited in Milestone 4). */
export type InlineMark = 'bold' | 'italic' | 'code' | 'strike';

export type InlineNode =
  | { type: 'text'; text: string; marks?: InlineMark[] }
  | { type: 'link'; href: string; children: InlineNode[] };

export type ArticleBlock =
  | { type: 'heading'; level: 1 | 2 | 3; children: InlineNode[] }
  | { type: 'paragraph'; children: InlineNode[] }
  | { type: 'quote'; children: InlineNode[] }
  | { type: 'list'; ordered: boolean; items: InlineNode[][] }
  | { type: 'code'; language: string | null; code: string }
  | { type: 'image'; url: string; caption: string | null; altText: string | null }
  | { type: 'divider' };

export interface ArticleAst {
  version: 1;
  blocks: ArticleBlock[];
}

/** Kind-specific fields that don't belong on every node. */
export interface ArticleExtras {
  slug: string;
  status: 'draft' | 'scheduled' | 'published';
  excerpt: string | null;
  coverUrl: string | null;
  tags: string[];
  readingTimeMinutes: number;
}

export interface QuestionExtras {
  topics: string[];
  acceptedAnswerId: NodeId | null;
  answerCount: number;
}

export interface AnswerExtras {
  questionTitle: string;
  isAccepted: boolean;
}

export interface DiscussionExtras {
  communityId: string | null;
  isPinned: boolean;
}

export interface ContentNodeBase {
  id: NodeId;
  /** Raw backend primary key, used when calling REST endpoints. */
  remoteId: string;
  kind: ContentKind;
  author: Author;
  title: string | null;
  /** Plain text / Markdown source. */
  bodyText: string | null;
  /** Structured body for articles. */
  bodyAst: ArticleAst | null;
  media: MediaAsset[];
  /** Thread parent (reply → post/discussion/reply, answer → question). */
  parentId: NodeId | null;
  /** Root of the thread this node lives in, for tree queries. */
  rootId: NodeId | null;
  /** 0 for top-level content, increments per nesting level. */
  depth: number;
  visibility: Visibility;
  metrics: Metrics;
  viewerState: ViewerState;
  createdAt: string;
  updatedAt: string | null;
  /** Client-only: true while an optimistic create is in flight. */
  pending?: boolean;
  /**
   * List key when the same node appears more than once in a feed (a plain repost shows the
   * original post under the reposter's name). Interactions still target `id`.
   */
  feedKey?: string;
}

export type PostNode = ContentNodeBase & {
  kind: 'post';
  /** Set when this card is someone's plain repost of the post. */
  repostedBy?: Author | null;
  /** The post this one quotes; 'unavailable' once it is deleted, hidden or no longer public. */
  quoted?: PostNode | 'unavailable' | null;
};
export type ReelNode = ContentNodeBase & { kind: 'reel'; expiresAt: string | null };
export type ArticleNode = ContentNodeBase & { kind: 'article'; article: ArticleExtras };
export type QuestionNode = ContentNodeBase & { kind: 'question'; question: QuestionExtras };
export type AnswerNode = ContentNodeBase & { kind: 'answer'; answer: AnswerExtras };
export type DiscussionNode = ContentNodeBase & { kind: 'discussion'; discussion: DiscussionExtras };
export type ReplyNode = ContentNodeBase & { kind: 'reply' };

/** Discriminated union: narrow on `kind` to access kind-specific extras. */
export type ContentNode =
  | PostNode
  | ReelNode
  | ArticleNode
  | QuestionNode
  | AnswerNode
  | DiscussionNode
  | ReplyNode;

export type NodeOfKind<K extends ContentKind> = Extract<ContentNode, { kind: K }>;

/** Cursor-paginated page of nodes, the shape every feed query returns. */
export interface NodePage {
  nodes: ContentNode[];
  nextCursor: string | null;
}

export const EMPTY_METRICS: Metrics = {
  likes: 0,
  replies: 0,
  reposts: 0,
  bookmarks: 0,
  views: 0,
  score: 0,
};

export const DEFAULT_VIEWER_STATE: ViewerState = {
  liked: false,
  bookmarked: false,
  reposted: false,
  vote: 0,
  seen: false,
};
