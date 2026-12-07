import type { Href } from 'expo-router';

import { nodeId } from '@/core/content/ids';
import type { AppNotification } from '@/core/content/social';
import { chatHref, profileHref, to, worldHref } from '../navigation/paths';

type Target = Pick<AppNotification, 'targetType' | 'targetId'> & { actorHandle?: string | null; kind?: string };

const SLUG = /^[A-Za-z0-9_-]{1,80}$/;

/**
 * Where tapping a notification (in the inbox or as a push) leads, or null when it has no screen
 * in the app (reports, account security). Ids come from the server, so only plain numbers pass.
 */
export function notificationHref({ targetType, targetId, actorHandle, kind }: Target): Href | null {
  if (targetType === 'profile') return actorHandle ? profileHref(actorHandle) : null;
  if (targetType === 'world') {
    if (!SLUG.test(targetId)) return null;
    const tab = kind === 'announcement' ? 'announcements' : kind === 'world_role' ? 'members' : null;
    return tab ? to(`/world/${encodeURIComponent(targetId)}?tab=${tab}`) : worldHref(targetId);
  }
  if (targetType === 'article') {
    // "<author id>/<slug>": article slugs are only unique per author.
    const match = /^(\d+)\/([A-Za-z0-9_-]{1,80})$/.exec(targetId);
    const [, author, slug] = match ?? [];
    return author && slug ? to(`/article/${encodeURIComponent(slug)}?author=${author}`) : null;
  }
  if (!/^\d+$/.test(targetId)) return null;
  switch (targetType) {
    case 'post':
      return to(`/post/${encodeURIComponent(nodeId('post', targetId))}`);
    case 'moment':
      return to(`/comments/${encodeURIComponent(nodeId('reel', targetId))}`);
    case 'discussion':
      return to(`/discussion/${encodeURIComponent(nodeId('discussion', targetId))}`);
    case 'question':
      return to(`/question/${encodeURIComponent(nodeId('question', targetId))}`);
    case 'conversation':
      return chatHref(targetId);
    default:
      return null;
  }
}

/** The `data` the server attaches to each push (apps/core/tasks.py build_message). */
export interface PushData {
  id: string;
  kind?: string;
  targetType: string;
  targetId: string;
}

export function parsePushData(data: unknown): PushData | null {
  if (!data || typeof data !== 'object') return null;
  const d = data as Record<string, unknown>;
  if ((typeof d.id !== 'number' && typeof d.id !== 'string') || typeof d.target_type !== 'string' || typeof d.target_id !== 'string') return null;
  return { id: String(d.id), ...(typeof d.kind === 'string' ? { kind: d.kind } : {}), targetType: d.target_type, targetId: d.target_id };
}
