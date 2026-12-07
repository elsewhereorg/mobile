import { FlashList } from '@shopify/flash-list';
import type { ReactElement } from 'react';
import { ActivityIndicator, View } from 'react-native';

import type { ContentNode } from '@/core/content/types';
import { layout, usePalette } from '@/ui/theme';
import { getFeedItemType } from '../item-types';
import { FeedItem } from './cards';
import { FeedLoading, FeedMessage } from './feed-states';

interface NodeListProps {
  list: {
    nodes: ContentNode[];
    isPending: boolean;
    error: Error | null;
    refetch: () => unknown;
    refresh: () => Promise<void>;
    isUserRefreshing: boolean;
    loadMore: () => void;
    isFetchingNextPage: boolean;
  };
  header?: ReactElement;
  emptyTitle: string;
  emptyBody?: string;
  topInset?: number;
}

/** A paged list of content cards with the home feed's spacing, pull-to-refresh and infinite scroll. */
export function NodeList({ list, header, emptyTitle, emptyBody, topInset = 0 }: NodeListProps) {
  const p = usePalette();
  return (
    <FlashList
      data={list.nodes}
      keyExtractor={(n) => n.feedKey ?? n.id}
      getItemType={getFeedItemType}
      renderItem={({ item }) => <FeedItem node={item} />}
      style={{ backgroundColor: p.background }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingTop: topInset, paddingHorizontal: layout.pageGutter, paddingBottom: 40 }}
      ListHeaderComponent={header}
      ItemSeparatorComponent={() => <View style={{ height: 1, backgroundColor: p.border }} />}
      ListEmptyComponent={
        list.isPending ? (
          <FeedLoading label="Loading…" />
        ) : list.error ? (
          <FeedMessage title="This didn't load" body={list.error.message} onRetry={() => void list.refetch()} />
        ) : (
          <FeedMessage title={emptyTitle} body={emptyBody} />
        )
      }
      ListFooterComponent={list.isFetchingNextPage ? <ActivityIndicator color={p.textTertiary} style={{ padding: 20 }} /> : null}
      onEndReached={list.loadMore}
      onEndReachedThreshold={0.6}
      refreshing={list.isUserRefreshing}
      onRefresh={list.refresh}
    />
  );
}
