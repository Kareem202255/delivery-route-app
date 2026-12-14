import type { ReactNode } from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { useTheme } from '../theme';

export type IconProps = { size?: number; color?: string };

function Icon({ size = 28, color, strokeWidth = 2.25, children }: IconProps & { strokeWidth?: number; children: ReactNode }) {
  const { c } = useTheme();
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color ?? c.text}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </Svg>
  );
}

export const IconToday = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />
  </Icon>
);
export const IconList = (p: IconProps) => (
  <Icon {...p}>
    <Rect x="3" y="4" width="5" height="5" rx="1" />
    <Rect x="3" y="15" width="5" height="5" rx="1" />
    <Path d="M11 6.5h10M11 17.5h10" />
  </Icon>
);
export const IconStats = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
  </Icon>
);
export const IconSettings = (p: IconProps) => (
  <Icon {...p}>
    <Circle cx="12" cy="12" r="3" />
    <Path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
  </Icon>
);
export const IconNav = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M3 11l19-9-9 19-2-8z" />
  </Icon>
);
export const IconCheck = (p: IconProps) => (
  <Icon {...p} strokeWidth={3}>
    <Path d="M5 12.5l4.5 4.5L19 7.5" />
  </Icon>
);
export const IconX = (p: IconProps) => (
  <Icon {...p} strokeWidth={3}>
    <Path d="M6 6l12 12M18 6L6 18" />
  </Icon>
);
export const IconMinus = (p: IconProps) => (
  <Icon {...p} strokeWidth={3}>
    <Path d="M6 12h12" />
  </Icon>
);
export const IconPlus = (p: IconProps) => (
  <Icon {...p} strokeWidth={3}>
    <Path d="M12 5v14M5 12h14" />
  </Icon>
);
export const IconChevronDown = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M6 9l6 6 6-6" />
  </Icon>
);
export const IconChevronUp = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M6 15l6-6 6 6" />
  </Icon>
);
export const IconChevronRight = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M9 6l6 6-6 6" />
  </Icon>
);
export const IconBack = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M15 18l-6-6 6-6" />
  </Icon>
);
export const IconCopy = (p: IconProps) => (
  <Icon {...p}>
    <Rect x="9" y="9" width="12" height="12" rx="2" />
    <Path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" />
  </Icon>
);
export const IconPhone = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z" />
  </Icon>
);
export const IconBox = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M21 8l-9-5-9 5v8l9 5 9-5z" />
    <Path d="M3 8l9 5 9-5M12 13v8" />
  </Icon>
);
export const IconPaste = (p: IconProps) => (
  <Icon {...p}>
    <Rect x="5" y="4" width="14" height="17" rx="2" />
    <Path d="M9 4V3h6v1M9 10h6M9 14h6M9 18h3" />
  </Icon>
);
export const IconFile = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z" />
    <Path d="M14 3v5h5M9 13h6M9 17h6" />
  </Icon>
);
export const IconCamera = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M3 8a2 2 0 0 1 2-2h2l2-2h6l2 2h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
    <Circle cx="12" cy="13" r="4" />
  </Icon>
);
export const IconImage = (p: IconProps) => (
  <Icon {...p}>
    <Rect x="3" y="4" width="18" height="16" rx="2" />
    <Circle cx="9" cy="10" r="2" />
    <Path d="M21 16l-5-5-9 9" />
  </Icon>
);
export const IconEdit = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M4 20h4L19 9l-4-4L4 16z" />
    <Path d="M13.5 6.5l4 4" />
  </Icon>
);
export const IconPin = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12z" />
    <Circle cx="12" cy="9" r="2.5" />
  </Icon>
);
export const IconTrash = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
  </Icon>
);
export const IconWarn = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M12 3l10 18H2z" />
    <Path d="M12 10v5M12 18v.5" />
  </Icon>
);
export const IconOffline = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M2 2l20 20M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 5.2-2.8M19 13a10 10 0 0 0-2.1-1.6M2 8.8a15 15 0 0 1 4.2-2.6M22 8.8A15 15 0 0 0 10.7 5M12 20h.01" />
  </Icon>
);
