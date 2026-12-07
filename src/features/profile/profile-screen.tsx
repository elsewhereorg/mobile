import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import * as Linking from 'expo-linking';
import { router, Stack } from 'expo-router';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { useRepository } from '@/core/api/repository-context';
import type { Profile } from '@/core/content/social';
import { appKeys, useNodeList, useViewerId } from '@/core/query/app-queries';
import { Avatar } from '@/ui/avatar';
import { Button, ErrorNote } from '@/ui/kit';
import { fonts, usePalette } from '@/ui/theme';
import { FeedLoading, FeedMessage } from '../feed/components/feed-states';
import { NodeList } from '../feed/components/node-list';
import { formatCount } from '../feed/format';
import { chatHref, to } from '../navigation/links';

/** Web `/@handle`: cover, avatar, bio, counts, follow / message, and their posts. */
export function ProfileScreen({ handle }: { handle: string }) {
  const p = usePalette();
  const repository = useRepository();
  const client = useQueryClient();
  const viewerId = useViewerId();
  const profile = useQuery({ queryKey: appKeys.profile(handle), queryFn: () => repository.getProfile(handle) });
  const u = profile.data;
  const list = useNodeList('author', { handle }, (repo, cursor) => (u ? repo.getAuthorPosts(u, cursor) : Promise.resolve({ nodes: [], nextCursor: null })), { enabled: Boolean(u) });
  const follow = useMutation({
    mutationFn: (next: boolean) => repository.setFollowing(u as Profile, next),
    onMutate: (next) =>
      client.setQueryData<Profile>(appKeys.profile(handle), (x) => (x ? { ...x, isFollowing: next, followerCount: x.followerCount + (next ? 1 : -1) } : x)),
    onSuccess: (updated) => client.setQueryData(appKeys.profile(handle), updated),
    onError: () => void profile.refetch(),
  });
  const message = useMutation({
    mutationFn: () => repository.startConversation([(u as Profile).id]),
    onSuccess: (c) => {
      void client.invalidateQueries({ queryKey: appKeys.conversations });
      router.push(chatHref(c.id));
    },
  });
  const signOut = useMutation({
    mutationFn: () => repository.signOut(),
    onSuccess: () => {
      client.clear();
      client.setQueryData(appKeys.viewer, null);
    },
  });

  if (profile.isPending) return <FeedLoading label="Loading profile…" />;
  if (!u) return <View style={{ padding: 17 }}><FeedMessage title="Profile didn't load" body={profile.error?.message} onRetry={() => void profile.refetch()} /></View>;
  const self = u.id === viewerId;

  const header = (
    <View style={{ gap: 12, paddingBottom: 8 }}>
      <View style={[styles.cover, { backgroundColor: p.surfaceRaised }]}>
        {u.coverUrl ? <Image source={{ uri: u.coverUrl }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
      </View>
      <View style={styles.avatarRow}>
        <View style={[styles.avatarRing, { backgroundColor: p.background }]}>
          <Avatar author={u} size={76} />
        </View>
        <View style={styles.actions}>
          {self ? (
            <>
              <Button small label="Edit profile" onPress={() => router.push(to('/edit-profile'))} />
              <Button small icon="layers" label="Studio" onPress={() => router.push(to('/studio'))} />
            </>
          ) : (
            <>
              <Button small icon="message-circle" label="Message" loading={message.isPending} onPress={() => message.mutate()} />
              <Button small label={u.isFollowing ? 'Following' : 'Follow'} variant={u.isFollowing ? 'secondary' : 'primary'} onPress={() => follow.mutate(!u.isFollowing)} />
            </>
          )}
        </View>
      </View>
      <View style={{ gap: 2 }}>
        <Text style={[styles.name, { color: p.text }]}>{u.displayName}</Text>
        <Text style={[styles.handle, { color: p.textTertiary }]}>@{u.handle}</Text>
      </View>
      {u.bio ? <Text style={[styles.bio, { color: p.text }]}>{u.bio}</Text> : null}
      {u.website ? (
        <Text style={[styles.link, { color: p.accentStrong }]} onPress={() => void Linking.openURL(u.website)}>
          {u.website.replace(/^https?:\/\//, '')}
        </Text>
      ) : null}
      <Text style={[styles.counts, { color: p.textTertiary }]}>
        <Text style={{ color: p.text, fontFamily: fonts.uiBold }}>{formatCount(u.followerCount)}</Text> followers ·{' '}
        <Text style={{ color: p.text, fontFamily: fonts.uiBold }}>{formatCount(u.followingCount)}</Text> following
      </Text>
      <ErrorNote error={follow.error ?? message.error ?? signOut.error} />
      {self && repository.requiresSignIn ? (
        <Button
          small
          variant="ghost"
          icon="log-out"
          label="Sign out"
          style={{ alignSelf: 'flex-start' }}
          onPress={() => Alert.alert('Sign out?', undefined, [{ text: 'Cancel', style: 'cancel' }, { text: 'Sign out', style: 'destructive', onPress: () => signOut.mutate() }])}
        />
      ) : null}
      <Text style={[styles.section, { color: p.text, borderBottomColor: p.border }]}>Posts</Text>
    </View>
  );

  return (
    <>
      <Stack.Screen options={{ title: self ? 'You' : u.displayName }} />
      <NodeList list={list} header={header} emptyTitle="Nothing here yet" emptyBody={self ? 'Your posts and moments will show up here.' : undefined} />
    </>
  );
}

const styles = StyleSheet.create({
  cover: { height: 120, borderRadius: 8, overflow: 'hidden', marginTop: 8 },
  avatarRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: -44 },
  avatarRing: { padding: 4, borderRadius: 50, marginLeft: 10 },
  actions: { flexDirection: 'row', gap: 8 },
  name: { fontFamily: fonts.brand, fontSize: 26, letterSpacing: -0.9 },
  handle: { fontFamily: fonts.ui, fontSize: 14 },
  bio: { fontFamily: fonts.text, fontSize: 16, lineHeight: 24 },
  link: { fontFamily: fonts.uiMedium, fontSize: 14 },
  counts: { fontFamily: fonts.ui, fontSize: 14 },
  section: { fontFamily: fonts.brand, fontSize: 19, letterSpacing: -0.5, paddingTop: 8, paddingBottom: 8, borderBottomWidth: StyleSheet.hairlineWidth },
});
