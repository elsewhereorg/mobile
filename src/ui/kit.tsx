/**
 * Shared building blocks in the web app's visual language: brand page titles,
 * underline tabs, pill buttons, quiet inputs and list rows.
 */
import * as Haptics from 'expo-haptics';
import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useColorScheme,
  type ScrollViewProps,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from './icons';
import Animated, { interpolateColor, useAnimatedStyle, useDerivedValue, withTiming } from 'react-native-reanimated';

import { durations, ease, fadeIn, PressableScale, useSlidingIndicator } from './motion';
import { fonts, layout, usePalette } from './theme';

/** Top padding for tab roots that draw their own title (no native header). */
export function useTabTopInset(): number {
  const insets = useSafeAreaInsets();
  return Platform.OS === 'ios' ? 0 : insets.top;
}

export function PageTitle({ title, right, subtitle }: { title: string; right?: ReactNode; subtitle?: string }) {
  const p = usePalette();
  return (
    <View style={styles.titleRow}>
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={[styles.title, { color: p.text }]} accessibilityRole="header">
          {title}
        </Text>
        {subtitle ? <Text style={[styles.subtitle, { color: p.textSecondary }]}>{subtitle}</Text> : null}
      </View>
      {right ? <View style={styles.titleActions}>{right}</View> : null}
    </View>
  );
}

/** Web `.home-timeline-tabs`: text tabs with a 2px underline on the selected one. */
export function Tabs<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const p = usePalette();
  const indicator = useSlidingIndicator(value);
  return (
    <View style={[styles.tabs, { borderBottomColor: p.border }]} accessibilityRole="tablist">
      {options.map((tab) => {
        const selected = tab.value === value;
        return (
          <Pressable
            key={tab.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => {
              if (selected) return;
              void Haptics.selectionAsync();
              onChange(tab.value);
            }}
            onLayout={indicator.layoutFor(tab.value)}
            style={styles.tab}
          >
            <Text
              style={[
                styles.tabLabel,
                selected ? { color: p.text, fontFamily: fonts.uiBold } : { color: p.textTertiary, fontFamily: fonts.uiSemiBold },
              ]}
            >
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
      <Animated.View pointerEvents="none" style={[indicator.base, { backgroundColor: p.text }, indicator.style]} />
    </View>
  );
}

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

export function Button({
  label,
  onPress,
  variant = 'secondary',
  icon,
  disabled,
  loading,
  small,
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  icon?: IconName;
  disabled?: boolean;
  loading?: boolean;
  small?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const p = usePalette();
  const colors: Record<ButtonVariant, { bg: string; fg: string; border: string }> = {
    primary: { bg: p.text, fg: p.background, border: p.text },
    secondary: { bg: 'transparent', fg: p.text, border: p.borderStrong },
    ghost: { bg: 'transparent', fg: p.textSecondary, border: 'transparent' },
    danger: { bg: 'transparent', fg: p.danger, border: p.danger },
  };
  const c = colors[variant];
  const inactive = disabled || loading;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      disabled={inactive}
      onPress={onPress}
      style={[styles.button, small && styles.buttonSmall, { backgroundColor: c.bg, borderColor: c.border }, inactive && { opacity: 0.45 }, style]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={c.fg} />
      ) : icon ? (
        <Icon name={icon} size={small ? 15 : 17} color={c.fg} />
      ) : null}
      <Text style={[styles.buttonLabel, small && { fontSize: 13 }, { color: c.fg }]}>{label}</Text>
    </PressableScale>
  );
}

/**
 * A form sheet's main action, repeated in the page on Android. Android form sheets have no
 * header bar (react-native-screens builds none for them), so a `headerRight` button never shows.
 * iOS keeps the header button and renders nothing here.
 */
export function SheetAction(props: Parameters<typeof Button>[0]) {
  if (Platform.OS !== 'android') return null;
  return <Button {...props} />;
}

export function IconButton({
  icon,
  label,
  onPress,
  color,
  size = 22,
  filled,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  color?: string;
  size?: number;
  filled?: boolean;
}) {
  const p = usePalette();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      onPress={onPress}
      scaleTo={0.9}
      style={({ pressed }) => [styles.iconButton, pressed && { backgroundColor: p.surfaceSoft }]}
    >
      <Icon name={icon} size={size} color={color ?? p.text} filled={filled} />
    </PressableScale>
  );
}

export function Field({
  label,
  hint,
  style,
  ...input
}: TextInputProps & { label?: string; hint?: string }) {
  const p = usePalette();
  const scheme = useColorScheme();
  return (
    <View style={styles.field}>
      {label ? <Text style={[styles.fieldLabel, { color: p.textSecondary }]}>{label}</Text> : null}
      <TextInput
        placeholderTextColor={p.textTertiary}
        selectionColor={p.accentStrong}
        keyboardAppearance={scheme === 'light' ? 'light' : 'dark'}
        {...input}
        style={[
          styles.input,
          input.multiline && styles.inputMultiline,
          { color: p.text, borderColor: p.border, backgroundColor: p.surface },
          style,
        ]}
      />
      {hint ? <Text style={[styles.hint, { color: p.textTertiary }]}>{hint}</Text> : null}
    </View>
  );
}

export function SearchField({
  value,
  onChangeText,
  placeholder,
  onSubmitEditing,
  autoFocus,
}: {
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
  onSubmitEditing?: () => void;
  autoFocus?: boolean;
}) {
  const p = usePalette();
  return (
    <View style={[styles.search, { backgroundColor: p.surface, borderColor: p.border }]}>
      <Icon name="search" size={17} color={p.textTertiary} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={p.textTertiary}
        selectionColor={p.accentStrong}
        returnKeyType="search"
        autoCapitalize="none"
        autoCorrect={false}
        autoFocus={autoFocus}
        clearButtonMode="while-editing"
        onSubmitEditing={onSubmitEditing}
        style={[styles.searchInput, { color: p.text }]}
        accessibilityLabel={placeholder}
      />
    </View>
  );
}

export function ListRow({
  title,
  subtitle,
  left,
  right,
  onPress,
  last,
}: {
  title: string;
  subtitle?: string | null;
  left?: ReactNode;
  right?: ReactNode;
  onPress?: () => void;
  last?: boolean;
}) {
  const p = usePalette();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      style={({ pressed }) => [
        styles.row,
        !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: p.border },
        pressed && { backgroundColor: p.surfaceSoft },
      ]}
    >
      {left}
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={[styles.rowTitle, { color: p.text }]} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[styles.rowSubtitle, { color: p.textTertiary }]} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right ?? (onPress ? <Icon name="chevron-right" size={18} color={p.textTertiary} /> : null)}
    </Pressable>
  );
}

export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  const p = usePalette();
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <Text style={[styles.sectionTitle, { color: p.text }]} accessibilityRole="header">
          {title}
        </Text>
        {action}
      </View>
      {children}
    </View>
  );
}

/** Selecting a chip blends its colours rather than flipping them. */
export function Chip({ label, selected, onPress }: { label: string; selected?: boolean; onPress?: () => void }) {
  const p = usePalette();
  const on = useDerivedValue(() => withTiming(selected ? 1 : 0, { duration: durations.color, easing: ease }), [selected]);
  const box = useAnimatedStyle(() => ({
    borderColor: interpolateColor(on.value, [0, 1], [p.border, p.accentStrong]),
    backgroundColor: interpolateColor(on.value, [0, 1], ['transparent', p.accentSoft]),
  }));
  const text = useAnimatedStyle(() => ({ color: interpolateColor(on.value, [0, 1], [p.textSecondary, p.text]) }));
  return (
    <PressableScale
      onPress={onPress}
      disabled={!onPress}
      scaleTo={0.95}
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityState={{ selected: !!selected }}
    >
      <Animated.View style={[styles.chip, box]}>
        <Animated.Text style={[styles.chipLabel, text]}>{label}</Animated.Text>
      </Animated.View>
    </PressableScale>
  );
}

export function ErrorNote({ error }: { error: unknown }) {
  const p = usePalette();
  if (!error) return null;
  const message = error instanceof Error ? error.message : String(error);
  return (
    <Animated.Text entering={fadeIn} style={[styles.error, { color: p.danger }]}>
      {message}
    </Animated.Text>
  );
}

/** A padded, keyboard-friendly scroll page for forms and detail screens. */
export function Page({ children, style, ...rest }: ScrollViewProps & { children: ReactNode }) {
  const p = usePalette();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: p.background }}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      automaticallyAdjustKeyboardInsets
      {...rest}
      contentContainerStyle={[styles.page, style]}
    >
      {children}
    </ScrollView>
  );
}

export const kitStyles = StyleSheet.create({
  meta: { fontFamily: fonts.ui, fontSize: 12, lineHeight: 16 },
  body: { fontFamily: fonts.text, fontSize: 16, lineHeight: 24.8 },
  heading: { fontFamily: fonts.uiBold, fontSize: 18, lineHeight: 24, letterSpacing: -0.2 },
});

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, paddingTop: 20, paddingBottom: 8 },
  title: { fontFamily: fonts.brand, fontSize: 32, lineHeight: 36, letterSpacing: -1.44 },
  subtitle: { fontFamily: fonts.text, fontSize: 15, lineHeight: 22 },
  titleActions: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingBottom: 2 },
  tabs: { flexDirection: 'row', gap: 24, borderBottomWidth: 1 },
  tab: { minHeight: 42, justifyContent: 'center' },
  tabLabel: { fontSize: 14, lineHeight: 21 },
  button: {
    minHeight: 38,
    paddingHorizontal: 16,
    borderRadius: 19,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  buttonSmall: { minHeight: 32, paddingHorizontal: 12, borderRadius: 16 },
  buttonLabel: { fontFamily: fonts.uiSemiBold, fontSize: 14 },
  iconButton: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  field: { gap: 6 },
  fieldLabel: { fontFamily: fonts.uiSemiBold, fontSize: 13 },
  input: {
    fontFamily: fonts.ui,
    fontSize: 16,
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderRadius: 8,
  },
  inputMultiline: { minHeight: 110, textAlignVertical: 'top', lineHeight: 22 },
  hint: { fontFamily: fonts.ui, fontSize: 12 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 42,
    paddingHorizontal: 12,
    borderRadius: 21,
    borderWidth: 1,
  },
  searchInput: { flex: 1, fontFamily: fonts.ui, fontSize: 15, paddingVertical: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  rowTitle: { fontFamily: fonts.uiSemiBold, fontSize: 15 },
  rowSubtitle: { fontFamily: fonts.ui, fontSize: 13, lineHeight: 18 },
  section: { gap: 6, marginTop: 22 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { fontFamily: fonts.brand, fontSize: 19, letterSpacing: -0.5 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, borderWidth: 1 },
  chipLabel: { fontFamily: fonts.uiMedium, fontSize: 13 },
  error: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 20 },
  page: { paddingHorizontal: layout.pageGutter, paddingBottom: 48, gap: 16 },
});
