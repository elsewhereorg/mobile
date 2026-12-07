import type {
  AppNotification,
  ChatConnection,
  ChatEvent,
  ChatMessage,
  Comment,
  Conversation,
  Page,
  PickedMedia,
  Profile,
  ProfilePage,
  World,
} from '../content/social';
import type {
  AnswerNode,
  ArticleNode,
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
  getArticle(slug: string): Promise<ArticleNode>;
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
