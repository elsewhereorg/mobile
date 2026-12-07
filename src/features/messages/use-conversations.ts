import { useInfiniteQuery, useQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';

import { useRepository } from '@/core/api/repository-context';
import type { ChatConnection, ChatMessage, Conversation, Page } from '@/core/content/social';
import { appKeys } from '@/core/query/app-queries';

export function useConversations() {
  const repository = useRepository();
  return useQuery({
    queryKey: appKeys.conversations,
    queryFn: () => repository.listConversations(),
    refetchInterval: 30_000,
  });
}

export function useUnreadCount(): number {
  const { data } = useConversations();
  return useMemo(() => (data ?? []).reduce((sum, c) => sum + c.unreadCount, 0), [data]);
}

type MessagePages = InfiniteData<Page<ChatMessage>>;

/** Oldest → newest across all loaded pages, without duplicates. */
export function flattenMessages(data: MessagePages | undefined): ChatMessage[] {
  if (!data) return [];
  const seen = new Set<string>();
  const out: ChatMessage[] = [];
  // Pages are newest first; each page is oldest → newest.
  for (const page of [...data.pages].reverse()) {
    for (const m of page.items) {
      if (seen.has(m.id)) continue;
      seen.add(m.id);
      out.push(m);
    }
  }
  return out;
}

/** Add or replace a message in the newest page (live events and optimistic sends). */
export function upsertMessage(data: MessagePages | undefined, message: ChatMessage, replaceId?: string): MessagePages | undefined {
  if (!data || data.pages.length === 0) return data;
  const [first, ...rest] = data.pages;
  if (!first) return data;
  const exists = data.pages.some((p) => p.items.some((m) => m.id === message.id));
  let items = first.items.filter((m) => m.id !== replaceId);
  if (exists) {
    items = items.map((m) => (m.id === message.id ? message : m));
  } else {
    items = [...items, message];
  }
  return { ...data, pages: [{ ...first, items }, ...rest] };
}

export function useMessages(conversationId: string) {
  const repository = useRepository();
  const query = useInfiniteQuery({
    queryKey: appKeys.messages(conversationId),
    queryFn: ({ pageParam }) => repository.getMessages(conversationId, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  });
  const messages = useMemo(() => flattenMessages(query.data), [query.data]);
  return { ...query, messages };
}

/** Live socket for an open chat: appends incoming messages and tracks who is typing. */
export function useLiveChat(conversationId: string) {
  const repository = useRepository();
  const client = useQueryClient();
  const [typing, setTyping] = useState<string[]>([]);
  const connection = useRef<ChatConnection | null>(null);

  useEffect(() => {
    const conn = repository.connect(conversationId, (event) => {
      if (event.type === 'message') {
        client.setQueryData<MessagePages>(appKeys.messages(conversationId), (d) => upsertMessage(d, event.message));
        client.setQueryData<Conversation[]>(appKeys.conversations, (list) =>
          list?.map((c) => (c.id === conversationId ? { ...c, lastMessage: event.message, updatedAt: event.message.createdAt } : c)),
        );
        setTyping((t) => t.filter((id) => id !== event.message.sender.id));
        void repository.markRead(conversationId);
      } else {
        setTyping((t) => (event.typing ? [...new Set([...t, event.userId])] : t.filter((id) => id !== event.userId)));
      }
    });
    connection.current = conn;
    return () => {
      conn.close();
      connection.current = null;
    };
  }, [repository, client, conversationId]);

  return { typing, connection };
}
