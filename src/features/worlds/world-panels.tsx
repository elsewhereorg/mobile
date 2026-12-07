import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { useRepository } from '@/core/api/repository-context';
import type { Announcement, RsvpResponse, World, WorldEvent, WorldMember, WorldRole } from '@/core/content/social';
import { appKeys, useViewerId } from '@/core/query/app-queries';
import { Avatar } from '@/ui/avatar';
import { Icon } from '@/ui/icons';
import { Button, Chip, ErrorNote, Field } from '@/ui/kit';
import { MenuSheet, type MenuItem } from '@/ui/menu-sheet';
import { fonts, usePalette } from '@/ui/theme';
import { MentionText } from '../feed/components/feed-card';
import { formatTimestamp } from '../feed/format';
import { profileHref } from '../navigation/links';

/** The viewer's role in a World (null when not a member), from the members endpoint. */
export function useWorldMembers(world: World) {
  const repository = useRepository();
  return useQuery({ queryKey: appKeys.worldMembers(world.slug), queryFn: () => repository.getWorldMembers(world) });
}

const canManage = (role: WorldRole | null | undefined) => role === 'owner' || role === 'moderator';

function Empty({ icon, title, body }: { icon: 'bell' | 'calendar' | 'users'; title: string; body: string }) {
  const p = usePalette();
  return (
    <View style={styles.empty}>
      <Icon name={icon} size={22} color={p.textTertiary} />
      <Text style={[styles.emptyTitle, { color: p.text }]}>{title}</Text>
      <Text style={[styles.emptyBody, { color: p.textTertiary }]}>{body}</Text>
    </View>
  );
}

// ---- Announcements ---------------------------------------------------------------

export function AnnouncementsPanel({ world }: { world: World }) {
  const p = usePalette();
  const repository = useRepository();
  const client = useQueryClient();
  const key = appKeys.worldAnnouncements(world.slug);
  const list = useQuery({ queryKey: key, queryFn: () => repository.listAnnouncements(world) });
  const role = useWorldMembers(world).data?.viewerRole;
  const [composing, setComposing] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [notify, setNotify] = useState(true);
  const create = useMutation({
    mutationFn: () => repository.createAnnouncement(world, { title: title.trim(), body: body.trim(), notifyMembers: notify }),
    onSuccess: (a) => {
      client.setQueryData<Announcement[]>(key, (old) => [a, ...(old ?? [])]);
      setComposing(false);
      setTitle('');
      setBody('');
    },
  });

  return (
    <View style={styles.panel}>
      {canManage(role) ? (
        composing ? (
          <View style={[styles.form, { borderColor: p.border, backgroundColor: p.surface }]}>
            <Field label="Title" value={title} onChangeText={setTitle} maxLength={200} />
            <Field label="Announcement" value={body} onChangeText={setBody} multiline maxLength={5000} />
            <View style={styles.switchRow}>
              <Text style={[styles.switchLabel, { color: p.textSecondary }]}>Notify every member</Text>
              <Switch value={notify} onValueChange={setNotify} accessibilityLabel="Notify every member" />
            </View>
            <View style={styles.formActions}>
              <Button small label="Cancel" variant="ghost" onPress={() => setComposing(false)} />
              <Button small label="Post" variant="primary" disabled={!title.trim() || !body.trim()} loading={create.isPending} onPress={() => create.mutate()} />
            </View>
            <ErrorNote error={create.error} />
          </View>
        ) : (
          <Button small icon="plus" label="New announcement" onPress={() => setComposing(true)} style={{ alignSelf: 'flex-start' }} />
        )
      ) : null}
      {list.isPending ? null : list.error ? (
        <ErrorNote error={list.error} />
      ) : (list.data ?? []).length === 0 ? (
        <Empty icon="bell" title="No announcements" body="News from the World's owner and moderators appears here." />
      ) : (
        (list.data ?? []).map((a, i) => (
          <View key={a.id} style={[styles.item, i > 0 && { borderTopColor: p.border, borderTopWidth: StyleSheet.hairlineWidth }]}>
            <View style={styles.itemHead}>
              {a.isPinned ? <Icon name="pin" size={14} color={p.accentStrong} /> : null}
              <Text style={[styles.itemTitle, { color: p.text }]}>{a.title}</Text>
            </View>
            <Text style={[styles.itemBody, { color: p.text }]}>
              <MentionText text={a.body} />
            </Text>
            <Text style={[styles.itemMeta, { color: p.textTertiary }]}>
              {a.author ? `@${a.author.handle} · ` : ''}
              {formatTimestamp(a.createdAt)}
            </Text>
          </View>
        ))
      )}
    </View>
  );
}

// ---- Events --------------------------------------------------------------------------

function eventWhen(e: WorldEvent): { month: string; day: string; time: string } {
  const start = new Date(e.startsAt);
  const time = start.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const end = e.endsAt ? new Date(e.endsAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : null;
  return {
    month: start.toLocaleDateString(undefined, { month: 'short' }),
    day: String(start.getDate()),
    time: `${start.toLocaleDateString(undefined, { weekday: 'long' })}, ${time}${end ? ` – ${end}` : ''}`,
  };
}

export function EventsPanel({ world }: { world: World }) {
  const p = usePalette();
  const repository = useRepository();
  const client = useQueryClient();
  const key = appKeys.worldEvents(world.slug);
  const list = useQuery({ queryKey: key, queryFn: () => repository.listWorldEvents(world) });
  const respond = useMutation({
    mutationFn: ({ event, response }: { event: WorldEvent; response: RsvpResponse | null }) => repository.respondToEvent(world, event.id, response),
    onSuccess: (updated) => client.setQueryData<WorldEvent[]>(key, (old) => old?.map((e) => (e.id === updated.id ? updated : e))),
  });

  if (list.isPending) return null;
  if (list.error) return <ErrorNote error={list.error} />;
  const events = list.data ?? [];
  if (events.length === 0) return <Empty icon="calendar" title="No upcoming events" body="Meetups, calls and launches this World plans appear here. Owners add them on the web." />;

  return (
    <View style={styles.panel}>
      {events.map((e, i) => {
        const when = eventWhen(e);
        const answer = (r: RsvpResponse) => respond.mutate({ event: e, response: e.viewerResponse === r ? null : r });
        return (
          <View key={e.id} style={[styles.event, i > 0 && { borderTopColor: p.border, borderTopWidth: StyleSheet.hairlineWidth }]}>
            <View style={[styles.date, { borderColor: p.border, backgroundColor: p.surface }]}>
              <Text style={[styles.month, { color: p.accentStrong }]}>{when.month}</Text>
              <Text style={[styles.day, { color: p.text }]}>{when.day}</Text>
            </View>
            <View style={styles.eventMain}>
              <Text style={[styles.itemTitle, { color: p.text }]}>{e.title}</Text>
              <Text style={[styles.itemMeta, { color: p.textTertiary }]}>
                {when.time}
                {e.location ? ` · ${e.location}` : ''}
              </Text>
              {e.description ? <Text style={[styles.itemBody, { color: p.textSecondary }]}>{e.description}</Text> : null}
              <Text style={[styles.itemMeta, { color: p.textTertiary }]}>
                {e.goingCount} going · {e.interestedCount} interested
              </Text>
              {world.isMember ? (
                <View style={styles.rsvp}>
                  <Chip label="Going" selected={e.viewerResponse === 'going'} onPress={() => answer('going')} />
                  <Chip label="Interested" selected={e.viewerResponse === 'interested'} onPress={() => answer('interested')} />
                </View>
              ) : null}
            </View>
          </View>
        );
      })}
      <ErrorNote error={respond.error} />
    </View>
  );
}

// ---- Members ----------------------------------------------------------------------------

export function MembersPanel({ world }: { world: World }) {
  const p = usePalette();
  const repository = useRepository();
  const client = useQueryClient();
  const viewerId = useViewerId();
  const members = useWorldMembers(world);
  const [target, setTarget] = useState<WorldMember | null>(null);
  const key = appKeys.worldMembers(world.slug);
  const refresh = () => void client.invalidateQueries({ queryKey: key });
  const setRole = useMutation({
    mutationFn: ({ member, role }: { member: WorldMember; role: 'moderator' | 'member' }) => repository.setWorldMemberRole(world, member.user.id, role),
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: (member: WorldMember) => repository.removeWorldMember(world, member.user.id),
    onSuccess: () => {
      refresh();
      void client.invalidateQueries({ queryKey: appKeys.world(world.slug) });
    },
  });

  if (members.isPending) return null;
  if (members.error) return <ErrorNote error={members.error} />;
  const { viewerRole, members: list } = members.data;
  if (list.length === 0) return <Empty icon="users" title="No members yet" body="People who join appear here." />;

  const menuFor = (m: WorldMember): MenuItem[] => {
    if (m.role === 'owner' || m.user.id === viewerId) return [];
    const items: MenuItem[] = [];
    if (viewerRole === 'owner') {
      items.push(
        m.role === 'moderator'
          ? { label: 'Make a member', icon: 'users', onPress: () => setRole.mutate({ member: m, role: 'member' }) }
          : { label: 'Make a moderator', icon: 'check-circle', onPress: () => setRole.mutate({ member: m, role: 'moderator' }) },
      );
    }
    if (viewerRole === 'owner' || (viewerRole === 'moderator' && m.role === 'member')) {
      items.push({
        label: `Remove @${m.user.handle}`,
        icon: 'x',
        destructive: true,
        onPress: () =>
          Alert.alert(`Remove @${m.user.handle}?`, `They leave ${world.name}. They can join again unless the World is private.`, [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Remove', style: 'destructive', onPress: () => remove.mutate(m) },
          ]),
      });
    }
    return items;
  };

  return (
    <View style={styles.panel}>
      {list.map((m, i) => {
        const items = canManage(viewerRole) ? menuFor(m) : [];
        return (
          <View key={m.id} style={[styles.member, i > 0 && { borderTopColor: p.border, borderTopWidth: StyleSheet.hairlineWidth }]}>
            <Pressable style={styles.memberMain} onPress={() => router.push(profileHref(m.user.handle))} accessibilityRole="link">
              <Avatar author={m.user} size={34} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.memberName, { color: p.text }]} numberOfLines={1}>
                  {m.user.displayName || `@${m.user.handle}`}
                </Text>
                <Text style={[styles.itemMeta, { color: p.textTertiary }]} numberOfLines={1}>
                  @{m.user.handle}
                </Text>
              </View>
            </Pressable>
            {m.role !== 'member' ? <Text style={[styles.role, { color: p.accentStrong }]}>{m.role === 'owner' ? 'Owner' : 'Moderator'}</Text> : null}
            {items.length ? (
              <Pressable onPress={() => setTarget(m)} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Manage @${m.user.handle}`} style={styles.manage}>
                <Icon name="more" size={18} color={p.textTertiary} />
              </Pressable>
            ) : null}
          </View>
        );
      })}
      <ErrorNote error={setRole.error ?? remove.error} />
      <MenuSheet visible={target !== null} onClose={() => setTarget(null)} title={target ? `@${target.user.handle}` : undefined} items={target ? menuFor(target) : []} />
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: 4, paddingTop: 4 },
  empty: { alignItems: 'center', gap: 6, paddingVertical: 40, paddingHorizontal: 20 },
  emptyTitle: { fontFamily: fonts.uiBold, fontSize: 15 },
  emptyBody: { fontFamily: fonts.ui, fontSize: 13.5, lineHeight: 19, textAlign: 'center' },
  form: { gap: 12, borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, padding: 14, marginBottom: 10 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  switchLabel: { fontFamily: fonts.ui, fontSize: 14 },
  formActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
  item: { gap: 6, paddingVertical: 14 },
  itemHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  itemTitle: { fontFamily: fonts.uiBold, fontSize: 16, letterSpacing: -0.2, flexShrink: 1 },
  itemBody: { fontFamily: fonts.text, fontSize: 15.5, lineHeight: 23 },
  itemMeta: { fontFamily: fonts.ui, fontSize: 12.5 },
  event: { flexDirection: 'row', gap: 14, paddingVertical: 14 },
  date: { width: 52, height: 58, borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  month: { fontFamily: fonts.uiBold, fontSize: 11, letterSpacing: 0.6, textTransform: 'uppercase' },
  day: { fontFamily: fonts.uiBold, fontSize: 21, fontVariant: ['tabular-nums'] },
  eventMain: { flex: 1, minWidth: 0, gap: 4 },
  rsvp: { flexDirection: 'row', gap: 8, paddingTop: 6 },
  member: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  memberMain: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12 },
  memberName: { fontFamily: fonts.uiSemiBold, fontSize: 14.5 },
  role: { fontFamily: fonts.uiSemiBold, fontSize: 12 },
  manage: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
});
