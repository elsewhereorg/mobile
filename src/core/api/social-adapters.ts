import type { AppNotification, ChatMessage, Comment, Conversation, Profile, World } from '../content/social';
import { toAuthor, type UrlResolver } from './adapters';
import type {
  ConversationDTO,
  CurrentUserDTO,
  MessageDTO,
  MomentCommentDTO,
  NotificationDTO,
  PublicProfileDTO,
  WorldDTO,
} from './dto';

const identity: UrlResolver = (u) => u;
const media = (url: string | null | undefined, resolve: UrlResolver) => (url ? resolve(url) : null);

export function toProfile(dto: PublicProfileDTO | CurrentUserDTO, resolve: UrlResolver = identity): Profile {
  const counts = 'follower_count' in dto ? dto : null;
  return {
    id: String(dto.id),
    handle: dto.handle,
    displayName: dto.display_name || dto.handle,
    avatarUrl: media(dto.avatar, resolve),
    coverUrl: media(dto.cover, resolve),
    bio: dto.bio ?? '',
    website: dto.website ?? '',
    followerCount: counts?.follower_count ?? 0,
    followingCount: counts?.following_count ?? 0,
    isFollowing: counts?.is_following ?? false,
    createdAt: dto.created_at ?? null,
  };
}

export function toWorld(dto: WorldDTO, resolve: UrlResolver = identity): World {
  return {
    id: String(dto.id),
    slug: dto.slug,
    name: dto.name,
    description: dto.description,
    category: dto.category,
    rules: dto.rules,
    accent: dto.accent,
    coverUrl: media(dto.cover, resolve),
    owner: toAuthor(dto.owner, resolve),
    visibility: dto.visibility,
    memberCount: dto.member_count,
    isMember: dto.is_member,
    createdAt: dto.created_at,
  };
}

export function toMessage(dto: MessageDTO, resolve: UrlResolver = identity): ChatMessage {
  return {
    id: String(dto.id),
    conversationId: String(dto.conversation),
    sender: toAuthor(dto.sender, resolve),
    body: dto.body,
    attachmentUrl: media(dto.attachment, resolve),
    replyToId: dto.reply_to === null ? null : String(dto.reply_to),
    createdAt: dto.created_at,
    editedAt: dto.edited_at,
  };
}

export function toConversation(dto: ConversationDTO, resolve: UrlResolver = identity): Conversation {
  return {
    id: String(dto.id),
    title: dto.title,
    isGroup: dto.is_group,
    participants: dto.participants.map((p) => toAuthor(p, resolve)),
    lastMessage: dto.last_message ? toMessage(dto.last_message, resolve) : null,
    unreadCount: dto.unread_count,
    updatedAt: dto.updated_at,
  };
}

export function toComment(dto: MomentCommentDTO, resolve: UrlResolver = identity): Comment {
  return { id: String(dto.id), author: toAuthor(dto.author, resolve), body: dto.body, createdAt: dto.created_at };
}

/** Title for a conversation as the viewer sees it: its own title, else the other people's names. */
export function conversationTitle(conversation: Conversation, viewerId: string | null): string {
  if (conversation.title) return conversation.title;
  const others = conversation.participants.filter((p) => p.id !== viewerId);
  const people = others.length > 0 ? others : conversation.participants;
  return people.map((p) => p.displayName).join(', ') || 'Conversation';
}

export function toNotification(dto: NotificationDTO, resolve: UrlResolver = identity): AppNotification {
  return {
    id: String(dto.id),
    kind: dto.kind,
    message: dto.message,
    actor: dto.actor
      ? { id: String(dto.actor.id), handle: dto.actor.handle, displayName: dto.actor.display_name || dto.actor.handle, avatarUrl: media(dto.actor.avatar, resolve) }
      : null,
    targetType: dto.target_type,
    targetId: dto.target_id,
    readAt: dto.read_at,
    createdAt: dto.created_at,
  };
}
