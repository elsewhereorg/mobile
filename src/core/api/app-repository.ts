import type {
  Announcement,
  AppNotification,
  ArticleComment,
  ChatConnection,
  ChatEvent,
  ChatMessage,
  Comment,
  Conversation,
  Page,
  PickedMedia,
  Profile,
  ProfilePage,
  Relation,
  RelationKind,
  ReportInput,
  RsvpResponse,
  World,
  WorldEvent,
  WorldMember,
  WorldRole,
} from '../content/social';
import type {
  AnswerNode,
  ArticleNode,
  Author,
  ContentNode,
  DiscussionNode,
  NodeId,
  NodePage,
  PostNode,
  QuestionNode,
  ReelNode,
  ReplyNode,
  Visibility,
} from '../content/types';
import type { ContentRepository } from './repository';

export interface ProfilePatch {
  displayName?: string;
  bio?: string;
  website?: string;
}

export interface NewPost {
  /** Quote this post: the new post embeds it. Only public posts can be quoted. */
  quoteOf?: NodeId | null;
  body: string;
  visibility: Visibility;
  /** Reply to a post (threads). */
  replyTo?: NodeId | null;
}

export interface NewMoment {
  caption: string;
  altText: string;
  media: PickedMedia;
  /** Stories expire after 24 hours; posts stay. */
  kind: 'post' | 'story';
}

export interface ArticleDraft {
  /** Set when editing an existing article. */
  slug: string | null;
  title: string;
  body: string;
  excerpt: string;
  tags: string[];
  status: 'draft' | 'published';
}

export interface NewWorld {
  name: string;
  description: string;
  category: string;
  rules: string;
  visibility: 'public' | 'private';
}

export interface SearchResults {
  people: Profile[];
  worlds: World[];
  articles: ArticleNode[];
  posts: PostNode[];
  questions: QuestionNode[];
}

export interface NewAccount {
  email: string;
  /** Unique @handle: letters, numbers, hyphens and underscores. */
  handle: string;
  displayName: string;
  password: string;
}

export interface ListParams {
  cursor: string | null;
  query?: string;
}

/**
 * Everything the app reads and writes. Extends the content boundary from M1 with
 * accounts, authoring, Worlds, Q&A and messaging. Implemented over REST
 * (HttpAppRepository) and in memory (MockAppRepository).
 */
export interface AppRepository extends ContentRepository {
  /** True when the backend requires a sign-in before anything else. */
  readonly requiresSignIn: boolean;

  // Session and people
  getViewer(): Promise<Profile | null>;
  signIn(email: string, password: string): Promise<Profile>;
  /** Create an account. The caller signs in afterwards unless email verification is required. */
  register(input: NewAccount): Promise<{ emailVerificationRequired: boolean }>;
  signOut(): Promise<void>;
  updateProfile(patch: ProfilePatch): Promise<Profile>;
  getProfile(handle: string): Promise<Profile>;
  /** The owner's page design (custom canvas or HTML, or the standard page). */
  getProfilePage(handle: string): Promise<ProfilePage>;
  setFollowing(profile: Profile, follow: boolean): Promise<Profile>;
  getAuthorPosts(profile: Profile, cursor: string | null): Promise<NodePage>;
  searchPeople(query: string): Promise<Profile[]>;
  search(query: string): Promise<SearchResults>;

  // Posts
  createPost(input: NewPost): Promise<PostNode>;
  getPostReplies(postId: NodeId): Promise<ContentNode[]>;
  deleteNode(node: ContentNode): Promise<void>;

  // Moments
  getMoments(cursor: string | null): Promise<NodePage>;
  createMoment(input: NewMoment): Promise<ReelNode>;
  getComments(reelId: NodeId): Promise<Comment[]>;
  addComment(reelId: NodeId, body: string): Promise<Comment>;

  // Blogs and Studio
  listArticles(params: ListParams): Promise<NodePage>;
  /** The viewer's own articles in every status (Studio). */
  listMyArticles(): Promise<ArticleNode[]>;
  /** Slugs are unique per author; pass the author's id when known (links from notifications). */
  getArticle(slug: string, authorId?: string | null): Promise<ArticleNode>;
  saveArticle(draft: ArticleDraft): Promise<ArticleNode>;

  // Worlds and discussions
  listWorlds(params: ListParams): Promise<Page<World>>;
  getWorld(slug: string): Promise<World>;
  setMembership(world: World, join: boolean): Promise<World>;
  createWorld(input: NewWorld): Promise<World>;
  listDiscussions(params: ListParams & { worldId?: string }): Promise<NodePage>;
  createDiscussion(input: { worldId: string; title: string; body: string }): Promise<DiscussionNode>;
  replyToDiscussion(discussionId: NodeId, body: string, parentId: NodeId | null): Promise<ReplyNode>;

  // Answers
  listQuestions(params: ListParams): Promise<NodePage>;
  createQuestion(input: { title: string; body: string; topics: string[] }): Promise<QuestionNode>;
  answerQuestion(questionId: NodeId, body: string): Promise<AnswerNode>;
  acceptAnswer(answer: AnswerNode): Promise<void>;

  // Safety: blocks, mutes and reports
  /** The viewer's blocks and mutes. */
  listRelations(): Promise<Relation[]>;
  /** Block or mute (on) or undo it (off). Blocking also removes follows both ways. */
  setRelation(target: Pick<Author, 'id' | 'handle'>, kind: RelationKind, on: boolean): Promise<void>;
  report(input: ReportInput): Promise<void>;

  // Article comments
  getArticleComments(article: ArticleNode): Promise<{ enabled: boolean; comments: ArticleComment[] }>;
  addArticleComment(article: ArticleNode, body: string, parentId: string | null): Promise<ArticleComment>;
  deleteArticleComment(article: ArticleNode, commentId: string): Promise<void>;

  // World management
  /** Members, owner first, and the viewer's own role (null when not a member). */
  getWorldMembers(world: World): Promise<{ viewerRole: WorldRole | null; members: WorldMember[] }>;
  setWorldMemberRole(world: World, userId: string, role: 'moderator' | 'member'): Promise<WorldMember>;
  removeWorldMember(world: World, userId: string): Promise<void>;
  listWorldEvents(world: World): Promise<WorldEvent[]>;
  /** Answer an event; null withdraws the answer. */
  respondToEvent(world: World, eventId: string, response: RsvpResponse | null): Promise<WorldEvent>;
  listAnnouncements(world: World): Promise<Announcement[]>;
  createAnnouncement(world: World, input: { title: string; body: string; notifyMembers: boolean }): Promise<Announcement>;

  // Messages
  listConversations(): Promise<Conversation[]>;
  /** Newest page first; `nextCursor` walks back in time. Items are oldest → newest within a page. */
  getMessages(conversationId: string, cursor: string | null): Promise<Page<ChatMessage>>;
  sendMessage(conversationId: string, body: string, replyToId: string | null): Promise<ChatMessage>;
  startConversation(participantIds: string[]): Promise<Conversation>;
  markRead(conversationId: string): Promise<void>;
  connect(conversationId: string, onEvent: (event: ChatEvent) => void): ChatConnection;

  // Notifications
  /** Newest first. */
  listNotifications(cursor: string | null): Promise<Page<AppNotification>>;
  unreadNotificationCount(): Promise<number>;
  markNotificationRead(id: string): Promise<void>;
  markAllNotificationsRead(): Promise<void>;
  /**
   * Register this install's Expo push token. Pass the install secret saved from an earlier
   * registration; the first registration of a token returns a new one to save. A token already
   * bound to another install is refused (ApiError 409).
   */
  registerPushDevice(input: PushRegistration): Promise<{ installId: string | null }>;
}

export interface PushRegistration {
  token: string;
  platform: 'ios' | 'android';
  installId: string | null;
}
