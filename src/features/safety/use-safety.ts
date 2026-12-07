import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Alert } from 'react-native';

import { useRepository } from '@/core/api/repository-context';
import type { RelationKind, ReportTarget } from '@/core/content/social';
import type { Author } from '@/core/content/types';
import { appKeys, useViewerId } from '@/core/query/app-queries';
import { contentKeys } from '@/core/query/keys';
import type { MenuItem } from '@/ui/menu-sheet';
import { to } from '../navigation/paths';

/** The viewer's blocks and mutes. */
export function useRelations(enabled = true) {
  const repository = useRepository();
  const viewerId = useViewerId();
  return useQuery({ queryKey: appKeys.relations, queryFn: () => repository.listRelations(), enabled: enabled && Boolean(viewerId), staleTime: 60_000 });
}

export function useSetRelation() {
  const repository = useRepository();
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ target, kind, on }: { target: Pick<Author, 'id' | 'handle'>; kind: RelationKind; on: boolean }) => repository.setRelation(target, kind, on),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: appKeys.relations });
      // Blocked and muted people drop out of feeds, threads and profiles.
      void client.invalidateQueries({ queryKey: contentKeys.all });
      void client.invalidateQueries({ queryKey: ['app', 'profile'] });
    },
    onError: (error) => Alert.alert('That did not work', error instanceof Error ? error.message : undefined),
  });
}

export function reportHref(type: ReportTarget, id: string, name: string) {
  return to(`/report?type=${type}&id=${encodeURIComponent(id)}&name=${encodeURIComponent(name)}`);
}

/**
 * Mute, block and report for someone else's account, and report for one item of theirs.
 * Empty for the viewer's own content.
 */
export function useSafetyMenu(author: Author, item?: { type: ReportTarget; id: string; label: string }): MenuItem[] {
  const viewerId = useViewerId();
  const mine = viewerId === author.id;
  const relations = useRelations(!mine);
  const setRelation = useSetRelation();
  if (mine || !viewerId) return [];
  const has = (kind: RelationKind) => (relations.data ?? []).some((r) => r.kind === kind && r.target.id === author.id);
  const muted = has('mute');
  const blocked = has('block');
  const items: MenuItem[] = [];
  if (item) items.push({ label: `Report ${item.label}`, icon: 'flag', onPress: () => router.push(reportHref(item.type, item.id, item.label)) });
  items.push({
    label: muted ? `Unmute @${author.handle}` : `Mute @${author.handle}`,
    icon: muted ? 'volume' : 'volume-x',
    onPress: () => setRelation.mutate({ target: author, kind: 'mute', on: !muted }),
  });
  items.push({
    label: blocked ? `Unblock @${author.handle}` : `Block @${author.handle}`,
    icon: 'slash',
    destructive: !blocked,
    onPress: () => {
      if (blocked) return setRelation.mutate({ target: author, kind: 'block', on: false });
      Alert.alert(`Block @${author.handle}?`, 'They will not see your posts, and you will not see theirs. Follows between you are removed.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Block', style: 'destructive', onPress: () => setRelation.mutate({ target: author, kind: 'block', on: true }) },
      ]);
    },
  });
  if (!item) items.push({ label: `Report @${author.handle}`, icon: 'flag', onPress: () => router.push(reportHref('profile', author.id, `@${author.handle}`)) });
  return items;
}
