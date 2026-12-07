/**
 * Wire types mirroring the Django REST serializers in the `elsewhere` backend
 * (backend/apps/*\/serializers.py). Keep these in sync with the server; the
 * adapters in ./adapters.ts are the only place that maps them to ContentNode.
 */

export type Id = number;
export type IsoDate = string;
export type VisibilityDTO = 'public' | 'followers' | 'private';

/** accounts.UserSerializer (also used as nested `author`). */
export interface UserDTO {
  id: Id;
  handle: string;
  display_name: string;
  bio?: string;
  avatar: string | null;
  cover?: string | null;
  website?: string;
  created_at?: IsoDate;
}

/** publishing.MomentAuthorSerializer */
export type MomentAuthorDTO = Pick<UserDTO, 'id' | 'handle' | 'display_name' | 'avatar'>;

/** DRF PageNumberPagination envelope (PAGE_SIZE = 25). */
export interface PaginatedDTO<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

/** publishing.PostSerializer */
export interface PostDTO {
  id: Id;
  author: UserDTO;
  body: string;
  visibility: VisibilityDTO;
  world: Id | null;
  reply_to: Id | null;
  like_count: number;
  reply_count: number;
  liked: boolean;
  bookmarked: boolean;
  /** Reposts and quotes: optional so older servers (and fixtures) without them still parse. */
  repost_of?: Id | null;
  reposted_post?: PostDTO | { id: Id; unavailable: true } | null;
  repost_count?: number;
  reposted?: boolean;
  created_at: IsoDate;
  updated_at: IsoDate;
  /**
   * PROPOSED — not served by the backend yet (Post has no media model).
   * Mocks use it to exercise image carousels and inline video in the feed.
   */
  media?: PostMediaDTO[];
}

export interface PostMediaDTO {
  url: string;
  type: 'image' | 'video';
  width?: number;
  height?: number;
  alt_text?: string;
  poster?: string;
  duration_ms?: number;
}

/** publishing.MomentSerializer */
export interface MomentDTO {
  id: Id;
  author: MomentAuthorDTO;
  kind: 'post' | 'story';
  story: Record<string, unknown>;
  caption: string;
  media: string | null;
  media_type: 'image' | 'video';
  alt_text: string;
  visibility: VisibilityDTO;
  like_count: number;
  comment_count: number;
  view_count: number;
  liked: boolean;
  viewed: boolean;
  created_at: IsoDate;
  expires_at: IsoDate | null;
}

/** publishing.BlogArticleSerializer. `body` is Markdown. */
export interface BlogArticleDTO {
  id: Id;
  author: UserDTO;
  blog: Id | null;
  title: string;
  slug: string;
  excerpt: string;
  body: string;
  cover: string | null;
  tags: string[];
  status: 'draft' | 'scheduled' | 'published';
  scheduled_at: IsoDate | null;
  published_at: IsoDate | null;
  created_at: IsoDate;
  updated_at: IsoDate;
}

/** communities.AnswerSerializer */
export interface AnswerDTO {
  id: Id;
  question: Id;
  question_title: string;
  author: UserDTO;
  body: string;
  is_accepted: boolean;
  vote_score: number;
  viewer_vote: -1 | 0 | 1;
  created_at: IsoDate;
}

/** communities.QuestionSerializer */
export interface QuestionDTO {
  id: Id;
  author: UserDTO;
  world: Id | null;
  title: string;
  body: string;
  topics: string[];
  answers: AnswerDTO[];
  created_at: IsoDate;
}

/** communities.DiscussionReplySerializer (recursive `children`). */
export interface DiscussionReplyDTO {
  id: Id;
  discussion: Id;
  author: UserDTO;
  parent: Id | null;
  body: string;
  children: DiscussionReplyDTO[];
  created_at: IsoDate;
}

/** communities.DiscussionSerializer */
export interface DiscussionDTO {
  id: Id;
  world: Id;
  channel: Id | null;
  author: UserDTO;
  title: string;
  body: string;
  is_pinned: boolean;
  vote_score: number;
  viewer_vote: -1 | 0 | 1;
  reply_count: number;
  replies: DiscussionReplyDTO[];
  created_at: IsoDate;
  updated_at: IsoDate;
}

/** messaging.MessageSerializer */
export interface MessageDTO {
  id: Id;
  conversation: Id;
  sender: MomentAuthorDTO;
  body: string;
  attachment: string | null;
  reply_to: Id | null;
  created_at: IsoDate;
  edited_at: IsoDate | null;
}

/** messaging.ConversationSerializer */
export interface ConversationDTO {
  id: Id;
  title: string;
  is_group: boolean;
  participant_ids: Id[];
  participants: MomentAuthorDTO[];
  last_message: MessageDTO | null;
  unread_count: number;
  created_at: IsoDate;
  updated_at: IsoDate;
}

/** Response bodies of interaction endpoints. */
export interface RepostResponseDTO {
  id: Id;
  reposted: boolean;
  repost_count: number;
}

export interface PostLikeResponseDTO {
  liked: boolean;
  like_count: number;
}

/** POST /discussions/:id/vote/ and /questions/:id/vote-answer/. Same value twice clears the vote. */
export interface VoteResponseDTO {
  viewer_vote: -1 | 0 | 1;
  vote_score: number;
}

export interface WebSocketTicketDTO {
  ticket: string;
  expires_in: number;
  path: string;
}

/** accounts.PublicProfileSerializer */
export interface PublicProfileDTO {
  id: Id;
  handle: string;
  display_name: string;
  bio: string;
  avatar: string | null;
  cover: string | null;
  website: string;
  follower_count: number;
  following_count: number;
  is_following: boolean;
  created_at: IsoDate;
}

/** core.PublicStudioSiteSerializer (GET profiles/<handle>/page/). Only the fields the app uses. */
export interface StudioSiteDTO {
  title?: string;
  subtitle?: string;
  about?: string;
  custom_css?: string;
  custom_html?: string;
  mode?: 'standard' | 'canvas' | 'code';
  canvas?: Record<string, unknown> | null;
  links?: { label: string; url: string }[];
  owner: { handle: string; display_name: string; bio: string; avatar: string | null; cover: string | null; website: string };
  articles?: { title: string; excerpt: string; path?: string | null; cover?: string | null; published_at: string | null }[];
  posts?: { id: number; body: string; created_at: string }[];
  moments?: { id: number; media: string; media_type: 'image' | 'video'; caption: string; alt_text: string }[];
}

/** accounts.CurrentUserSerializer (GET/PATCH auth/me/) */
export interface CurrentUserDTO extends UserDTO {
  email_verified?: boolean;
  onboarding_completed?: boolean;
  is_staff?: boolean;
}

/** federation.FollowSerializer */
export interface FollowDTO {
  id: Id;
  follower: Id;
  following: Id;
  accepted: boolean;
  created_at: IsoDate;
}

/** communities.WorldSerializer (lookup by slug) */
export interface WorldDTO {
  id: Id;
  name: string;
  slug: string;
  description: string;
  category: string;
  rules: string;
  accent: string;
  cover: string | null;
  owner: UserDTO;
  visibility: 'public' | 'private';
  member_count: number;
  is_member: boolean;
  created_at: IsoDate;
}

/** publishing.MomentCommentSerializer */
export interface MomentCommentDTO {
  id: Id;
  author: MomentAuthorDTO;
  body: string;
  created_at: IsoDate;
}

/** POST auth/token/ and auth/token/refresh/ */
export interface AccessTokenDTO {
  access: string;
}

/** core.NotificationSerializer */
export interface NotificationDTO {
  id: Id;
  kind: string;
  message: string;
  actor: { id: Id; handle: string; display_name: string; avatar: string | null } | null;
  target_type: string;
  target_id: string;
  read_at: IsoDate | null;
  created_at: IsoDate;
}

/** core.PushDeviceSerializer. `install_id` is only present on the response that first registers a token. */
export interface PushDeviceDTO {
  token: string;
  platform: 'ios' | 'android';
  created_at: IsoDate;
  last_seen_at: IsoDate;
  install_id?: string;
}

/** moderation.UserRelationSerializer */
export interface UserRelationDTO {
  id: Id;
  target: Id;
  target_handle: string;
  target_display_name?: string;
  target_avatar?: string | null;
  kind: 'block' | 'mute';
  created_at: IsoDate;
}

/** publishing.ArticleCommentSerializer */
export interface ArticleCommentDTO {
  id: Id;
  author: MomentAuthorDTO;
  parent: Id | null;
  body: string;
  can_delete: boolean;
  created_at: IsoDate;
}

/** communities.WorldMemberSerializer */
export interface WorldMemberDTO {
  id: Id;
  user: UserDTO;
  role: 'owner' | 'moderator' | 'member';
  joined_at: IsoDate;
}

/** communities.WorldEventSerializer */
export interface WorldEventDTO {
  id: Id;
  title: string;
  description: string;
  location: string;
  starts_at: IsoDate;
  ends_at: IsoDate | null;
  going_count: number;
  interested_count: number;
  viewer_response: 'going' | 'interested' | null;
}

/** communities.AnnouncementSerializer */
export interface AnnouncementDTO {
  id: Id;
  title: string;
  body: string;
  is_pinned: boolean;
  author: UserDTO | null;
  created_at: IsoDate;
}
