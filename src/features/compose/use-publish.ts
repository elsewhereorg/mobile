import { useMutation, useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';

import { invalidateContentLists } from '@/core/query/app-queries';

/** Create something, refresh every list that could show it, then close the composer. */
export function usePublish<TInput, TResult>(
  create: (input: TInput) => Promise<TResult>,
  options: { onCreated?: (result: TResult) => void; close?: boolean } = {},
) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: create,
    onSuccess: async (result) => {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      await invalidateContentLists(client);
      if (options.close !== false && router.canGoBack()) router.back();
      options.onCreated?.(result);
    },
    onError: () => void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
  });
}
