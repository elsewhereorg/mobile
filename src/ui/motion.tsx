/**
 * The app's motion vocabulary. Kept deliberately small: feedback on touch, and fades where content
 * would otherwise pop in. Nothing that is read or scrolled all day (feeds, lists, tabs) moves for style.
 */
import type { ImageTransition } from 'expo-image';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, type LayoutChangeEvent, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

/** Strong ease-out: quick to respond, gentle to settle. Used for every UI transition. */
export const easeOut = Easing.bezier(0.23, 1, 0.32, 1);

export const durations = {
  /** Finger down: the interface answers at once. */
  pressIn: 100,
  /** Finger up: a touch slower, so the release reads as a settle rather than a snap. */
  pressOut: 160,
  /** Content replacing content (loading → loaded, one view → another). */
  fade: 200,
  /** How long a spinner waits before showing, so quick loads never flash one. */
  spinnerDelay: 150,
  /** A selection marker moving to its new place (tab underline). */
  move: 240,
  /** Colour-only changes (chip selected / not). */
  color: 150,
} as const;

/** Plain `ease`, for colour changes: nothing moves, so it needs no strong curve. */
export const ease = Easing.ease;

/** Fade for content that replaces a loading state or another view. Skipped when the system asks for reduced motion. */
export const fadeIn = FadeIn.duration(durations.fade).easing(easeOut);
/** The same fade, held back briefly: for spinners and other "still working" states. */
export const delayedFadeIn = FadeIn.duration(durations.fade).delay(durations.spinnerDelay).easing(easeOut);

/** A new chat message: rises 8px as it fades in, from where the composer is. */
export const messageIn = FadeInDown.duration(durations.fade).easing(easeOut).withInitialValues({ opacity: 0, transform: [{ translateY: 8 }] });

/**
 * Remote images dissolve in as they arrive instead of popping. Cache hits (scrolling back, revisiting)
 * show at once, so lists never shimmer.
 */
export const imageFade: ImageTransition = { duration: durations.fade, effect: 'cross-dissolve', skipOnCacheHit: 'all' };

/**
 * An underline that slides to the selected tab, showing where the selection went.
 * Give each tab `onLayout={layoutFor(value)}` (tabs must be direct children of the row), and render
 * `<Animated.View style={[base, style]} />` in the row: `base` positions a 1px-wide bar that is
 * stretched with scaleX, so only transforms animate. The first placement is instant.
 */
export function useSlidingIndicator<T extends string>(value: T) {
  const layouts = useRef(new Map<T, { x: number; width: number }>());
  const x = useSharedValue(0);
  const width = useSharedValue(0);
  const shown = useSharedValue(0);
  const placed = useRef(false);
  const reduce = useReducedMotion();

  const place = useCallback(
    (target: T) => {
      const l = layouts.current.get(target);
      if (!l) return;
      if (placed.current && !reduce) {
        const timing = { duration: durations.move, easing: easeOut };
        x.set(withTiming(l.x, timing));
        width.set(withTiming(l.width, timing));
      } else {
        x.set(l.x);
        width.set(l.width);
      }
      placed.current = true;
      shown.set(1);
    },
    [reduce, x, width, shown],
  );

  useEffect(() => place(value), [value, place]);

  const layoutFor = useCallback(
    (tab: T) => (e: LayoutChangeEvent) => {
      const { x: left, width: w } = e.nativeEvent.layout;
      layouts.current.set(tab, { x: left, width: w });
      if (tab === value) place(tab);
    },
    [value, place],
  );

  const style = useAnimatedStyle(() => ({
    opacity: shown.value,
    transform: [{ translateX: x.value }, { scaleX: width.value }],
  }));
  return { layoutFor, style, base: indicatorBase };
}

const indicatorBase: ViewStyle = { position: 'absolute', left: 0, bottom: -1, width: 1, height: 2, transformOrigin: 'left' };

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type PressableScaleProps = Omit<PressableProps, 'style'> & {
  /** A function receives `pressed`, like Pressable's own style prop. */
  style?: StyleProp<ViewStyle> | ((state: { pressed: boolean }) => StyleProp<ViewStyle>);
  /** How far it shrinks while held. Small targets can go a little further than wide buttons. */
  scaleTo?: number;
  children?: ReactNode;
};

/**
 * A Pressable that shrinks slightly while held: touch feedback without a colour flash.
 * Uses timing (not keyframes), so a quick tap-tap retargets instead of restarting.
 * With reduced motion it dims instead of scaling.
 */
export function PressableScale({ scaleTo = 0.97, style, onPressIn, onPressOut, disabled, ...rest }: PressableScaleProps) {
  const reduce = useReducedMotion();
  const progress = useSharedValue(0);
  const [pressed, setPressed] = useState(false);
  const animated = useAnimatedStyle(() =>
    reduce ? { opacity: 1 - progress.value * 0.3 } : { transform: [{ scale: 1 - progress.value * (1 - scaleTo) }] },
  );
  const resolved = typeof style === 'function' ? style({ pressed }) : style;
  return (
    <AnimatedPressable
      disabled={disabled}
      onPressIn={(e) => {
        if (typeof style === 'function') setPressed(true);
        progress.set(withTiming(1, { duration: durations.pressIn, easing: easeOut }));
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        if (typeof style === 'function') setPressed(false);
        progress.set(withTiming(0, { duration: durations.pressOut, easing: easeOut }));
        onPressOut?.(e);
      }}
      style={[resolved, animated]}
      {...rest}
    />
  );
}
