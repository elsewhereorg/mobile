import { useMutation, useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { Stack } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { useRepository } from '@/core/api/repository-context';
import type { AnswerNode, NodeId } from '@/core/content/types';
import { useViewerId } from '@/core/query/app-queries';
import { contentKeys } from '@/core/query/keys';
import { Icon } from '@/ui/icons';
import { Button, Chip, kitStyles, Page } from '@/ui/kit';
import { fonts, usePalette } from '@/ui/theme';
import { FeedLoading, FeedMessage } from '../feed/components/feed-states';
import { AuthorLine } from './node-header';
import { ReplyBox } from './reply-box';
import { useThread } from './use-thread';
import { VoteControl } from './vote-control';

/** A question with ranked answers, voting, accepting and answering (web `/answers/:id`). */
export function QuestionScreen({ id }: { id: NodeId }) {
  const p = usePalette();
  const repository = useRepository();
  const client = useQueryClient();
  const viewerId = useViewerId();
  const { data, isPending, error, refetch } = useThread(id);
  const refresh = () => client.invalidateQueries({ queryKey: contentKeys.thread(id) });
  const answer = useMutation({
    mutationFn: (body: string) => repository.answerQuestion(id, body),
    onSuccess: async () => {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      await refresh();
      void client.invalidateQueries({ queryKey: contentKeys.feeds() });
    },
  });
  const accept = useMutation({ mutationFn: (a: AnswerNode) => repository.acceptAnswer(a), onSuccess: refresh });

  if (isPending) return <FeedLoading label="Loading question…" />;
  if (error || !data || data.root.kind !== 'question') {
    return <Page><FeedMessage title="This question didn't load" body={error?.message} onRetry={() => void refetch()} /></Page>;
  }
  const q = data.root;
  const answers = data.children
    .filter((n): n is AnswerNode => n.kind === 'answer')
    .sort((a, b) => Number(b.answer.isAccepted) - Number(a.answer.isAccepted) || b.metrics.score - a.metrics.score);
  const isAsker = viewerId === q.author.id;
  const alreadyAnswered = answers.some((a) => a.author.id === viewerId);

  return (
    <Page>
      <Stack.Screen options={{ title: 'Question' }} />
      <Text style={[styles.title, { color: p.text }]}>{q.title}</Text>
      <AuthorLine author={q.author} createdAt={q.createdAt} extra="asked" />
      {q.bodyText ? <Text style={[kitStyles.body, { color: p.text }]}>{q.bodyText}</Text> : null}
      {q.question.topics.length > 0 ? (
        <View style={styles.topics}>
          {q.question.topics.map((t) => (
            <Chip key={t} label={`#${t}`} />
          ))}
        </View>
      ) : null}
      <Text style={[styles.count, { color: p.textTertiary, borderBottomColor: p.border }]}>
        {answers.length} {answers.length === 1 ? 'answer' : 'answers'}
      </Text>
      {answers.map((a) => (
        <View key={a.id} style={[styles.answer, { borderBottomColor: p.border }]}>
          <VoteControl node={a} />
          <View style={{ flex: 1, gap: 8 }}>
            {a.answer.isAccepted ? (
              <View style={styles.accepted}>
                <Icon name="check-circle" size={16} color={p.leaf} />
                <Text style={[styles.acceptedText, { color: p.leaf }]}>Accepted answer</Text>
              </View>
            ) : null}
            <AuthorLine author={a.author} createdAt={a.createdAt} size={22} />
            <Text style={[kitStyles.body, { color: p.text }]}>{a.bodyText}</Text>
            {isAsker && !a.answer.isAccepted ? (
              <Button small label="Accept" icon="check" onPress={() => accept.mutate(a)} loading={accept.isPending && accept.variables?.id === a.id} style={{ alignSelf: 'flex-start' }} />
            ) : null}
          </View>
        </View>
      ))}
      {alreadyAnswered ? null : (
        <ReplyBox label="Post answer" placeholder="Write your answer" onSubmit={(body) => answer.mutateAsync(body)} pending={answer.isPending} error={answer.error ?? accept.error} />
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.uiBold, fontSize: 22, lineHeight: 28, letterSpacing: -0.3, paddingTop: 12 },
  topics: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  count: { fontFamily: fonts.uiSemiBold, fontSize: 13, paddingBottom: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  answer: { flexDirection: 'row', gap: 12, paddingBottom: 16, borderBottomWidth: StyleSheet.hairlineWidth },
  accepted: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  acceptedText: { fontFamily: fonts.uiSemiBold, fontSize: 13 },
});
