/**
 * The web app's icon set (src/components/icons.tsx), same 24×24 drawings,
 * rendered with react-native-svg. Stroke icons, round caps and joins, 1.8 default.
 */
import type { ReactNode } from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

export type IconName =
  | 'bell'
  | 'bookmark'
  | 'check'
  | 'chevron-right'
  | 'globe'
  | 'hash'
  | 'heart'
  | 'home'
  | 'image'
  | 'message-circle'
  | 'message-square'
  | 'more'
  | 'plus'
  | 'search'
  | 'camera'
  | 'check-circle'
  | 'chevron-down'
  | 'chevron-left'
  | 'chevron-up'
  | 'compass'
  | 'edit'
  | 'feather'
  | 'layers'
  | 'log-out'
  | 'reply'
  | 'send'
  | 'trash'
  | 'users'
  | 'video'
  | 'volume'
  | 'volume-x'
  | 'x'
  | 'repeat'
  | 'flag'
  | 'calendar'
  | 'slash'
  | 'pin';

const drawings: Record<IconName, ReactNode> = {
  repeat: (
    <>
      <Path d="m17 2 4 4-4 4" />
      <Path d="M3 11V9a3 3 0 0 1 3-3h15" />
      <Path d="m7 22-4-4 4-4" />
      <Path d="M21 13v2a3 3 0 0 1-3 3H3" />
    </>
  ),
  flag: (
    <>
      <Path d="M5 21V4" />
      <Path d="M5 4h11l-2 4 2 4H5" />
    </>
  ),
  calendar: (
    <>
      <Path d="M4 6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z" />
      <Path d="M4 10h16M8 3v4M16 3v4" />
    </>
  ),
  slash: (
    <>
      <Path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z" />
      <Path d="m5.6 5.6 12.8 12.8" />
    </>
  ),
  pin: (
    <>
      <Path d="M9 4h6l-1 6 3 3H7l3-3z" />
      <Path d="M12 13v8" />
    </>
  ),
  bell: (
    <>
      <Path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
      <Path d="M10 21h4" />
    </>
  ),
  bookmark: <Path d="M6 3.5h12v17l-6-4-6 4z" />,
  check: <Path d="m4 12 5 5L20 6" />,
  'chevron-right': <Path d="m9 6 6 6-6 6" />,
  globe: (
    <>
      <Circle cx="12" cy="12" r="9" />
      <Path d="M3.5 12h17M12 3c2.4 2.5 3.5 5.5 3.5 9S14.4 18.5 12 21c-2.4-2.5-3.5-5.5-3.5-9S9.6 5.5 12 3Z" />
    </>
  ),
  hash: <Path d="M9 3 7 21M17 3l-2 18M4 9h17M3 15h17" />,
  heart: <Path d="M20.5 8.8c0 4.3-8.5 10-8.5 10s-8.5-5.7-8.5-10A4.6 4.6 0 0 1 12 6.4a4.6 4.6 0 0 1 8.5 2.4Z" />,
  home: <Path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z" />,
  image: (
    <>
      <Rect x="3" y="4" width="18" height="16" rx="2" />
      <Circle cx="8.5" cy="9" r="1.5" />
      <Path d="m21 15-5-5L5 20" />
    </>
  ),
  'message-circle': <Path d="M20.5 11.5a8.5 8.5 0 0 1-12.8 7.3L3 20l1.2-4.4a8.5 8.5 0 1 1 16.3-4.1Z" />,
  'message-square': (
    <>
      <Path d="M4 4h16v13H9l-5 4z" />
      <Path d="M8 9h8M8 13h5" />
    </>
  ),
  more: (
    <>
      <Circle cx="5" cy="12" r="1" />
      <Circle cx="12" cy="12" r="1" />
      <Circle cx="19" cy="12" r="1" />
    </>
  ),
  plus: <Path d="M12 5v14M5 12h14" />,
  search: (
    <>
      <Circle cx="10.8" cy="10.8" r="6.8" />
      <Path d="m16 16 5 5" />
    </>
  ),
  camera: (
    <>
      <Path d="M4 7h3l2-3h6l2 3h3a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Z" />
      <Circle cx="12" cy="13" r="3.5" />
    </>
  ),
  'check-circle': (
    <>
      <Circle cx="12" cy="12" r="9" />
      <Path d="m8 12 3 3 5-6" />
    </>
  ),
  'chevron-down': <Path d="m6 9 6 6 6-6" />,
  'chevron-left': <Path d="m15 6-6 6 6 6" />,
  'chevron-up': <Path d="m6 15 6-6 6 6" />,
  compass: (
    <>
      <Circle cx="12" cy="12" r="9" />
      <Path d="m15.5 8.5-2 5-5 2 2-5z" />
    </>
  ),
  edit: <Path d="M4 20h4L19 9a2.1 2.1 0 0 0-4-4L4 16zM13.5 6.5l4 4" />,
  feather: <Path d="M20 4c-6 0-11 4-12 11l-3 5M8 15h6c3-1 5-4 6-11M10 11h6" />,
  layers: (
    <>
      <Path d="m12 3 9 5-9 5-9-5z" />
      <Path d="m3 13 9 5 9-5" />
    </>
  ),
  'log-out': <Path d="M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h5M15 8l4 4-4 4M19 12H9" />,
  reply: <Path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 6 6v5" />,
  send: <Path d="M21 3 10 14M21 3l-7 18-4-7-7-4z" />,
  trash: <Path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />,
  users: (
    <>
      <Circle cx="9" cy="8" r="3.5" />
      <Path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6" />
    </>
  ),
  video: (
    <>
      <Rect x="3" y="6" width="13" height="12" rx="2" />
      <Path d="m16 10 5-3v10l-5-3" />
    </>
  ),
  volume: <Path d="M4 9h4l5-4v14l-5-4H4zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />,
  'volume-x': <Path d="M4 9h4l5-4v14l-5-4H4zM17 9l5 6M22 9l-5 6" />,
  x: <Path d="M6 6l12 12M18 6 6 18" />,
};

export interface IconProps {
  name: IconName;
  size?: number;
  color: string;
  strokeWidth?: number;
  /** Web passes fill="currentColor" for active hearts/bookmarks. */
  filled?: boolean;
}

export function Icon({ name, size = 24, color, strokeWidth = 1.8, filled = false }: IconProps) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? color : 'none'}
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {drawings[name]}
    </Svg>
  );
}
