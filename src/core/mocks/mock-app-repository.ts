import { answerToNode, articleToNode, byNewest, momentToNode, postToNode, questionToNodes, toAuthor } from '../api/adapters';
import type {
  AppRepository,
  ArticleDraft,
  ListParams,
  NewMoment,
  NewPost,
  NewWorld,
  ProfilePatch,
  SearchResults,
  PushRegistration,
} from '../api/app-repository';
import type { NodeThread } from '../api/repository';
import type { MessageDTO, UserDTO, WorldDTO } from '../api/dto';
import { toMessage, toProfile, toWorld } from '../api/social-adapters';
import { nodeId, parseNodeId } from '../content/ids';
import type { Announcement, AppNotification, ArticleComment, ChatConnection, ChatEvent, ChatMessage, Comment, Conversation, Page, Profile, ProfilePage, Relation, RelationKind, ReportInput, RsvpResponse, World, WorldEvent, WorldMember, WorldRole } from '../content/social';
import {
  DEFAULT_VIEWER_STATE,
  EMPTY_METRICS,
  type AnswerNode,
  type ArticleNode,
  type Author,
  type ContentNode,
  type DiscussionNode,
  type NodeId,
  type NodePage,
  type PostNode,
  type QuestionNode,
  type ReelNode,
  type ReplyNode,
} from '../content/types';
import { USERS, VIEWER } from './fixtures';
import { MOCK_FOLLOWING, MockContentRepository, type MockRepositoryOptions } from './mock-repository';

const PAGE = 8;
const now = () => new Date().toISOString();
const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();
const ALL_USERS: UserDTO[] = Object.values(USERS);

function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^\w\s-]/g, '')
      .trim()
      .replace(/[\s_-]+/g, '-')
      .slice(0, 60) || 'untitled'
  );
}

function offsetPage<T>(list: T[], cursor: string | null, size = PAGE): { items: T[]; nextCursor: string | null } {
  const start = cursor ? Number(cursor) : 0;
  const end = start + size;
  return { items: list.slice(start, end), nextCursor: end < list.length ? String(end) : null };
}

const matches = (query: string | undefined, ...fields: (string | null | undefined)[]) => {
  const q = query?.trim().toLowerCase();
  return !q || fields.some((f) => f?.toLowerCase().includes(q));
};

function world(
  id: number,
  slug: string,
  name: string,
  owner: UserDTO,
  category: string,
  description: string,
  member_count: number,
  is_member: boolean,
): WorldDTO {
  return {
    id,
    slug,
    name,
    description,
    category,
    rules: 'Be kind. Stay on topic. No spam.',
    accent: '',
    cover: `https://picsum.photos/seed/world-${slug}/1200/500`,
    owner,
    visibility: 'public',
    member_count,
    is_member,
    created_at: minutesAgo(60 * 24 * 90),
  };
}

const WORLDS: WorldDTO[] = [
  world(1, 'night-cyclists', 'Night Cyclists', USERS.jun, 'Sport', 'Group rides after dark, routes and lights.', 412, true),
  world(2, 'physics-slowly', 'Physics, Slowly', USERS.priya, 'Science', 'Questions about how things work, answered with patience.', 1_290, false),
  world(3, 'ferry-sketchbook', 'Ferry Sketchbook', USERS.amara, 'Art', 'Drawing on the commute. Share a page a day.', 236, true),
  world(4, 'self-hosting', 'Self-hosting', USERS.milo, 'Technology', 'Run your own services. Elsewhere included.', 2_048, false),
];

interface MockConversation {
  id: string;
  title: string;
  participants: UserDTO[];
  messages: MessageDTO[];
  unread: number;
}

let messageSeq = 9_000;
const msg = (conversation: number, sender: UserDTO, body: string, ago: number): MessageDTO => ({
  id: (messageSeq += 1),
  conversation,
  sender,
  body,
  attachment: null,
  reply_to: null,
  created_at: minutesAgo(ago),
  edited_at: null,
});

function seedConversations(): MockConversation[] {
  return [
    {
      id: '1',
      title: '',
      participants: [VIEWER, USERS.tomas],
      unread: 2,
      messages: [
        msg(1, USERS.tomas, 'Did the migration finish?', 180),
        msg(1, VIEWER, 'It did. pgloader was the right call.', 175),
        msg(1, USERS.tomas, 'Told you 😄', 174),
        msg(1, USERS.tomas, 'Bread on Saturday? I am trying a rye starter.', 12),
        msg(1, USERS.tomas, 'Bring the field recorder, the oven makes a great sound.', 11),
      ],
    },
    {
      id: '2',
      title: '',
      participants: [VIEWER, USERS.amara],
      unread: 0,
      messages: [
        msg(2, VIEWER, 'Your harbour piece was lovely.', 60 * 26),
        msg(2, USERS.amara, 'Thank you! Took three ferry rides to finish.', 60 * 25),
      ],
    },
    {
      id: '3',
      title: 'Night ride crew',
      participants: [VIEWER, USERS.jun, USERS.milo],
      unread: 1,
      messages: [
        msg(3, USERS.jun, 'Route for tonight is up in the World.', 95),
        msg(3, USERS.milo, 'I will bring spare lights.', 90),
        msg(3, USERS.jun, 'Meet at the bridge, 21:00.', 40),
      ],
    },
  ];
}

function seedNotifications(): AppNotification[] {
  const { tomas: a, amara: b, jun: c } = USERS;
  const actor = (u: UserDTO) => toAuthor(u);
  const at = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
  return [
    { id: '9003', kind: 'like', message: `@${a.handle} liked your post`, actor: actor(a), targetType: 'post', targetId: '106', readAt: null, createdAt: at(4) },
    { id: '9002', kind: 'follow', message: `@${b.handle} accepted your follow request`, actor: actor(b), targetType: 'profile', targetId: String(b.id), readAt: null, createdAt: at(52) },
    { id: '9001', kind: 'answer', message: `@${c.handle} answered your question`, actor: actor(c), targetType: 'question', targetId: '301', readAt: at(60), createdAt: at(60 * 20) },
  ];
}

const CANNED_REPLIES = ['Sounds good!', 'Ha, yes.', 'Let me think about it.', 'On my way.', 'Love that 🙌', 'Agreed.'];

/**
 * Full in-memory backend for mock mode (no EXPO_PUBLIC_API_URL), so every
 * screen works in Expo Go: posting, uploads, Worlds, Q&A, blogs, Studio and
 * messaging. Other participants answer after a moment over the "socket".
 */
export class MockAppRepository extends MockContentRepository implements AppRepository {
  readonly requiresSignIn = false;
  private seq = 20_000;
  private readonly worlds = new Map(WORLDS.map((w) => [String(w.id), { ...w }]));
  private readonly conversations = new Map(seedConversations().map((c) => [c.id, c]));
  private readonly following = new Set(MOCK_FOLLOWING);
  private readonly comments = new Map<NodeId, Comment[]>();
  private readonly listeners = new Map<string, Set<(event: ChatEvent) => void>>();
  private viewer: UserDTO = { ...VIEWER };
  private readonly notifications: AppNotification[] = seedNotifications();

  constructor(options: MockRepositoryOptions = {}) {
    super(options);
    // A draft so Studio has something to continue.
    const draft = articleToNode({
      id: 399,
      author: VIEWER,
      blog: 1,
      title: 'Recording a town at 4 a.m.',
      slug: 'recording-a-town-at-4am',
      excerpt: 'What a sleeping place sounds like, and how to capture it.',
      body: '## Before dawn\n\nThe town is never silent. There is a **hum** under everything.\n\n- Fridges\n- Street lights\n- The river',
      cover: null,
      tags: ['sound', 'field-recording'],
      status: 'draft',
      scheduled_at: null,
      published_at: null,
      created_at: minutesAgo(60 * 30),
      updated_at: minutesAgo(60 * 2),
    });
    this.store.set(draft.id, draft);
  }

  private nextId(): number {
    this.seq += 1;
    return this.seq;
  }

  private get viewerAuthor() {
    return toAuthor(this.viewer);
  }

  private roots(kind: ContentNode['kind']): ContentNode[] {
    return [...this.store.values()].filter((n) => n.kind === kind && n.depth === 0).sort(byNewest);
  }

  private page(list: ContentNode[], cursor: string | null): NodePage {
    const { items, nextCursor } = offsetPage(list, cursor);
    return { nodes: items, nextCursor };
  }

  private bump(id: NodeId | null, update: (n: ContentNode) => ContentNode) {
    if (!id) return;
    const node = this.store.get(id);
    if (node) this.store.set(id, update(node));
  }

  // ---- Session and people ----------------------------------------------------

  private profileOf(user: UserDTO): Profile {
    const isViewer = user.id === this.viewer.id;
    const followers = ALL_USERS.filter((u) => u.id !== user.id).length * 37 + user.id * 11;
    return {
      ...toProfile(user),
      followerCount: followers + (this.following.has(user.handle) ? 1 : 0),
      followingCount: isViewer ? this.following.size : 40 + user.id * 3,
      isFollowing: !isViewer && this.following.has(user.handle),
    };
  }

  async getViewer(): Promise<Profile | null> {
    return this.profileOf(this.viewer);
  }

  async signIn(): Promise<Profile> {
    return this.profileOf(this.viewer);
  }

  async register(): Promise<{ emailVerificationRequired: boolean }> {
    return { emailVerificationRequired: false };
  }

  async signOut(): Promise<void> {}

  async updateProfile(patch: ProfilePatch): Promise<Profile> {
    await this.delay();
    this.viewer = {
      ...this.viewer,
      display_name: patch.displayName ?? this.viewer.display_name,
      bio: patch.bio ?? this.viewer.bio,
      website: patch.website ?? this.viewer.website,
    };
    return this.profileOf(this.viewer);
  }

  async getProfile(handle: string): Promise<Profile> {
    await this.delay();
    const user = handle === this.viewer.handle ? this.viewer : ALL_USERS.find((u) => u.handle === handle);
    if (!user) throw new Error(`No one is called @${handle} here.`);
    return this.profileOf(user);
  }

  async setFollowing(profile: Profile, follow: boolean): Promise<Profile> {
    await this.delay();
    if (follow) this.following.add(profile.handle);
    else this.following.delete(profile.handle);
    return this.getProfile(profile.handle);
  }

  async getProfilePage(handle: string): Promise<ProfilePage> {
    const p = await this.getProfile(handle);
    return {
      mode: 'standard',
      canvas: {},
      custom_html: '',
      custom_css: '',
      title: p.displayName,
      subtitle: '',
      about: p.bio,
      links: p.website ? [{ label: 'Website', url: p.website }] : [],
      owner: { handle: p.handle, display_name: p.displayName, bio: p.bio, avatar: p.avatarUrl, cover: p.coverUrl, website: p.website },
      articles: [],
      posts: [],
      moments: [],
    };
  }

  async getAuthorPosts(profile: Profile, cursor: string | null): Promise<NodePage> {
    await this.delay();
    const mine = [...this.store.values()]
      .filter((n) => n.depth === 0 && n.author.handle === profile.handle && n.kind !== 'article')
      .sort(byNewest);
    return this.page(mine, cursor);
  }

  async searchPeople(query: string): Promise<Profile[]> {
    await this.delay();
    return ALL_USERS.filter((u) => u.id !== this.viewer.id && matches(query, u.handle, u.display_name, u.bio)).map((u) =>
      this.profileOf(u),
    );
  }

  async search(query: string): Promise<SearchResults> {
    await this.delay();
    const roots = [...this.store.values()].filter((n) => n.depth === 0).sort(byNewest);
    const text = (n: ContentNode) => [n.title, n.bodyText, n.author.handle, n.author.displayName];
    return {
      people: ALL_USERS.filter((u) => matches(query, u.handle, u.display_name, u.bio)).map((u) => this.profileOf(u)),
      worlds: [...this.worlds.values()].filter((w) => matches(query, w.name, w.description, w.category)).map((w) => toWorld(w)),
      articles: roots.filter(
        (n): n is ArticleNode => n.kind === 'article' && n.article.status === 'published' && matches(query, ...text(n)),
      ),
      posts: roots.filter((n): n is PostNode => n.kind === 'post' && matches(query, ...text(n))),
      questions: roots.filter((n): n is QuestionNode => n.kind === 'question' && matches(query, ...text(n))),
    };
  }

  // ---- Posts -----------------------------------------------------------------

  async createPost(input: NewPost): Promise<PostNode> {
    await this.delay();
    const node = postToNode({
      id: this.nextId(),
      author: this.viewer,
      body: input.body,
      visibility: input.visibility,
      world: null,
      reply_to: input.replyTo ? Number(parseNodeId(input.replyTo).remoteId) : null,
      like_count: 0,
      reply_count: 0,
      liked: false,
      bookmarked: false,
      created_at: now(),
      updated_at: now(),
    });
    if (input.quoteOf) {
      const original = this.store.get(input.quoteOf);
      node.quoted = original?.kind === 'post' && original.visibility === 'public' ? original : 'unavailable';
    }
    this.store.set(node.id, node);
    this.bump(input.replyTo ?? null, (p) => ({ ...p, metrics: { ...p.metrics, replies: p.metrics.replies + 1 } }));
    return node;
  }

  async getPostReplies(postId: NodeId): Promise<ContentNode[]> {
    await this.delay();
    return [...this.store.values()]
      .filter((n) => n.kind === 'post' && n.parentId === postId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  async deleteNode(node: ContentNode): Promise<void> {
    await this.delay();
    this.store.delete(node.id);
    for (const [id, n] of this.store) if (n.rootId === node.id || n.parentId === node.id) this.store.delete(id);
  }

  // ---- Moments ---------------------------------------------------------------

  async getMoments(cursor: string | null): Promise<NodePage> {
    await this.delay();
    return this.page(this.roots('reel'), cursor);
  }

  async createMoment(input: NewMoment): Promise<ReelNode> {
    await this.delay();
    const node = momentToNode({
      id: this.nextId(),
      author: this.viewer,
      kind: input.kind,
      story: {},
      caption: input.caption,
      media: input.media.uri,
      media_type: input.media.type,
      alt_text: input.altText,
      visibility: 'public',
      like_count: 0,
      comment_count: 0,
      view_count: 0,
      liked: false,
      viewed: false,
      created_at: now(),
      expires_at: input.kind === 'story' ? new Date(Date.now() + 86_400_000).toISOString() : null,
    });
    // The picker knows the real dimensions; keep them so the reel isn't letterboxed wrongly.
    const media = node.media.map((m) => ({
      ...m,
      width: input.media.width,
      height: input.media.height,
      ...(m.type === 'video' ? { durationMs: input.media.durationMs } : {}),
    })) as ReelNode['media'];
    const withMedia: ReelNode = { ...node, media };
    this.store.set(withMedia.id, withMedia);
    return withMedia;
  }

  async getComments(reelId: NodeId): Promise<Comment[]> {
    await this.delay();
    if (!this.comments.has(reelId)) {
      const seed = ALL_USERS.filter((u) => u.id !== this.viewer.id).slice(0, 3);
      this.comments.set(
        reelId,
        seed.map((u, i) => ({
          id: `${reelId}-c${i}`,
          author: toAuthor(u),
          body: ['This is wonderful.', 'Where was this?', 'The light! 😍'][i] ?? 'Nice.',
          createdAt: minutesAgo(30 - i * 7),
        })),
      );
    }
    return this.comments.get(reelId) ?? [];
  }

  async addComment(reelId: NodeId, body: string): Promise<Comment> {
    const list = await this.getComments(reelId);
    const comment: Comment = { id: `c${this.nextId()}`, author: this.viewerAuthor, body, createdAt: now() };
    this.comments.set(reelId, [...list, comment]);
    this.bump(reelId, (n) => ({ ...n, metrics: { ...n.metrics, replies: n.metrics.replies + 1 } }));
    return comment;
  }

  // ---- Blogs -----------------------------------------------------------------

  async listArticles({ cursor, query }: ListParams): Promise<NodePage> {
    await this.delay();
    const list = this.roots('article').filter(
      (n) => n.kind === 'article' && n.article.status === 'published' && matches(query, n.title, n.bodyText, n.article.tags.join(' ')),
    );
    return this.page(list, cursor);
  }

  async listMyArticles(): Promise<ArticleNode[]> {
    await this.delay();
    return [...this.store.values()]
      .filter((n): n is ArticleNode => n.kind === 'article' && n.author.id === String(this.viewer.id))
      .sort((a, b) => (b.updatedAt ?? b.createdAt).localeCompare(a.updatedAt ?? a.createdAt));
  }

  async getArticle(slug: string, authorId?: string | null): Promise<ArticleNode> {
    await this.delay();
    const found = [...this.store.values()].find((n): n is ArticleNode => n.kind === 'article' && n.article.slug === slug && (!authorId || n.author.id === authorId));
    if (!found) throw new Error('This article no longer exists.');
    return found;
  }

  async saveArticle(draft: ArticleDraft): Promise<ArticleNode> {
    await this.delay();
    const existing = draft.slug ? await this.getArticle(draft.slug) : null;
    const id = existing ? Number(existing.remoteId) : this.nextId();
    const wasPublished = existing?.article.status === 'published';
    const node = articleToNode({
      id,
      author: this.viewer,
      blog: 1,
      title: draft.title,
      slug: existing?.article.slug ?? `${slugify(draft.title)}-${id}`,
      excerpt: draft.excerpt,
      body: draft.body,
      cover: existing?.article.coverUrl ?? null,
      tags: draft.tags,
      status: draft.status,
      scheduled_at: null,
      published_at: draft.status === 'published' ? (wasPublished ? existing?.createdAt ?? now() : now()) : null,
      created_at: existing?.createdAt ?? now(),
      updated_at: now(),
    });
    this.store.set(node.id, node);
    return node;
  }

  // ---- Worlds and discussions ------------------------------------------------

  async listWorlds({ cursor, query }: ListParams): Promise<Page<World>> {
    await this.delay();
    const list = [...this.worlds.values()]
      .filter((w) => matches(query, w.name, w.description, w.category))
      .sort((a, b) => Number(b.is_member) - Number(a.is_member) || b.member_count - a.member_count)
      .map((w) => toWorld(w));
    return offsetPage(list, cursor);
  }

  async getWorld(slug: string): Promise<World> {
    await this.delay();
    const found = [...this.worlds.values()].find((w) => w.slug === slug);
    if (!found) throw new Error('This World could not be found.');
    return toWorld(found);
  }

  async setMembership(target: World, join: boolean): Promise<World> {
    await this.delay();
    const w = this.worlds.get(target.id);
    if (!w) throw new Error('This World could not be found.');
    if (w.is_member !== join) {
      w.is_member = join;
      w.member_count += join ? 1 : -1;
    }
    return toWorld(w);
  }

  async createWorld(input: NewWorld): Promise<World> {
    await this.delay();
    const id = this.nextId();
    const dto: WorldDTO = {
      ...world(id, `${slugify(input.name)}-${id}`, input.name, this.viewer, input.category, input.description, 1, true),
      rules: input.rules,
      visibility: input.visibility,
      cover: null,
      created_at: now(),
    };
    this.worlds.set(String(id), dto);
    return toWorld(dto);
  }

  async listDiscussions({ cursor, query, worldId }: ListParams & { worldId?: string }): Promise<NodePage> {
    await this.delay();
    const list = this.roots('discussion').filter(
      (n) => n.kind === 'discussion' && (!worldId || n.discussion.communityId === worldId) && matches(query, n.title, n.bodyText),
    );
    return this.page(list, cursor);
  }

  async createDiscussion(input: { worldId: string; title: string; body: string }): Promise<DiscussionNode> {
    await this.delay();
    const remote = this.nextId();
    const node: DiscussionNode = {
      id: nodeId('discussion', remote),
      remoteId: String(remote),
      kind: 'discussion',
      author: this.viewerAuthor,
      title: input.title,
      bodyText: input.body,
      bodyAst: null,
      media: [],
      parentId: null,
      rootId: null,
      depth: 0,
      visibility: 'public',
      metrics: { ...EMPTY_METRICS },
      viewerState: { ...DEFAULT_VIEWER_STATE },
      createdAt: now(),
      updatedAt: now(),
      discussion: { communityId: input.worldId, isPinned: false },
    };
    this.store.set(node.id, node);
    return node;
  }

  async replyToDiscussion(discussionId: NodeId, body: string, parentId: NodeId | null): Promise<ReplyNode> {
    await this.delay();
    const parent = parentId ? this.store.get(parentId) : null;
    const remote = this.nextId();
    const reply: ReplyNode = {
      id: nodeId('reply', remote),
      remoteId: String(remote),
      kind: 'reply',
      author: this.viewerAuthor,
      title: null,
      bodyText: body,
      bodyAst: null,
      media: [],
      parentId: parentId ?? discussionId,
      rootId: discussionId,
      depth: parent ? parent.depth + 1 : 1,
      visibility: 'public',
      metrics: { ...EMPTY_METRICS },
      viewerState: { ...DEFAULT_VIEWER_STATE },
      createdAt: now(),
      updatedAt: null,
    };
    this.store.set(reply.id, reply);
    const inc = (n: ContentNode) => ({ ...n, metrics: { ...n.metrics, replies: n.metrics.replies + 1 } });
    this.bump(discussionId, inc);
    if (parentId) this.bump(parentId, inc);
    return reply;
  }

  /** Depth-first order with siblings oldest first, whatever order replies were added in. */
  override async getThread(rootId: NodeId, signal?: AbortSignal): Promise<NodeThread> {
    const { root, children } = await super.getThread(rootId, signal);
    if (root.kind === 'question') return { root, children };
    const byParent = new Map<NodeId, ContentNode[]>();
    for (const c of children) {
      const key = c.parentId ?? rootId;
      byParent.set(key, [...(byParent.get(key) ?? []), c]);
    }
    const ordered: ContentNode[] = [];
    const visit = (id: NodeId) => {
      for (const c of (byParent.get(id) ?? []).sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
        ordered.push(c);
        visit(c.id);
      }
    };
    visit(rootId);
    return { root, children: ordered };
  }

  // ---- Answers ---------------------------------------------------------------

  async listQuestions({ cursor, query }: ListParams): Promise<NodePage> {
    await this.delay();
    return this.page(
      this.roots('question').filter((n) => matches(query, n.title, n.bodyText)),
      cursor,
    );
  }

  async createQuestion(input: { title: string; body: string; topics: string[] }): Promise<QuestionNode> {
    await this.delay();
    const { question } = questionToNodes({
      id: this.nextId(),
      author: this.viewer,
      world: null,
      title: input.title,
      body: input.body,
      topics: input.topics,
      answers: [],
      created_at: now(),
    });
    this.store.set(question.id, question);
    return question;
  }

  async answerQuestion(questionId: NodeId, body: string): Promise<AnswerNode> {
    await this.delay();
    const question = this.store.get(questionId);
    const answer = answerToNode({
      id: this.nextId(),
      question: Number(parseNodeId(questionId).remoteId),
      question_title: question?.title ?? '',
      author: this.viewer,
      body,
      is_accepted: false,
      vote_score: 0,
      viewer_vote: 0,
      created_at: now(),
    });
    this.store.set(answer.id, answer);
    this.bump(questionId, (n) =>
      n.kind === 'question'
        ? {
            ...n,
            metrics: { ...n.metrics, replies: n.metrics.replies + 1 },
            question: { ...n.question, answerCount: n.question.answerCount + 1 },
          }
        : n,
    );
    return answer;
  }

  async acceptAnswer(answer: AnswerNode): Promise<void> {
    await this.delay();
    const questionId = answer.parentId;
    for (const [id, n] of this.store) {
      if (n.kind === 'answer' && n.parentId === questionId) {
        this.store.set(id, { ...n, answer: { ...n.answer, isAccepted: id === answer.id } });
      }
    }
    this.bump(questionId, (n) => (n.kind === 'question' ? { ...n, question: { ...n.question, acceptedAnswerId: answer.id } } : n));
  }

  // ---- Messages --------------------------------------------------------------

  private toConversation(c: MockConversation): Conversation {
    const last = c.messages[c.messages.length - 1];
    return {
      id: c.id,
      title: c.title,
      isGroup: c.participants.length > 2,
      participants: c.participants.map((p) => toAuthor(p)),
      lastMessage: last ? toMessage(last) : null,
      unreadCount: c.unread,
      updatedAt: last?.created_at ?? now(),
    };
  }

  async listConversations(): Promise<Conversation[]> {
    await this.delay();
    return [...this.conversations.values()]
      .map((c) => this.toConversation(c))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async getMessages(conversationId: string, cursor: string | null): Promise<Page<ChatMessage>> {
    await this.delay();
    const c = this.conversations.get(conversationId);
    if (!c) throw new Error('This conversation no longer exists.');
    const newestFirst = [...c.messages].reverse();
    const { items, nextCursor } = offsetPage(newestFirst, cursor, 30);
    return { items: items.map((m) => toMessage(m)).reverse(), nextCursor };
  }

  async sendMessage(conversationId: string, body: string, replyToId: string | null): Promise<ChatMessage> {
    await this.delay();
    const c = this.conversations.get(conversationId);
    if (!c) throw new Error('This conversation no longer exists.');
    const dto: MessageDTO = { ...msg(Number(conversationId), this.viewer, body, 0), created_at: now(), reply_to: replyToId ? Number(replyToId) : null };
    c.messages.push(dto);
    this.scheduleReply(c);
    return toMessage(dto);
  }

  /** Someone else in the conversation types, then answers. */
  private scheduleReply(c: MockConversation) {
    const others = c.participants.filter((p) => p.id !== this.viewer.id);
    const who = others[Math.floor(Math.random() * others.length)];
    if (!who) return;
    setTimeout(() => this.emit(c.id, { type: 'typing', userId: String(who.id), typing: true }), 700);
    setTimeout(() => {
      const reply: MessageDTO = {
        ...msg(Number(c.id), who, CANNED_REPLIES[Math.floor(Math.random() * CANNED_REPLIES.length)] ?? 'Nice.', 0),
        created_at: now(),
      };
      c.messages.push(reply);
      const hasListener = (this.listeners.get(c.id)?.size ?? 0) > 0;
      if (!hasListener) c.unread += 1;
      this.emit(c.id, { type: 'typing', userId: String(who.id), typing: false });
      this.emit(c.id, { type: 'message', message: toMessage(reply) });
    }, 2_200);
  }

  private emit(conversationId: string, event: ChatEvent) {
    for (const listener of this.listeners.get(conversationId) ?? []) listener(event);
  }

  async startConversation(participantIds: string[]): Promise<Conversation> {
    await this.delay();
    const existing = [...this.conversations.values()].find(
      (c) =>
        c.participants.length === participantIds.length + 1 &&
        participantIds.every((id) => c.participants.some((p) => String(p.id) === id)),
    );
    if (existing) return this.toConversation(existing);
    const people = ALL_USERS.filter((u) => participantIds.includes(String(u.id)));
    const c: MockConversation = { id: String(this.nextId()), title: '', participants: [this.viewer, ...people], messages: [], unread: 0 };
    this.conversations.set(c.id, c);
    return this.toConversation(c);
  }

  async markRead(conversationId: string): Promise<void> {
    const c = this.conversations.get(conversationId);
    if (c) c.unread = 0;
  }

  connect(conversationId: string, onEvent: (event: ChatEvent) => void): ChatConnection {
    const set = this.listeners.get(conversationId) ?? new Set();
    set.add(onEvent);
    this.listeners.set(conversationId, set);
    return { sendTyping: () => {}, close: () => set.delete(onEvent) };
  }

  async listNotifications(): Promise<Page<AppNotification>> {
    await this.delay();
    return { items: this.notifications.map((n) => ({ ...n })), nextCursor: null };
  }

  async unreadNotificationCount(): Promise<number> {
    return this.notifications.filter((n) => !n.readAt).length;
  }

  async markNotificationRead(id: string): Promise<void> {
    const n = this.notifications.find((x) => x.id === id);
    if (n && !n.readAt) n.readAt = new Date().toISOString();
  }

  async markAllNotificationsRead(): Promise<void> {
    const now = new Date().toISOString();
    for (const n of this.notifications) n.readAt ??= now;
  }

  async registerPushDevice({ installId }: PushRegistration): Promise<{ installId: string | null }> {
    return { installId: installId ? null : `mock-install-${this.nextId()}` };
  }
  // ---- Safety ----------------------------------------------------------------------

  private readonly relations: Relation[] = [];
  readonly reports: ReportInput[] = [];

  async listRelations(): Promise<Relation[]> {
    await this.delay();
    return [...this.relations];
  }

  async setRelation(target: Pick<Author, 'id' | 'handle'>, kind: RelationKind, on: boolean): Promise<void> {
    await this.delay();
    const index = this.relations.findIndex((r) => r.kind === kind && r.target.id === target.id);
    if (on && index === -1) {
      const user = Object.values(USERS).find((u) => String(u.id) === target.id);
      this.relations.unshift({ id: String(this.nextId()), kind, target: user ? toAuthor(user) : { id: target.id, handle: target.handle, displayName: '', avatarUrl: null }, createdAt: now() });
      if (kind === 'block') this.following.delete(target.id);
    }
    if (!on && index !== -1) this.relations.splice(index, 1);
  }

  async report(input: ReportInput): Promise<void> {
    await this.delay();
    this.reports.push(input);
  }

  // ---- Article comments ---------------------------------------------------------------

  private readonly articleComments = new Map<string, ArticleComment[]>();

  async getArticleComments(article: ArticleNode): Promise<{ enabled: boolean; comments: ArticleComment[] }> {
    await this.delay();
    return { enabled: true, comments: [...(this.articleComments.get(article.id) ?? [])] };
  }

  async addArticleComment(article: ArticleNode, body: string, parentId: string | null): Promise<ArticleComment> {
    await this.delay();
    const comment: ArticleComment = { id: String(this.nextId()), author: this.viewerAuthor, parentId, body, canDelete: true, createdAt: now() };
    this.articleComments.set(article.id, [...(this.articleComments.get(article.id) ?? []), comment]);
    return comment;
  }

  async deleteArticleComment(article: ArticleNode, commentId: string): Promise<void> {
    await this.delay();
    this.articleComments.set(article.id, (this.articleComments.get(article.id) ?? []).filter((c) => c.id !== commentId && c.parentId !== commentId));
  }

  // ---- World management -----------------------------------------------------------------

  private readonly worldMembers = new Map<string, WorldMember[]>();
  private readonly worldEvents = new Map<string, WorldEvent[]>();
  private readonly worldAnnouncements = new Map<string, Announcement[]>();

  private membersOf(world: World): WorldMember[] {
    let members = this.worldMembers.get(world.id);
    if (!members) {
      const others = Object.values(USERS).filter((u) => String(u.id) !== String(this.viewer.id) && String(u.id) !== world.owner.id).slice(0, 3);
      members = [
        { id: `${world.id}-owner`, user: world.owner, role: 'owner', joinedAt: world.createdAt },
        ...others.map((u, i): WorldMember => ({ id: `${world.id}-${u.id}`, user: toAuthor(u), role: i === 0 ? 'moderator' : 'member', joinedAt: world.createdAt })),
      ];
      this.worldMembers.set(world.id, members);
    }
    const isMember = this.worlds.get(world.id)?.is_member ?? world.isMember;
    const viewerId = String(this.viewer.id);
    const withViewer = members.filter((m) => m.user.id !== viewerId || world.owner.id === viewerId);
    if (isMember && world.owner.id !== viewerId) withViewer.push({ id: `${world.id}-viewer`, user: this.viewerAuthor, role: 'member', joinedAt: now() });
    return withViewer;
  }

  async getWorldMembers(world: World): Promise<{ viewerRole: WorldRole | null; members: WorldMember[] }> {
    await this.delay();
    const members = this.membersOf(world);
    const viewer = members.find((m) => m.user.id === String(this.viewer.id));
    return { viewerRole: viewer?.role ?? null, members };
  }

  async setWorldMemberRole(world: World, userId: string, role: 'moderator' | 'member'): Promise<WorldMember> {
    await this.delay();
    const members = this.membersOf(world);
    const member = members.find((m) => m.user.id === userId);
    if (!member || member.role === 'owner') throw new Error('The owner\'s role cannot be changed.');
    member.role = role;
    return { ...member };
  }

  async removeWorldMember(world: World, userId: string): Promise<void> {
    await this.delay();
    this.worldMembers.set(world.id, this.membersOf(world).filter((m) => m.user.id !== userId || m.role === 'owner'));
  }

  async listWorldEvents(world: World): Promise<WorldEvent[]> {
    await this.delay();
    return this.eventsOf(world).map((e) => ({ ...e }));
  }

  private eventsOf(world: World): WorldEvent[] {
    if (!this.worldEvents.has(world.id)) {
      const start = new Date(Date.now() + 3 * 86_400_000);
      start.setHours(18, 0, 0, 0);
      this.worldEvents.set(world.id, [{ id: `${world.id}-e1`, title: `${world.name} meetup`, description: 'An evening to meet the people behind the posts.', location: 'Community hall', startsAt: start.toISOString(), endsAt: new Date(start.getTime() + 2 * 3_600_000).toISOString(), goingCount: 6, interestedCount: 3, viewerResponse: null }]);
    }
    return this.worldEvents.get(world.id) ?? [];
  }

  async respondToEvent(world: World, eventId: string, response: RsvpResponse | null): Promise<WorldEvent> {
    await this.delay();
    const event = this.eventsOf(world).find((e) => e.id === eventId);
    if (!event) throw new Error('This event no longer exists.');
    const count = (r: RsvpResponse | null, delta: number) => {
      if (r === 'going') event.goingCount += delta;
      if (r === 'interested') event.interestedCount += delta;
    };
    count(event.viewerResponse, -1);
    count(response, 1);
    event.viewerResponse = response;
    return { ...event };
  }

  async listAnnouncements(world: World): Promise<Announcement[]> {
    await this.delay();
    if (!this.worldAnnouncements.has(world.id)) {
      this.worldAnnouncements.set(world.id, [{ id: `${world.id}-a1`, title: `Welcome to ${world.name}`, body: 'Read the rules, say hello in a discussion, and keep it kind.', isPinned: true, author: world.owner, createdAt: world.createdAt }]);
    }
    return [...(this.worldAnnouncements.get(world.id) ?? [])];
  }

  async createAnnouncement(world: World, input: { title: string; body: string; notifyMembers: boolean }): Promise<Announcement> {
    await this.delay();
    const announcement: Announcement = { id: String(this.nextId()), title: input.title, body: input.body, isPinned: false, author: this.viewerAuthor, createdAt: now() };
    this.worldAnnouncements.set(world.id, [announcement, ...(await this.listAnnouncements(world))]);
    return announcement;
  }
}
