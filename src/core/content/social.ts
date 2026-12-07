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
