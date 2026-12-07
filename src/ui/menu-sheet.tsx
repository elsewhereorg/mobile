import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from './icons';
import { fonts, usePalette } from './theme';

export interface MenuItem {
  label: string;
  icon?: IconName;
  destructive?: boolean;
  onPress: () => void;
}

/**
 * A short list of actions in a bottom sheet (the web's "…" menus). Works the same on iOS and
 * Android, unlike Alert, which Android caps at three buttons.
 */
export function MenuSheet({ visible, title, items, onClose }: { visible: boolean; title?: string; items: MenuItem[]; onClose: () => void }) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close menu" accessibilityRole="button" />
      <View style={[styles.sheet, { backgroundColor: p.surfaceRaised, borderColor: p.border, paddingBottom: Math.max(insets.bottom, 12) }]}>
        {title ? (
          <Text style={[styles.title, { color: p.textTertiary }]} numberOfLines={1}>
            {title}
          </Text>
        ) : null}
        {items.map((item) => (
          <Pressable
            key={item.label}
            accessibilityRole="button"
            onPress={() => {
              onClose();
              item.onPress();
            }}
            style={({ pressed }) => [styles.row, pressed && { backgroundColor: p.surfaceSoft }]}
          >
            {item.icon ? <Icon name={item.icon} size={19} color={item.destructive ? p.danger : p.textSecondary} /> : null}
            <Text style={[styles.label, { color: item.destructive ? p.danger : p.text }]}>{item.label}</Text>
          </Pressable>
        ))}
        <Pressable accessibilityRole="button" onPress={onClose} style={({ pressed }) => [styles.row, styles.cancel, { borderTopColor: p.border }, pressed && { backgroundColor: p.surfaceSoft }]}>
          <Text style={[styles.label, { color: p.textSecondary }]}>Cancel</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopLeftRadius: 18, borderTopRightRadius: 18, borderWidth: StyleSheet.hairlineWidth, paddingTop: 8 },
  title: { fontFamily: fonts.uiSemiBold, fontSize: 12, paddingHorizontal: 22, paddingVertical: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 52, paddingHorizontal: 22 },
  label: { fontFamily: fonts.uiMedium, fontSize: 16 },
  cancel: { marginTop: 4, borderTopWidth: StyleSheet.hairlineWidth },
});
