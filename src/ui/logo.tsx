import Svg, { Path } from 'react-native-svg';

import { usePalette } from './theme';

/**
 * The Elsewhere mark (traced from elsewhere-logo.png; the viewBox is cropped to the mark).
 * Drawn in the theme's text colour so it reads on both light and dark backgrounds.
 */
const VIEW = { x: 303, y: 362, width: 1268, height: 1209 };

export function Logo({ size = 64, color }: { size?: number; color?: string }) {
  const p = usePalette();
  const fill = color ?? p.text;
  return (
    <Svg
      width={size}
      height={(size * VIEW.height) / VIEW.width}
      viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.width} ${VIEW.height}`}
      accessibilityRole="image"
      accessibilityLabel="Elsewhere"
    >
      <Path
        fill={fill}
        d="M366 362H665V483H424V906H1148V1027H424V1450H1207V1207H1328V1508A63 63 0 0 1 1265 1571H366A63 63 0 0 1 303 1508V425A63 63 0 0 1 366 362Z"
      />
      <Path fill={fill} d="M1270 363H1571V484H1328V725H1207V426A63 63 0 0 1 1270 363Z" />
    </Svg>
  );
}
