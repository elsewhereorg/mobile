import { Image } from 'expo-image';
import { imageFade } from '@/ui/motion';
import * as Linking from 'expo-linking';
import { Fragment } from 'react';
import { Platform, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import type { ArticleAst, ArticleBlock, InlineNode } from '@/core/content/types';
import { fonts, layout, usePalette } from '@/ui/theme';

function Inline({ nodes }: { nodes: InlineNode[] }) {
  const p = usePalette();
  return (
    <>
      {nodes.map((n, i) => {
        if (n.type === 'link') {
          return (
            <Text key={i} style={{ color: p.accentStrong, textDecorationLine: 'underline' }} onPress={() => void Linking.openURL(n.href)} accessibilityRole="link">
              <Inline nodes={n.children} />
            </Text>
          );
        }
        const marks = n.marks ?? [];
        return (
          <Text
            key={i}
            style={[
              marks.includes('bold') && { fontWeight: '700' },
              marks.includes('italic') && { fontFamily: fonts.textItalic },
              marks.includes('strike') && { textDecorationLine: 'line-through' },
              marks.includes('code') && [styles.inlineCode, { backgroundColor: p.surfaceRaised }],
            ]}
          >
            {n.text}
          </Text>
        );
      })}
    </>
  );
}

function Block({ block }: { block: ArticleBlock }) {
  const p = usePalette();
  const { width } = useWindowDimensions();
  switch (block.type) {
    case 'heading':
      return (
        <Text style={[styles[`h${block.level}`], { color: p.text }]} accessibilityRole="header">
          <Inline nodes={block.children} />
        </Text>
      );
    case 'paragraph':
      return (
        <Text style={[styles.p, { color: p.text }]} selectable>
          <Inline nodes={block.children} />
        </Text>
      );
    case 'quote':
      return (
        <View style={[styles.quote, { borderLeftColor: p.accentStrong }]}>
          <Text style={[styles.p, styles.quoteText, { color: p.textSecondary }]}>
            <Inline nodes={block.children} />
          </Text>
        </View>
      );
    case 'list':
      return (
        <View style={{ gap: 6 }}>
          {block.items.map((item, i) => (
            <View key={i} style={styles.li}>
              <Text style={[styles.p, { color: p.textTertiary, width: 22 }]}>{block.ordered ? `${i + 1}.` : '•'}</Text>
              <Text style={[styles.p, { color: p.text, flex: 1 }]}>
                <Inline nodes={item} />
              </Text>
            </View>
          ))}
        </View>
      );
    case 'code':
      return (
        <View style={[styles.code, { backgroundColor: p.surface, borderColor: p.border }]}>
          <Text style={[styles.codeText, { color: p.text }]} selectable>
            {block.code}
          </Text>
        </View>
      );
    case 'image':
      return (
        <View style={{ gap: 6 }}>
          <Image transition={imageFade} source={{ uri: block.url }} style={{ width: width - layout.pageGutter * 2, aspectRatio: 1.5, borderRadius: layout.mediaRadius }} contentFit="cover" accessibilityLabel={block.altText ?? undefined} />
          {block.caption ? <Text style={[styles.caption, { color: p.textTertiary }]}>{block.caption}</Text> : null}
        </View>
      );
    case 'divider':
      return <View style={[styles.hr, { backgroundColor: p.border }]} />;
  }
}

/** Native rendering of the article block AST (parsed from the server's Markdown). */
export function ArticleBody({ ast }: { ast: ArticleAst }) {
  return (
    <View style={{ gap: 16 }}>
      {ast.blocks.map((b, i) => (
        <Fragment key={i}>
          <Block block={b} />
        </Fragment>
      ))}
    </View>
  );
}

const mono = Platform.select({ ios: 'Menlo', default: 'monospace' });
const styles = StyleSheet.create({
  h1: { fontFamily: fonts.brand, fontSize: 28, lineHeight: 34, letterSpacing: -0.9, marginTop: 8 },
  h2: { fontFamily: fonts.uiBold, fontSize: 22, lineHeight: 28, letterSpacing: -0.4, marginTop: 8 },
  h3: { fontFamily: fonts.uiBold, fontSize: 18, lineHeight: 24, marginTop: 4 },
  p: { fontFamily: fonts.text, fontSize: 19, lineHeight: 31 },
  quote: { borderLeftWidth: 3, paddingLeft: 14 },
  quoteText: { fontFamily: fonts.textItalic },
  li: { flexDirection: 'row' },
  code: { borderWidth: 1, borderRadius: 6, padding: 12 },
  codeText: { fontFamily: mono, fontSize: 13.5, lineHeight: 20 },
  inlineCode: { fontFamily: mono, fontSize: 15 },
  caption: { fontFamily: fonts.ui, fontSize: 12.5, textAlign: 'center' },
  hr: { height: 1, marginVertical: 8 },
});
