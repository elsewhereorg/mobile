/**
 * Client models for the non-content parts of Elsewhere: people, Worlds and
 * messaging. Content (posts, moments, articles, Q&A, discussions) stays in
 * the polymorphic ContentNode; these are plain records.
 */
import type { Author } from './types';

export interface Profile {
  id: string;
  handle: string;
  displayName: string;
  avatarUrl: string | null;
  coverUrl: string | null;
  bio: string;
  website: string;
  followerCount: number;
  followingCount: number;
  isFollowing: boolean;
  createdAt: string | null;
}

export interface World {
  id: string;
  slug: string;
  name: string;
  description: string;
  category: string;
  rules: string;
  /** Hex colour chosen by the World's owner, or empty. */
  accent: string;
  coverUrl: string | null;
  owner: Author;
  visibility: 'public' | 'private';
  memberCount: number;
  isMember: boolean;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  sender: Author;
  body: string;
  attachmentUrl: string | null;
  replyToId: string | null;
  createdAt: string;
  editedAt: string | null;
  /** Client-only delivery state for optimistic sends. */
  status?: 'sending' | 'failed';
}

export interface Conversation {
  id: string;
  title: string;
  isGroup: boolean;
  participants: Author[];
  lastMessage: ChatMessage | null;
  unreadCount: number;
  updatedAt: string;
}

export interface Comment {
  id: string;
  author: Author;
  body: string;
  createdAt: string;
}

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

/** A photo or video chosen with the system picker or camera. */
export interface PickedMedia {
  uri: string;
  fileName: string;
  mimeType: string;
  type: 'image' | 'video';
  width: number | null;
  height: number | null;
  durationMs: number | null;
}

/** Live events from a conversation socket. */
export type ChatEvent =
  | { type: 'message'; message: ChatMessage }
  | { type: 'typing'; userId: string; typing: boolean };

export interface ChatConnection {
  sendTyping(typing: boolean): void;
  close(): void;
}

/** What a notification points at, as the server names it (`target_type`). */
export type NotificationTarget = 'post' | 'moment' | 'discussion' | 'question' | 'conversation' | 'profile' | 'report' | 'password_reset' | (string & {});

export interface AppNotification {
  id: string;
  kind: string;
  message: string;
  actor: Author | null;
  targetType: NotificationTarget;
  targetId: string;
  readAt: string | null;
  createdAt: string;
}

/**
 * A profile's own page, as `GET profiles/<handle>/page/` returns it. Field names follow the server
 * (and the web app's canvas / template code) so the same design renders the same everywhere.
 * `mode` is `standard` for the default profile; `canvas` and `code` are designs the owner made.
 */
export interface ProfilePage {
  mode: 'standard' | 'canvas' | 'code';
  /** Free-form layout (web `ProfileCanvas`); only meaningful in canvas mode. */
  canvas: { height?: number; background?: string; background_image?: string; background_fit?: 'cover' | 'tile' | 'fixed'; layers?: ({ id: string; type: string } & Record<string, unknown>)[] };
  custom_html: string;
  custom_css: string;
  title: string;
  subtitle: string;
  about: string;
  links: { label: string; url: string }[];
  owner: { handle: string; display_name: string; bio: string; avatar: string | null; cover: string | null; website: string };
  articles: { title: string; excerpt: string; path: string | null; cover: string | null; published_at: string | null }[];
  posts: { id: number; body: string; created_at: string }[];
  moments: { id: number; media: string; media_type: 'image' | 'video'; caption: string; alt_text: string }[];
}

/** True when the owner published a design that replaces the default profile. An empty design falls back, as on the web. */
export function hasCustomDesign(page: ProfilePage | null | undefined): page is ProfilePage {
  if (!page) return false;
  if (page.mode === 'canvas') return (page.canvas?.layers?.length ?? 0) > 0;
  if (page.mode === 'code') return page.custom_html.trim().length > 0;
  return false;
}

// ---- Safety -------------------------------------------------------------------

export type RelationKind = 'block' | 'mute';

/** Someone the viewer blocked or muted. */
export interface Relation {
  id: string;
  kind: RelationKind;
  target: Author;
  createdAt: string;
}

export type ReportReason = 'spam' | 'harassment' | 'hate' | 'violence' | 'illegal' | 'other';
export type ReportTarget = 'post' | 'profile' | 'moment' | 'discussion' | 'question' | 'article' | 'message';

export interface ReportInput {
  targetType: ReportTarget;
  targetId: string;
  reason: ReportReason;
  details: string;
}

// ---- Article comments -----------------------------------------------------------

export interface ArticleComment {
  id: string;
  author: Author;
  parentId: string | null;
  body: string;
  canDelete: boolean;
  createdAt: string;
}

// ---- World management -----------------------------------------------------------

export type WorldRole = 'owner' | 'moderator' | 'member';

export interface WorldMember {
  id: string;
  user: Author;
  role: WorldRole;
  joinedAt: string;
}

export type RsvpResponse = 'going' | 'interested';

export interface WorldEvent {
  id: string;
  title: string;
  description: string;
  location: string;
  startsAt: string;
  endsAt: string | null;
  goingCount: number;
  interestedCount: number;
  viewerResponse: RsvpResponse | null;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  isPinned: boolean;
  author: Author | null;
  createdAt: string;
}
