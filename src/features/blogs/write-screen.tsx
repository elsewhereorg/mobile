import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useColorScheme } from 'react-native';

import type { ArticleDraft } from '@/core/api/app-repository';
import { useRepository } from '@/core/api/repository-context';
import { markdownToAst, readingTimeMinutes } from '@/core/content/markdown';
import { appKeys, invalidateContentLists } from '@/core/query/app-queries';
import { appJson } from '@/core/storage/kv';
import { Button, ErrorNote, Field, Page, Tabs } from '@/ui/kit';
import { fonts, layout, usePalette } from '@/ui/theme';
import { FeedLoading } from '../feed/components/feed-states';
import { to } from '../navigation/links';
import { ArticleBody } from './article-body';

type Mode = 'write' | 'preview';
interface LocalDraft {
  title: string;
  excerpt: string;
  tags: string;
  body: string;
}

const TOOLS: { label: string; a11y: string; before: string; after?: string; line?: boolean }[] = [
  { label: 'B', a11y: 'Bold', before: '**', after: '**' },
  { label: 'I', a11y: 'Italic', before: '_', after: '_' },
  { label: 'H', a11y: 'Heading', before: '## ', line: true },
  { label: '❝', a11y: 'Quote', before: '> ', line: true },
  { label: '•', a11y: 'List', before: '- ', line: true },
  { label: '1.', a11y: 'Numbered list', before: '1. ', line: true },
  { label: '</>', a11y: 'Code', before: '`', after: '`' },
  { label: '🔗', a11y: 'Link', before: '[', after: '](https://)' },
];

const draftKey = (slug: string | undefined) => `studio.draft.${slug ?? 'new'}`;

/** Studio editor: Markdown with a formatting bar, live preview, local autosave, draft or publish. */
export function WriteScreen() {
  const { slug } = useLocalSearchParams<{ slug?: string }>();
  const repository = useRepository();
  const [saved] = useState(() => appJson.get<LocalDraft>(draftKey(slug)));
  const existing = useQuery({ queryKey: appKeys.article(slug ?? ''), queryFn: () => repository.getArticle(slug ?? ''), enabled: Boolean(slug) && !saved });
  if (saved || !slug) return <Editor slug={slug} initial={saved ?? { title: '', excerpt: '', tags: '', body: '' }} />;
  if (!existing.data) return existing.error ? <Page><ErrorNote error={existing.error} /></Page> : <FeedLoading label="Opening draft…" />;
  const a = existing.data;
  return <Editor slug={slug} initial={{ title: a.title ?? '', excerpt: a.article.excerpt ?? '', tags: a.article.tags.join(', '), body: a.bodyText ?? '' }} />;
}

function Editor({ slug, initial }: { slug: string | undefined; initial: LocalDraft }) {
  const p = usePalette();
  const scheme = useColorScheme();
  const repository = useRepository();
  const client = useQueryClient();
  const [doc, setDoc] = useState<LocalDraft>(initial);
  const [mode, setMode] = useState<Mode>('write');
  const selection = useRef({ start: 0, end: 0 });

  // Autosave locally so nothing is lost if the app is closed mid-sentence.
  useEffect(() => {
    if (doc === initial) return;
    const t = setTimeout(() => appJson.set(draftKey(slug), doc), 600);
    return () => clearTimeout(t);
  }, [doc, initial, slug]);

  const ast = useMemo(() => markdownToAst(doc.body), [doc.body]);
  const words = doc.body.trim() ? doc.body.trim().split(/\s+/).length : 0;

  const save = useMutation({
    mutationFn: (status: ArticleDraft['status']) =>
      repository.saveArticle({
        slug: slug ?? null,
        title: doc.title.trim(),
        body: doc.body,
        excerpt: doc.excerpt.trim(),
        tags: doc.tags.split(',').map((t) => t.trim().replace(/^#/, '')).filter(Boolean),
        status,
      }),
    onSuccess: async (article) => {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      appJson.remove(draftKey(slug));
      client.setQueryData(appKeys.article(article.article.slug), article);
      client.setQueryData(appKeys.article(article.article.slug, article.author.id), article);
      void client.invalidateQueries({ queryKey: appKeys.studio });
      await invalidateContentLists(client);
      if (article.article.status === 'published') router.replace(to(`/article/${encodeURIComponent(article.article.slug)}`));
      else router.back();
    },
  });

  const apply = (tool: (typeof TOOLS)[number]) => {
    const { start, end } = selection.current;
    const text = doc.body;
    if (tool.line) {
      const lineStart = text.lastIndexOf('\n', start - 1) + 1;
      setDoc({ ...doc, body: text.slice(0, lineStart) + tool.before + text.slice(lineStart) });
    } else {
      const picked = text.slice(start, end) || (tool.a11y === 'Link' ? 'link text' : 'text');
      setDoc({ ...doc, body: text.slice(0, start) + tool.before + picked + (tool.after ?? '') + text.slice(end) });
    }
    void Haptics.selectionAsync();
  };

  const close = () => {
    if (!doc.title && !doc.body) return router.back();
    Alert.alert('Keep this draft?', 'Your writing is saved on this device until you publish or discard it.', [
      { text: 'Discard', style: 'destructive', onPress: () => { appJson.remove(draftKey(slug)); router.back(); } },
      { text: 'Keep', onPress: () => router.back() },
    ]);
  };

  const ready = doc.title.trim().length > 0 && doc.body.trim().length > 0;

  return (
    <Page>
      <Stack.Screen
        options={{
          title: slug ? 'Edit article' : 'New article',
          headerLeft: () => <Button small variant="ghost" label="Close" onPress={close} />,
          headerRight: () => (
            <Button small variant="primary" label="Publish" disabled={!ready} loading={save.isPending && save.variables === 'published'} onPress={() => save.mutate('published')} />
          ),
        }}
      />
      <TextInput
        value={doc.title}
        onChangeText={(title) => setDoc({ ...doc, title })}
        placeholder="Untitled article"
        placeholderTextColor={p.textTertiary}
        selectionColor={p.accentStrong}
        keyboardAppearance={scheme === 'light' ? 'light' : 'dark'}
        maxLength={180}
        multiline
        style={[styles.title, { color: p.text }]}
        accessibilityLabel="Title"
      />
      <Field value={doc.excerpt} onChangeText={(excerpt) => setDoc({ ...doc, excerpt })} placeholder="A one-line summary readers see in lists" maxLength={300} />
      <Tabs options={[{ value: 'write', label: 'Write' }, { value: 'preview', label: 'Preview' }] as const} value={mode} onChange={setMode} />
      {mode === 'write' ? (
        <>
          <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tools}>
            {TOOLS.map((t) => (
              <Pressable key={t.a11y} onPress={() => apply(t)} accessibilityRole="button" accessibilityLabel={t.a11y} style={({ pressed }) => [styles.tool, { borderColor: p.border, backgroundColor: pressed ? p.surfaceSoft : p.surface }]}>
                <Text style={[styles.toolLabel, { color: p.text }]}>{t.label}</Text>
              </Pressable>
            ))}
          </ScrollView>
          <TextInput
            value={doc.body}
            onChangeText={(body) => setDoc({ ...doc, body })}
            onSelectionChange={(e) => (selection.current = e.nativeEvent.selection)}
            placeholder="Start writing. Markdown works."
            placeholderTextColor={p.textTertiary}
            selectionColor={p.accentStrong}
            keyboardAppearance={scheme === 'light' ? 'light' : 'dark'}
            multiline
            scrollEnabled={false}
            style={[styles.body, { color: p.text }]}
            accessibilityLabel="Article body"
          />
        </>
      ) : ast.blocks.length ? (
        <ArticleBody ast={ast} />
      ) : (
        <Text style={[styles.meta, { color: p.textTertiary }]}>Nothing to preview yet.</Text>
      )}
      <Field label="Tags" value={doc.tags} onChangeText={(tags) => setDoc({ ...doc, tags })} placeholder="design, notes" autoCapitalize="none" />
      <Text style={[styles.meta, { color: p.textTertiary }]}>
        {words} words · {readingTimeMinutes(doc.body)} min read · saved on this device
      </Text>
      <ErrorNote error={save.error} />
      <View style={styles.actions}>
        <Button label="Save draft" disabled={!doc.title.trim()} loading={save.isPending && save.variables === 'draft'} onPress={() => save.mutate('draft')} style={{ flex: 1 }} />
        <Button label="Publish" variant="primary" disabled={!ready} loading={save.isPending && save.variables === 'published'} onPress={() => save.mutate('published')} style={{ flex: 1 }} />
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.brand, fontSize: 30, lineHeight: 36, letterSpacing: -1, paddingTop: 12 },
  tools: { gap: 6 },
  tool: { minWidth: 38, height: 34, paddingHorizontal: 10, borderRadius: 8, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  toolLabel: { fontFamily: fonts.uiBold, fontSize: 14 },
  body: { minHeight: 280, fontFamily: fonts.text, fontSize: 18, lineHeight: 28, textAlignVertical: 'top', paddingHorizontal: 2 },
  meta: { fontFamily: fonts.ui, fontSize: 12.5 },
  actions: { flexDirection: 'row', gap: 10, paddingBottom: layout.pageGutter },
});
