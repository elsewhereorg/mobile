import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import * as Linking from 'expo-linking';
import { router, Stack } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { useRepository } from '@/core/api/repository-context';
import { hasCustomDesign, type Profile } from '@/core/content/social';
import { appKeys, useNodeList, useViewerId } from '@/core/query/app-queries';
import { Avatar } from '@/ui/avatar';
import { useServer } from '@/core/server-context';
import { Button, Chip, ErrorNote, IconButton } from '@/ui/kit';
import { MenuSheet } from '@/ui/menu-sheet';
import { fadeIn, imageFade } from '@/ui/motion';
import { fonts, usePalette } from '@/ui/theme';
import { FeedLoading, FeedMessage } from '../feed/components/feed-states';
import { NodeList } from '../feed/components/node-list';
import { formatCount } from '../feed/format';
import { chatHref, to } from '../navigation/links';
import { useSafetyMenu } from '../safety/use-safety';
import { CustomProfileView } from './custom-page/custom-profile-view';
import { renderProfileDocument } from './custom-page/render-page';

/**
 * Web `/@handle`. When the owner designed their own page (web Profile designer: canvas or code), that
 * design is shown first; everyone can switch to the default profile (cover, bio, counts, posts) and back.
 */
/** Mute, block or report someone else's account. */
function ProfileMenu({ profile }: { profile: Profile }) {
  const [open, setOpen] = useState(false);
  const items = useSafetyMenu(profile);
  if (items.length === 0) return null;
  return (
    <>
      <IconButton icon="more" label="More actions" size={20} onPress={() => setOpen(true)} />
      <MenuSheet visible={open} onClose={() => setOpen(false)} title={`@${profile.handle}`} items={items} />
    </>
  );
}

export function ProfileScreen({ handle }: { handle: string }) {
  const p = usePalette();
  const repository = useRepository();
  const client = useQueryClient();
  const viewerId = useViewerId();
  const profile = useQuery({ queryKey: appKeys.profile(handle), queryFn: () => repository.getProfile(handle) });
  const u = profile.data;
  const { server } = useServer();
  // The design is extra: if it fails to load, the default profile is shown as before.
  const page = useQuery({ queryKey: appKeys.profilePage(handle), queryFn: () => repository.getProfilePage(handle) });
  const custom = hasCustomDesign(page.data) ? page.data : null;
  const [showDefault, setShowDefault] = useState(false);
  const origin = server?.url ?? '';
  const document = useMemo(
    () => (custom && u ? renderProfileDocument(custom, { origin, palette: p, followers: u.followerCount, following: u.followingCount }) : null),
    [custom, u, origin, p],
  );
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

  // Wait for the design too, so a custom page never replaces the default one a moment after it appears.
  if (profile.isPending || page.isPending) return <FeedLoading label="Loading profile…" />;
  if (!u) return <View style={{ padding: 17 }}><FeedMessage title="Profile didn't load" body={profile.error?.message} onRetry={() => void profile.refetch()} /></View>;
  const self = u.id === viewerId;

  const actions = (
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
          <ProfileMenu profile={u} />
        </>
      )}
    </View>
  );
  const pageSwitch = custom ? (
    <View style={styles.switch} accessibilityRole="tablist">
      <Chip label="Custom page" selected={!showDefault} onPress={() => setShowDefault(false)} />
      <Chip label="Default" selected={showDefault} onPress={() => setShowDefault(true)} />
    </View>
  ) : null;
  const title = <Stack.Screen options={{ title: self ? 'You' : u.displayName }} />;

  if (custom && document && !showDefault) {
    return (
      <>
        {title}
        <Animated.View key="custom" entering={fadeIn} style={{ flex: 1, backgroundColor: p.background }}>
          <View style={[styles.bar, { borderBottomColor: p.border }]}>
            {pageSwitch}
            {actions}
          </View>
          <ErrorNote error={follow.error ?? message.error} />
          <CustomProfileView html={document} origin={origin} background={p.background} />
        </Animated.View>
      </>
    );
  }

  const header = (
    <View style={{ gap: 12, paddingBottom: 8 }}>
      {pageSwitch ? <View style={{ paddingTop: 8 }}>{pageSwitch}</View> : null}
      <View style={[styles.cover, { backgroundColor: p.surfaceRaised }]}>
        {u.coverUrl ? <Image transition={imageFade} source={{ uri: u.coverUrl }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
      </View>
      <View style={styles.avatarRow}>
        <View style={[styles.avatarRing, { backgroundColor: p.background }]}>
          <Avatar author={u} size={76} />
        </View>
        {actions}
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
      {self ? (
        <Button small variant="ghost" icon="slash" label="Blocked and muted" style={{ alignSelf: 'flex-start' }} onPress={() => router.push(to('/blocked'))} />
      ) : null}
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
      {title}
      <Animated.View key="default" entering={fadeIn} style={{ flex: 1 }}>
        <NodeList list={list} header={header} emptyTitle="Nothing here yet" emptyBody={self ? 'Your posts and moments will show up here.' : undefined} />
      </Animated.View>
    </>
  );
}

const styles = StyleSheet.create({
  cover: { height: 120, borderRadius: 8, overflow: 'hidden', marginTop: 8 },
  avatarRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: -44 },
  avatarRing: { padding: 4, borderRadius: 50, marginLeft: 10 },
  actions: { flexDirection: 'row', gap: 8 },
  switch: { flexDirection: 'row', gap: 8 },
  bar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingHorizontal: 17, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  name: { fontFamily: fonts.brand, fontSize: 26, letterSpacing: -0.9 },
  handle: { fontFamily: fonts.ui, fontSize: 14 },
  bio: { fontFamily: fonts.text, fontSize: 16, lineHeight: 24 },
  link: { fontFamily: fonts.uiMedium, fontSize: 14 },
  counts: { fontFamily: fonts.ui, fontSize: 14 },
  section: { fontFamily: fonts.brand, fontSize: 19, letterSpacing: -0.5, paddingTop: 8, paddingBottom: 8, borderBottomWidth: StyleSheet.hairlineWidth },
});
