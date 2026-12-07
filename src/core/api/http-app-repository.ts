import { parseNodeId } from '../content/ids';
import type { Announcement, AppNotification, ArticleComment, ChatConnection, ChatEvent, ChatMessage, Comment, Conversation, Page, Profile, ProfilePage, Relation, RelationKind, ReportInput, RsvpResponse, World, WorldEvent, WorldMember, WorldRole } from '../content/social';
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
} from '../content/types';
import { answerToNode, articleToNode, discussionToNodes, momentToNode, postToNode, questionToNodes } from './adapters';
import type {
  AppRepository,
  ArticleDraft,
  ListParams,
  NewAccount,
  NewMoment,
  NewPost,
  NewWorld,
  ProfilePatch,
  PushRegistration,
  SearchResults,
} from './app-repository';
import { ApiError, pathId, type ApiClient } from './client';
import type {
  AccessTokenDTO,
  AnswerDTO,
  BlogArticleDTO,
  ConversationDTO,
  CurrentUserDTO,
  DiscussionDTO,
  FollowDTO,
  MessageDTO,
  MomentCommentDTO,
  MomentDTO,
  NotificationDTO,
  PaginatedDTO,
  PostDTO,
  PublicProfileDTO,
  PushDeviceDTO,
  QuestionDTO,
  StudioSiteDTO,
  WebSocketTicketDTO,
  WorldDTO,
  AnnouncementDTO,
  ArticleCommentDTO,
  UserRelationDTO,
  WorldEventDTO,
  WorldMemberDTO,
} from './dto';
import { HttpContentRepository } from './http-repository';
import { announcementFromDTO, articleCommentFromDTO, relationFromDTO, toComment, toConversation, toMessage, toNotification, toProfile, toProfilePage, toWorld, worldEventFromDTO, worldMemberFromDTO } from './social-adapters';

/** Holds the short-lived access token. The refresh token lives in the native cookie jar. */
export class TokenStore {
  private token: string | null = null;
  get = (): string | null => this.token;
  set = (token: string | null): void => {
    this.token = token;
  };
}

/** Resolves when `promise` settles or after `ms`, whichever is first. Never rejects. */
function settleWithin(promise: Promise<unknown> | null, ms: number): Promise<void> {
  if (!promise) return Promise.resolve();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, ms);
  });
  return Promise.race([promise.then(() => undefined, () => undefined), timeout]).finally(() => clearTimeout(timer));
}

type Results<T> = PaginatedDTO<T> | T[];
const items = <T>(page: Results<T>): T[] => (Array.isArray(page) ? page : page.results);
const nextOf = <T>(page: Results<T>): string | null => (Array.isArray(page) ? null : page.next);

/**
 * AppRepository over the Django REST API.
 * Auth matches the web client: a CSRF-protected login returns an access token
 * and sets an HttpOnly refresh cookie, which React Native's fetch keeps in the
 * platform cookie store between launches.
 */
export class HttpAppRepository extends HttpContentRepository implements AppRepository {
  readonly requiresSignIn = true;
  private csrfToken: string | null = null;
  private viewer: Profile | null = null;
  private refreshing: Promise<boolean> | null = null;
  /** This install's push token once registered, so sign-out can stop pushes to it. */
  private pushToken: string | null = null;
  /** Bumped on sign-out, so a push registration that lands afterwards knows to undo itself. */
  private session = 0;
  /** The registration in flight, so sign-out can briefly wait for it and disable its device while still signed in. */
  private pushRegistration: Promise<unknown> | null = null;
  /** How long sign-out waits on each push request before going ahead without it. */
  pushSignOutWaitMs = 3000;

  constructor(
    api: ApiClient,
    private readonly tokens: TokenStore,
  ) {
    super(api);
  }

  // ---- Session ---------------------------------------------------------------

  private async csrfHeaders(): Promise<Record<string, string>> {
    if (!this.csrfToken) {
      const res = await this.api.get<{ csrfToken: string }>('auth/csrf/');
      this.csrfToken = res.csrfToken;
    }
    return { 'X-CSRFToken': this.csrfToken };
  }

  /** Exchange the refresh cookie for a new access token. Concurrent callers share one request. */
  refresh(): Promise<boolean> {
    this.refreshing ??= (async () => {
      try {
        const res = await this.api.post<AccessTokenDTO | undefined>('auth/token/refresh/', {}, await this.csrfHeaders());
        this.tokens.set(res?.access ?? null);
        return Boolean(res?.access);
      } catch {
        this.tokens.set(null);
        return false;
      } finally {
        this.refreshing = null;
      }
    })();
    return this.refreshing;
  }

  async getViewer(): Promise<Profile | null> {
    if (!this.tokens.get() && !(await this.refresh())) return null;
    try {
      const me = await this.api.get<CurrentUserDTO>('auth/me/');
      this.viewer = await this.profileWithCounts(toProfile(me, this.resolve));
      return this.viewer;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return null;
      throw err;
    }
  }

  async signIn(email: string, password: string): Promise<Profile> {
    const res = await this.api.post<AccessTokenDTO>('auth/token/', { email, password }, await this.csrfHeaders());
    this.tokens.set(res.access);
    const viewer = await this.getViewer();
    if (!viewer) throw new Error('Signed in, but the account could not be loaded.');
    return viewer;
  }

  async register(input: NewAccount): Promise<{ emailVerificationRequired: boolean }> {
    const res = await this.api.post<{ email_verification_required?: boolean }>(
      'auth/register/',
      {
        email: input.email,
        username: input.handle,
        handle: input.handle,
        display_name: input.displayName,
        password: input.password,
      },
      await this.csrfHeaders(),
    );
    return { emailVerificationRequired: res?.email_verification_required === true };
  }

  async signOut(): Promise<void> {
    try {
      // Give an in-flight registration a moment to land, so its device is disabled below while still signed in.
      // If it lands even later, it sees the new session number and disables its own device (registerPushDevice).
      await settleWithin(this.pushRegistration, this.pushSignOutWaitMs);
      this.pushRegistration = null;
      this.session += 1;
      const pushToken = this.pushToken;
      this.pushToken = null;
      if (pushToken) {
        // Best effort: the server keeps the token bound to this install but stops pushing to it.
        await settleWithin(this.api.delete(`push-devices/${encodeURIComponent(pushToken)}/`), this.pushSignOutWaitMs);
      }
      await this.api.post('auth/logout/', {}, await this.csrfHeaders());
    } finally {
      this.tokens.set(null);
      this.viewer = null;
      this.csrfToken = null;
    }
  }

  private async requireViewer(): Promise<Profile> {
    const viewer = this.viewer ?? (await this.getViewer());
    if (!viewer) throw new ApiError(401, 'auth/me/', { detail: 'Sign in to continue.' });
    return viewer;
  }

  private async profileWithCounts(profile: Profile): Promise<Profile> {
    try {
      return await this.getProfile(profile.handle);
    } catch {
      return profile;
    }
  }

  async updateProfile(patch: ProfilePatch): Promise<Profile> {
    const me = await this.api.patch<CurrentUserDTO>('auth/me/', {
      display_name: patch.displayName,
      bio: patch.bio,
      website: patch.website,
    });
    this.viewer = await this.profileWithCounts(toProfile(me, this.resolve));
    return this.viewer;
  }

  async getProfile(handle: string): Promise<Profile> {
    return toProfile(await this.api.get<PublicProfileDTO>(`profiles/${encodeURIComponent(handle)}/`), this.resolve);
  }

  async getProfilePage(handle: string): Promise<ProfilePage> {
    return toProfilePage(await this.api.get<StudioSiteDTO>(`profiles/${encodeURIComponent(handle)}/page/`), this.resolve);
  }

  async setFollowing(profile: Profile, follow: boolean): Promise<Profile> {
    if (follow) {
      await this.api.post<FollowDTO>('follows/', { following: Number(profile.id) });
    } else {
      const existing = (await this.allPages<FollowDTO>('follows/')).find((f) => String(f.following) === profile.id);
      if (existing) await this.api.delete(`follows/${pathId(existing.id)}/`);
    }
    return this.getProfile(profile.handle);
  }

  async getAuthorPosts(profile: Profile, cursor: string | null): Promise<NodePage> {
    return this.nodePage<PostDTO>('posts/', { author: profile.id }, cursor, (d) => postToNode(d, this.resolve));
  }

  async searchPeople(query: string): Promise<Profile[]> {
    const page = await this.api.get<Results<PublicProfileDTO>>('profiles/', { search: query });
    return items(page).map((p) => toProfile(p, this.resolve));
  }

  async search(query: string): Promise<SearchResults> {
    const r = this.resolve;
    const [people, worlds, articles, posts, questions] = await Promise.allSettled([
      this.searchPeople(query),
      this.api.get<Results<WorldDTO>>('worlds/', { search: query }).then((p) => items(p).map((w) => toWorld(w, r))),
      this.api
        .get<Results<BlogArticleDTO>>('blogs/', { search: query, status: 'published' })
        .then((p) => items(p).map((a) => articleToNode(a, r))),
      this.api.get<Results<PostDTO>>('posts/', { search: query }).then((p) => items(p).map((d) => postToNode(d, r))),
      this.api
        .get<Results<QuestionDTO>>('questions/', { search: query })
        .then((p) => items(p).map((q) => questionToNodes(q, r).question)),
    ]);
    const ok = <T>(s: PromiseSettledResult<T[]>): T[] => (s.status === 'fulfilled' ? s.value : []);
    return { people: ok(people), worlds: ok(worlds), articles: ok(articles), posts: ok(posts), questions: ok(questions) };
  }

  // ---- Posts -----------------------------------------------------------------

  async createPost(input: NewPost): Promise<PostNode> {
    const dto = await this.api.post<PostDTO>('posts/', {
      body: input.body,
      visibility: input.visibility,
      reply_to: input.replyTo ? Number(parseNodeId(input.replyTo).remoteId) : null,
      ...(input.quoteOf ? { repost_of: Number(parseNodeId(input.quoteOf).remoteId) } : {}),
    });
    return postToNode(dto, this.resolve);
  }

  async getPostReplies(postId: NodeId): Promise<ContentNode[]> {
    const page = await this.api.get<Results<PostDTO>>('posts/', { reply_to: parseNodeId(postId).remoteId });
    return items(page)
      .map((d) => postToNode(d, this.resolve))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  async deleteNode(node: ContentNode): Promise<void> {
    const id = node.remoteId;
    switch (node.kind) {
      case 'post':
        return this.api.delete(`posts/${pathId(id)}/`);
      case 'reel':
        return this.api.delete(`moments/${pathId(id)}/`);
      case 'article':
        return this.api.delete(`blogs/${encodeURIComponent(node.article.slug)}/`);
      case 'discussion':
        return this.api.delete(`discussions/${pathId(id)}/`);
      case 'question':
        return this.api.delete(`questions/${pathId(id)}/`);
      case 'answer':
        return this.api.delete(`answers/${pathId(id)}/`);
      case 'reply':
        throw new Error('Discussion replies cannot be deleted from the app yet.');
    }
  }

  // ---- Moments ---------------------------------------------------------------

  getMoments(cursor: string | null): Promise<NodePage> {
    return this.nodePage<MomentDTO>('moments/', { kind: 'post' }, cursor, (d) => momentToNode(d, this.resolve));
  }

  async createMoment(input: NewMoment): Promise<ReelNode> {
    const dto = await this.api.upload<MomentDTO>(
      'moments/',
      {
        caption: input.caption,
        alt_text: input.altText,
        kind: input.kind,
        media_type: input.media.type,
        visibility: 'public',
      },
      { media: { uri: input.media.uri, name: input.media.fileName, type: input.media.mimeType } },
    );
    return momentToNode(dto, this.resolve);
  }

  async getComments(reelId: NodeId): Promise<Comment[]> {
    const page = await this.api.get<Results<MomentCommentDTO>>(`moments/${pathId(parseNodeId(reelId).remoteId)}/comments/`);
    return items(page).map((c) => toComment(c, this.resolve));
  }

  async addComment(reelId: NodeId, body: string): Promise<Comment> {
    const dto = await this.api.post<MomentCommentDTO>(`moments/${pathId(parseNodeId(reelId).remoteId)}/comments/`, { body });
    return toComment(dto, this.resolve);
  }

  // ---- Blogs -----------------------------------------------------------------

  listArticles({ cursor, query }: ListParams): Promise<NodePage> {
    return this.nodePage<BlogArticleDTO>('blogs/', { status: 'published', search: query }, cursor, (d) =>
      articleToNode(d, this.resolve),
    );
  }

  async listMyArticles(): Promise<ArticleNode[]> {
    const viewer = await this.requireViewer();
    const all = await this.allPages<BlogArticleDTO>('blogs/', { author: viewer.id });
    return all.map((d) => articleToNode(d, this.resolve));
  }

  async getArticle(slug: string, authorId?: string | null): Promise<ArticleNode> {
    const query = authorId && /^\d+$/.test(authorId) ? { author: authorId } : undefined;
    return articleToNode(await this.api.get<BlogArticleDTO>(`blogs/${encodeURIComponent(slug)}/`, query), this.resolve);
  }

  async saveArticle(draft: ArticleDraft): Promise<ArticleNode> {
    const body = {
      title: draft.title,
      body: draft.body,
      excerpt: draft.excerpt,
      tags: draft.tags,
      status: draft.status,
    };
    const dto = draft.slug
      ? await this.api.patch<BlogArticleDTO>(`blogs/${encodeURIComponent(draft.slug)}/`, body)
      : await this.api.post<BlogArticleDTO>('blogs/', body);
    return articleToNode(dto, this.resolve);
  }

  // ---- Worlds and discussions ------------------------------------------------

  async listWorlds({ cursor, query }: ListParams): Promise<Page<World>> {
    const page = cursor
      ? await this.api.get<Results<WorldDTO>>(cursor)
      : await this.api.get<Results<WorldDTO>>('worlds/', { search: query });
    return { items: items(page).map((w) => toWorld(w, this.resolve)), nextCursor: nextOf(page) };
  }

  async getWorld(slug: string): Promise<World> {
    return toWorld(await this.api.get<WorldDTO>(`worlds/${encodeURIComponent(slug)}/`), this.resolve);
  }

  async setMembership(world: World, join: boolean): Promise<World> {
    const slug = encodeURIComponent(world.slug);
    if (join) await this.api.post(`worlds/${slug}/join/`);
    else await this.api.delete(`worlds/${slug}/leave/`);
    return this.getWorld(world.slug);
  }

  async createWorld(input: NewWorld): Promise<World> {
    return toWorld(await this.api.post<WorldDTO>('worlds/', input), this.resolve);
  }

  listDiscussions({ cursor, query, worldId }: ListParams & { worldId?: string }): Promise<NodePage> {
    return this.nodePage<DiscussionDTO>('discussions/', { world: worldId, search: query }, cursor, (d) =>
      discussionToNodes(d, this.resolve).discussion,
    );
  }

  async createDiscussion(input: { worldId: string; title: string; body: string }): Promise<DiscussionNode> {
    const dto = await this.api.post<DiscussionDTO>('discussions/', {
      world: Number(input.worldId),
      title: input.title,
      body: input.body,
    });
    return discussionToNodes(dto, this.resolve).discussion;
  }

  async replyToDiscussion(discussionId: NodeId, body: string, parentId: NodeId | null): Promise<ReplyNode> {
    const created = await this.api.post<{ id: number }>(`discussions/${pathId(parseNodeId(discussionId).remoteId)}/reply/`, {
      body,
      parent: parentId ? Number(parseNodeId(parentId).remoteId) : null,
    });
    // The reply endpoint returns a flat reply; reload the thread for its place in the tree.
    const thread = await this.getThread(discussionId);
    const reply = thread.children.find((n) => n.remoteId === String(created.id));
    if (!reply || reply.kind !== 'reply') throw new Error('The reply was saved but could not be loaded.');
    return reply;
  }

  // ---- Answers ---------------------------------------------------------------

  listQuestions({ cursor, query }: ListParams): Promise<NodePage> {
    return this.nodePage<QuestionDTO>('questions/', { search: query }, cursor, (d) =>
      questionToNodes(d, this.resolve).question,
    );
  }

  async createQuestion(input: { title: string; body: string; topics: string[] }): Promise<QuestionNode> {
    return questionToNodes(await this.api.post<QuestionDTO>('questions/', input), this.resolve).question;
  }

  async answerQuestion(questionId: NodeId, body: string): Promise<AnswerNode> {
    const dto = await this.api.post<AnswerDTO>(`questions/${pathId(parseNodeId(questionId).remoteId)}/answer/`, { body });
    return answerToNode(dto, this.resolve);
  }

  async acceptAnswer(answer: AnswerNode): Promise<void> {
    if (!answer.parentId) throw new Error('This answer has no question.');
    await this.api.post(`questions/${pathId(parseNodeId(answer.parentId).remoteId)}/accept-answer/`, {
      answer: Number(answer.remoteId),
    });
  }

  // ---- Messages --------------------------------------------------------------

  async listConversations(): Promise<Conversation[]> {
    const all = await this.allPages<ConversationDTO>('conversations/');
    return all.map((c) => toConversation(c, this.resolve));
  }

  async getMessages(conversationId: string, cursor: string | null): Promise<Page<ChatMessage>> {
    const page = cursor
      ? await this.api.get<Results<MessageDTO>>(cursor)
      : await this.api.get<Results<MessageDTO>>('messages/', { conversation: conversationId, ordering: '-created_at' });
    return { items: items(page).map((m) => toMessage(m, this.resolve)).reverse(), nextCursor: nextOf(page) };
  }

  async sendMessage(conversationId: string, body: string, replyToId: string | null): Promise<ChatMessage> {
    const dto = await this.api.post<MessageDTO>('messages/', {
      conversation: Number(pathId(conversationId)),
      body,
      reply_to: replyToId ? Number(replyToId) : null,
    });
    return toMessage(dto, this.resolve);
  }

  async startConversation(participantIds: string[]): Promise<Conversation> {
    const dto = await this.api.post<ConversationDTO>('conversations/', { participant_ids: participantIds.map(Number) });
    return toConversation(dto, this.resolve);
  }

  async markRead(conversationId: string): Promise<void> {
    await this.api.post(`conversations/${pathId(conversationId)}/mark-read/`);
  }

  // ---- Notifications --------------------------------------------------------------

  async listNotifications(cursor: string | null): Promise<Page<AppNotification>> {
    const page = cursor ? await this.api.get<Results<NotificationDTO>>(cursor) : await this.api.get<Results<NotificationDTO>>('notifications/');
    return { items: items(page).map((n) => toNotification(n, this.resolve)), nextCursor: nextOf(page) };
  }

  async unreadNotificationCount(): Promise<number> {
    return (await this.api.get<{ count: number }>('notifications/unread-count/')).count;
  }

  async markNotificationRead(id: string): Promise<void> {
    await this.api.post(`notifications/${pathId(id)}/read/`);
  }

  async markAllNotificationsRead(): Promise<void> {
    await this.api.post('notifications/read_all/');
  }

  registerPushDevice({ token, platform, installId }: PushRegistration): Promise<{ installId: string | null }> {
    const session = this.session;
    const access = this.tokens.get();
    const run = (async () => {
      const dto = await this.api.post<PushDeviceDTO>('push-devices/', installId ? { token, platform, install_id: installId } : { token, platform });
      if (session === this.session) {
        this.pushToken = token;
      } else if (access && this.tokens.get() === null) {
        // Signed out while this was in flight, and nobody has signed in since (a new sign-in re-registers the
        // token for itself). Logout only revokes the refresh token, so the access token this registration was
        // made with still works for a few minutes: use exactly that one, without refreshing, to switch it off.
        await this.api
          .request(`push-devices/${encodeURIComponent(token)}/`, { method: 'DELETE', headers: { Authorization: `Bearer ${access}` }, skipAuthRefresh: true })
          .catch(() => undefined);
      }
      return { installId: dto.install_id ?? null };
    })();
    this.pushRegistration = run.catch(() => undefined);
    return run;
  }

  /** Conversation socket with a fresh 60 s ticket per attempt and capped exponential reconnects. */
  connect(conversationId: string, onEvent: (event: ChatEvent) => void): ChatConnection {
    let socket: WebSocket | null = null;
    let closed = false;
    let attempt = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const open = async () => {
      try {
        const ticket = await this.api.post<WebSocketTicketDTO>(`conversations/${pathId(conversationId)}/websocket-ticket/`);
        if (closed) return;
        const wsBase = this.api.baseUrl.replace(/^http/, 'ws');
        socket = new WebSocket(`${wsBase}${ticket.path}?ticket=${encodeURIComponent(ticket.ticket)}`);
        socket.onopen = () => {
          attempt = 0;
        };
        socket.onmessage = (e) => {
          try {
            const data = JSON.parse(String(e.data)) as
              | { type: 'message'; message: MessageDTO }
              | { type: 'typing'; user_id: number; typing: boolean };
            if (data.type === 'message') onEvent({ type: 'message', message: toMessage(data.message, this.resolve) });
            else if (data.type === 'typing') onEvent({ type: 'typing', userId: String(data.user_id), typing: data.typing });
          } catch {
            // Ignore frames we don't understand (presence, future event types).
          }
        };
        socket.onclose = schedule;
      } catch {
        schedule();
      }
    };
    const schedule = () => {
      if (closed) return;
      attempt += 1;
      timer = setTimeout(open, Math.min(30_000, 1_000 * 2 ** Math.min(attempt, 5)));
    };
    void open();

    return {
      sendTyping: (typing) => {
        if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'typing', typing }));
      },
      close: () => {
        closed = true;
        if (timer) clearTimeout(timer);
        socket?.close();
      },
    };
  }

  // ---- Helpers ---------------------------------------------------------------

  // ---- Safety ------------------------------------------------------------------

  async listRelations(): Promise<Relation[]> {
    return (await this.allPages<UserRelationDTO>('relations/')).map((d) => relationFromDTO(d, this.resolve));
  }

  async setRelation(target: Pick<Author, 'id' | 'handle'>, kind: RelationKind, on: boolean): Promise<void> {
    const existing = (await this.allPages<UserRelationDTO>('relations/', { kind })).find((r) => String(r.target) === target.id);
    if (on && !existing) await this.api.post('relations/', { target: Number(target.id), kind });
    if (!on && existing) await this.api.delete(`relations/${pathId(String(existing.id))}/`);
  }

  async report(input: ReportInput): Promise<void> {
    await this.api.post('reports/', { target_type: input.targetType, target_id: input.targetId, reason: input.reason, details: input.details });
  }

  // ---- Article comments ----------------------------------------------------------

  /** Slugs are unique per author, so every comment call pins the article's author. */
  private commentsPath(article: ArticleNode, suffix = '') {
    return `blogs/${encodeURIComponent(article.article.slug)}/comments/${suffix}`;
  }

  private commentsQuery(article: ArticleNode) {
    return { author: article.author.id };
  }

  async getArticleComments(article: ArticleNode): Promise<{ enabled: boolean; comments: ArticleComment[] }> {
    const res = await this.api.get<{ comments_enabled: boolean; results: ArticleCommentDTO[] }>(this.commentsPath(article), this.commentsQuery(article));
    return { enabled: res.comments_enabled, comments: res.results.map((d) => articleCommentFromDTO(d, this.resolve)) };
  }

  async addArticleComment(article: ArticleNode, body: string, parentId: string | null): Promise<ArticleComment> {
    const dto = await this.api.request<ArticleCommentDTO>(this.commentsPath(article), {
      method: 'POST',
      query: this.commentsQuery(article),
      body: { body, parent: parentId ? Number(parentId) : null },
    });
    return articleCommentFromDTO(dto, this.resolve);
  }

  async deleteArticleComment(article: ArticleNode, commentId: string): Promise<void> {
    await this.api.request(this.commentsPath(article, `${pathId(commentId)}/`), { method: 'DELETE', query: this.commentsQuery(article) });
  }

  // ---- World management ----------------------------------------------------------

  async getWorldMembers(world: World): Promise<{ viewerRole: WorldRole | null; members: WorldMember[] }> {
    type MembersPage = Results<WorldMemberDTO> & { viewer_role?: WorldRole | null };
    let page = await this.api.get<MembersPage>(`worlds/${encodeURIComponent(world.slug)}/members/`);
    const viewerRole = page.viewer_role ?? null;
    const out = [...items(page)];
    for (let i = 1; i < 10 && nextOf(page); i += 1) {
      page = await this.api.get<MembersPage>(nextOf(page) as string);
      out.push(...items(page));
    }
    return { viewerRole, members: out.map((d) => worldMemberFromDTO(d, this.resolve)) };
  }

  async setWorldMemberRole(world: World, userId: string, role: 'moderator' | 'member'): Promise<WorldMember> {
    return worldMemberFromDTO(await this.api.patch<WorldMemberDTO>(`worlds/${encodeURIComponent(world.slug)}/members/${pathId(userId)}/`, { role }), this.resolve);
  }

  async removeWorldMember(world: World, userId: string): Promise<void> {
    await this.api.delete(`worlds/${encodeURIComponent(world.slug)}/members/${pathId(userId)}/`);
  }

  async listWorldEvents(world: World): Promise<WorldEvent[]> {
    const res = await this.api.get<{ results: WorldEventDTO[] }>(`worlds/${encodeURIComponent(world.slug)}/events/`);
    return res.results.map(worldEventFromDTO);
  }

  async respondToEvent(world: World, eventId: string, response: RsvpResponse | null): Promise<WorldEvent> {
    const path = `worlds/${encodeURIComponent(world.slug)}/events/${pathId(eventId)}/rsvp/`;
    return worldEventFromDTO(response ? await this.api.post<WorldEventDTO>(path, { response }) : await this.api.delete<WorldEventDTO>(path));
  }

  async listAnnouncements(world: World): Promise<Announcement[]> {
    const res = await this.api.get<{ results: AnnouncementDTO[] }>(`worlds/${encodeURIComponent(world.slug)}/announcements/`);
    return res.results.map((d) => announcementFromDTO(d, this.resolve));
  }

  async createAnnouncement(world: World, input: { title: string; body: string; notifyMembers: boolean }): Promise<Announcement> {
    const dto = await this.api.post<AnnouncementDTO>(`worlds/${encodeURIComponent(world.slug)}/announcements/`, { title: input.title, body: input.body, notify_members: input.notifyMembers });
    return announcementFromDTO(dto, this.resolve);
  }

  private async nodePage<T>(
    path: string,
    query: Record<string, string | undefined>,
    cursor: string | null,
    map: (dto: T) => ContentNode,
  ): Promise<NodePage> {
    const page = cursor ? await this.api.get<Results<T>>(cursor) : await this.api.get<Results<T>>(path, query);
    return { nodes: items(page).map(map), nextCursor: nextOf(page) };
  }

  /** Follow DRF `next` links (capped) for small lists the UI shows in full. */
  private async allPages<T>(path: string, query?: Record<string, string>, maxPages = 10): Promise<T[]> {
    const out: T[] = [];
    let page = await this.api.get<Results<T>>(path, query);
    out.push(...items(page));
    for (let i = 1; i < maxPages && nextOf(page); i += 1) {
      page = await this.api.get<Results<T>>(nextOf(page) as string);
      out.push(...items(page));
    }
    return out;
  }
}
