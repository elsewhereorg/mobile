import { FlashList } from '@shopify/flash-list';
import { useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { Stack } from 'expo-router';
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useColorScheme,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { useRepository } from '@/core/api/repository-context';
import { conversationTitle } from '@/core/api/social-adapters';
import type { ChatMessage, Conversation } from '@/core/content/social';
import type { Author } from '@/core/content/types';
import { appKeys, useViewer } from '@/core/query/app-queries';
import { Avatar } from '@/ui/avatar';
import { messageIn } from '@/ui/motion';
import { Icon } from '@/ui/icons';
import { fonts, usePalette } from '@/ui/theme';
import { formatShortTime } from '../feed/format';
import { FeedLoading, FeedMessage } from '../feed/components/feed-states';
import { upsertMessage, useConversations, useLiveChat, useMessages } from './use-conversations';

const SWIPE_TRIGGER = 56;

interface BubbleProps {
  message: ChatMessage;
  mine: boolean;
  showSender: boolean;
  quoted: ChatMessage | null;
  onReply: (message: ChatMessage) => void;
  onRetry: (message: ChatMessage) => void;
}

const FRESH_MS = 4000;

/** Web `.mx-bubble`, plus swipe right to reply (Telegram-style) with a haptic at the threshold. */
const Bubble = memo(function Bubble({ message, mine, showSender, quoted, onReply, onRetry }: BubbleProps) {
  const p = usePalette();
  const x = useSharedValue(0);
  const armed = useSharedValue(false);

  const arm = useCallback(() => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light), []);
  const reply = useCallback(() => onReply(message), [onReply, message]);

  const pan = Gesture.Pan()
    .activeOffsetX(14)
    .failOffsetY([-12, 12])
    .onUpdate((e) => {
      x.value = Math.max(0, Math.min(e.translationX * 0.6, SWIPE_TRIGGER + 16));
      if (!armed.value && x.value >= SWIPE_TRIGGER) {
        armed.value = true;
        scheduleOnRN(arm);
      }
    })
    .onEnd(() => {
      if (armed.value) scheduleOnRN(reply);
      armed.value = false;
      x.value = withSpring(0, { damping: 18, stiffness: 220 });
    });

  const rowStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const hintStyle = useAnimatedStyle(() => ({
    opacity: interpolate(x.value, [0, SWIPE_TRIGGER], [0, 1]),
    transform: [{ scale: interpolate(x.value, [0, SWIPE_TRIGGER], [0.6, 1]) }],
  }));

  const fg = mine ? p.bubbleSentText : p.text;
  // Only a message that just arrived or was just sent eases in; history scrolling into view stays still.
  const [mountedAt] = useState(() => Date.now());
  const fresh = message.status === 'sending' || mountedAt - Date.parse(message.createdAt) < FRESH_MS;
  return (
    <GestureDetector gesture={pan}>
      <Animated.View entering={fresh ? messageIn : undefined} style={styles.swipeRow}>
        <Animated.View style={[styles.replyHint, hintStyle]}>
          <Icon name="reply" size={18} color={p.textTertiary} />
        </Animated.View>
        <Animated.View style={[styles.line, mine ? styles.lineMine : styles.lineTheirs, rowStyle]}>
          <Pressable
            disabled={message.status !== 'failed'}
            onPress={() => onRetry(message)}
            accessibilityLabel={`${mine ? 'You' : message.sender.displayName}: ${message.body}`}
            accessibilityHint="Swipe right to reply"
            style={[
              styles.bubble,
              mine
                ? { backgroundColor: p.bubbleSent, borderTopRightRadius: 4 }
                : { backgroundColor: p.bubbleReceived, borderTopLeftRadius: 4 },
              message.status === 'sending' && { opacity: 0.6 },
            ]}
          >
            {showSender && !mine ? <Text style={[styles.sender, { color: p.accentStrong }]}>{message.sender.displayName}</Text> : null}
            {quoted ? (
              <View style={[styles.quote, { borderLeftColor: mine ? p.bubbleSentText : p.accentStrong }]}>
                <Text style={[styles.quoteName, { color: fg }]} numberOfLines={1}>
                  {quoted.sender.displayName}
                </Text>
                <Text style={[styles.quoteText, { color: fg }]} numberOfLines={1}>
                  {quoted.body}
                </Text>
              </View>
            ) : null}
            <Text style={[styles.body, { color: fg }]}>{message.body}</Text>
            <Text style={[styles.time, { color: message.status === 'failed' ? p.danger : fg }]}>
              {message.status === 'failed' ? 'Not sent · tap to retry' : message.status === 'sending' ? 'Sending…' : formatShortTime(message.createdAt)}
            </Text>
          </Pressable>
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
});

export function ChatScreen({ conversationId }: { conversationId: string }) {
  const p = usePalette();
  const scheme = useColorScheme();
  const insets = useSafeAreaInsets();
  const repository = useRepository();
  const client = useQueryClient();
  const viewer = useViewer().data;
  const conversation = useConversations().data?.find((c) => c.id === conversationId);
  const { messages, isPending, error, refetch, fetchNextPage, hasNextPage, isFetchingNextPage } = useMessages(conversationId);
  const { typing, connection } = useLiveChat(conversationId);
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const byId = useMemo(() => new Map(messages.map((m) => [m.id, m])), [messages]);
  const viewerAuthor = useMemo<Author | null>(
    () => (viewer ? { id: viewer.id, handle: viewer.handle, displayName: viewer.displayName, avatarUrl: viewer.avatarUrl } : null),
    [viewer],
  );

  useEffect(() => {
    void repository.markRead(conversationId).then(() =>
      client.setQueryData<Conversation[]>(appKeys.conversations, (list) =>
        list?.map((c) => (c.id === conversationId ? { ...c, unreadCount: 0 } : c)),
      ),
    );
  }, [repository, client, conversationId]);

  const deliver = useCallback(
    async (body: string, quoted: ChatMessage | null, replaceId?: string) => {
      if (!viewerAuthor) return;
      const key = appKeys.messages(conversationId);
      const optimistic: ChatMessage = {
        id: replaceId ?? `tmp-${Date.now()}`,
        conversationId,
        sender: viewerAuthor,
        body,
        attachmentUrl: null,
        replyToId: quoted?.id ?? null,
        createdAt: new Date().toISOString(),
        editedAt: null,
        status: 'sending',
      };
      client.setQueryData(key, (d: Parameters<typeof upsertMessage>[0]) => upsertMessage(d, optimistic));
      try {
        const saved = await repository.sendMessage(conversationId, body, quoted?.id ?? null);
        client.setQueryData(key, (d: Parameters<typeof upsertMessage>[0]) => upsertMessage(d, saved, optimistic.id));
        client.setQueryData<Conversation[]>(appKeys.conversations, (list) =>
          list?.map((c) => (c.id === conversationId ? { ...c, lastMessage: saved, updatedAt: saved.createdAt } : c)),
        );
      } catch {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        client.setQueryData(key, (d: Parameters<typeof upsertMessage>[0]) => upsertMessage(d, { ...optimistic, status: 'failed' }));
      }
    },
    [client, conversationId, repository, viewerAuthor],
  );

  const send = () => {
    const body = draft.trim();
    if (!body) return;
    setDraft('');
    const quoted = replyTo;
    setReplyTo(null);
    connection.current?.sendTyping(false);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    void deliver(body, quoted);
  };

  const onChangeText = (text: string) => {
    setDraft(text);
    const conn = connection.current;
    if (!conn) return;
    if (!typingTimer.current) conn.sendTyping(true);
    else clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => {
      conn.sendTyping(false);
      typingTimer.current = null;
    }, 2_500);
  };

  // React Compiler memoizes this; a manual useCallback trips its ref analysis.
  const onReply = (m: ChatMessage) => {
    setReplyTo(m);
    input.current?.focus();
  };
  const onRetry = useCallback(
    (m: ChatMessage) => void deliver(m.body, m.replyToId ? byId.get(m.replyToId) ?? null : null, m.id),
    [deliver, byId],
  );

  const title = conversation ? conversationTitle(conversation, viewer?.id ?? null) : 'Conversation';
  const typers = typing
    .map((id) => conversation?.participants.find((x) => x.id === id)?.displayName)
    .filter((n): n is string => Boolean(n));
  const headerOffset = Platform.OS === 'ios' ? insets.top + 44 : 0;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: p.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={headerOffset}
    >
      <Stack.Screen
        options={{
          title,
          headerTitle: () => (
            <View style={styles.headerTitle}>
              {conversation?.participants.find((x) => x.id !== viewer?.id) ? (
                <Avatar author={conversation.participants.find((x) => x.id !== viewer?.id) as Author} size={28} />
              ) : null}
              <Text style={[styles.headerName, { color: p.text }]} numberOfLines={1}>
                {title}
              </Text>
            </View>
          ),
        }}
      />
      {isPending ? (
        <FeedLoading label="Loading messages…" />
      ) : error ? (
        <View style={{ padding: 17 }}>
          <FeedMessage title="Messages didn't load" body={error.message} onRetry={() => void refetch()} />
        </View>
      ) : (
        <FlashList
          data={messages}
          keyExtractor={(m) => m.id}
          renderItem={({ item, index }) => {
            const prev = messages[index - 1];
            return (
              <Bubble
                message={item}
                mine={item.sender.id === viewer?.id}
                showSender={Boolean(conversation?.isGroup) && prev?.sender.id !== item.sender.id}
                quoted={item.replyToId ? byId.get(item.replyToId) ?? null : null}
                onReply={onReply}
                onRetry={onRetry}
              />
            );
          }}
          maintainVisibleContentPosition={{ startRenderingFromBottom: true, autoscrollToBottomThreshold: 0.2, animateAutoScrollToBottom: true }}
          onStartReached={() => {
            if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
          }}
          keyboardDismissMode="interactive"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 12 }}
          ListEmptyComponent={<Text style={[styles.empty, { color: p.textTertiary }]}>Say hello 👋</Text>}
          ListFooterComponent={
            typers.length > 0 ? (
              <Text style={[styles.typing, { color: p.textTertiary }]}>
                {typers.join(', ')} {typers.length > 1 ? 'are' : 'is'} typing…
              </Text>
            ) : null
          }
        />
      )}
      <View style={[styles.composer, { borderTopColor: p.border, backgroundColor: p.sidebar, paddingBottom: Math.max(insets.bottom, 8) }]}>
        {replyTo ? (
          <View style={[styles.replyBar, { borderLeftColor: p.accentStrong }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.quoteName, { color: p.accentStrong }]}>Replying to {replyTo.sender.displayName}</Text>
              <Text style={[styles.quoteText, { color: p.textSecondary }]} numberOfLines={1}>
                {replyTo.body}
              </Text>
            </View>
            <Pressable onPress={() => setReplyTo(null)} hitSlop={10} accessibilityLabel="Cancel reply">
              <Icon name="x" size={18} color={p.textTertiary} />
            </Pressable>
          </View>
        ) : null}
        <View style={styles.inputRow}>
          <TextInput
            ref={input}
            value={draft}
            onChangeText={onChangeText}
            placeholder="Message"
            placeholderTextColor={p.textTertiary}
            selectionColor={p.accentStrong}
            keyboardAppearance={scheme === 'light' ? 'light' : 'dark'}
            multiline
            style={[styles.input, { color: p.text, backgroundColor: p.surface, borderColor: p.border }]}
            accessibilityLabel="Message"
          />
          <Pressable
            onPress={send}
            disabled={!draft.trim()}
            accessibilityRole="button"
            accessibilityLabel="Send"
            style={[styles.send, { backgroundColor: draft.trim() ? p.text : p.surfaceRaised }]}
          >
            <Icon name="send" size={18} color={draft.trim() ? p.background : p.textTertiary} />
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  swipeRow: { justifyContent: 'center', marginVertical: 2 },
  replyHint: { position: 'absolute', left: 4 },
  line: { flexDirection: 'row' },
  lineMine: { justifyContent: 'flex-end' },
  lineTheirs: { justifyContent: 'flex-start' },
  bubble: { maxWidth: '78%', minWidth: 64, paddingTop: 7, paddingHorizontal: 10, paddingBottom: 6, borderRadius: 16, gap: 2 },
  sender: { fontFamily: fonts.uiSemiBold, fontSize: 12.5 },
  body: { fontFamily: fonts.ui, fontSize: 15, lineHeight: 21 },
  time: { alignSelf: 'flex-end', fontFamily: fonts.ui, fontSize: 11, opacity: 0.62 },
  quote: { borderLeftWidth: 2, paddingLeft: 7, marginBottom: 3, opacity: 0.85 },
  quoteName: { fontFamily: fonts.uiSemiBold, fontSize: 12.5 },
  quoteText: { fontFamily: fonts.ui, fontSize: 13 },
  empty: { textAlign: 'center', fontFamily: fonts.ui, fontSize: 14, paddingVertical: 40 },
  typing: { fontFamily: fonts.ui, fontSize: 12.5, fontStyle: 'italic', paddingHorizontal: 6, paddingTop: 6 },
  composer: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 8, paddingHorizontal: 10, gap: 8 },
  replyBar: { flexDirection: 'row', alignItems: 'center', gap: 10, borderLeftWidth: 2, paddingLeft: 9, marginHorizontal: 4 },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  input: {
    flex: 1,
    maxHeight: 120,
    minHeight: 40,
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 10,
    fontFamily: fonts.ui,
    fontSize: 15,
  },
  send: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flexDirection: 'row', alignItems: 'center', gap: 8, maxWidth: 240 },
  headerName: { fontFamily: fonts.uiBold, fontSize: 16 },
});
