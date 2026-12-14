import { createContext, useContext } from 'react';
import { StyleSheet, type TextStyle } from 'react-native';

/** Same tokens as the PWA's styles.css; the `*Bg` tints are the precomputed `color-mix` values. */
export const PALETTE = {
  day: {
    bg: '#ffffff',
    surface: '#f1f3f6',
    border: '#b8c0cc',
    text: '#0b0f14',
    text2: '#3d4654',
    primary: '#0052cc',
    onPrimary: '#ffffff',
    onSolid: '#ffffff',
    success: '#0a7a3b',
    danger: '#c21f1f',
    warning: '#9a5200',
    track: '#dde2e8',
    successBg: '#e2efe7',
    dangerBg: '#f9e9e9',
    warningBg: '#f3eae0',
  },
  night: {
    bg: '#0b0f14',
    surface: '#161c24',
    border: '#2e3845',
    text: '#f2f5f8',
    text2: '#a9b4c2',
    primary: '#5aa2ff',
    onPrimary: '#0b0f14',
    onSolid: '#0b0f14',
    success: '#3dd68c',
    danger: '#ff6b5e',
    warning: '#ffb547',
    track: '#252e3a',
    successBg: '#122b25',
    dangerBg: '#2d1c1e',
    warningBg: '#2d261b',
  },
};

export type Colors = (typeof PALETTE)['day'];

export const PAD = 16;
export const R_CARD = 16;
export const R_BTN = 14;
export const TAP = 56;
export const TABBAR_H = 72;

export function fontSizes(scale: number) {
  return {
    display: 56 * scale,
    h1: 32 * scale,
    h2: 24 * scale,
    body: 20 * scale,
    label: 20 * scale,
    caption: 16 * scale,
    btnXl: 22 * scale,
  };
}
export type FontSizes = ReturnType<typeof fontSizes>;

export const tabular: TextStyle = { fontVariant: ['tabular-nums'] };

export function makeStyles(c: Colors, fs: FontSizes) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: c.bg },
    text: { color: c.text, fontSize: fs.body, lineHeight: fs.body * 1.4 },
    h1: { color: c.text, fontSize: fs.h1, fontWeight: '700', lineHeight: fs.h1 * 1.2 },
    h2: { color: c.text, fontSize: fs.h2, fontWeight: '700', lineHeight: fs.h2 * 1.25 },
    label: { color: c.text, fontSize: fs.label, fontWeight: '600' },
    caption: { color: c.text, fontSize: fs.caption },
    captionStrong: { fontSize: fs.caption, fontWeight: '700', letterSpacing: 0.6, color: c.text2 },
    text2: { color: c.text2 },
    screen: { padding: PAD, gap: 16 },
    screenCenter: { flexGrow: 1, justifyContent: 'center' },
    empty: { alignItems: 'center', gap: 16 },
    center: { textAlign: 'center' },
    card: {
      gap: 12,
      padding: PAD,
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.border,
      borderRadius: R_CARD,
    },
    rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
    row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    tile: {
      flexGrow: 1,
      flexBasis: 140,
      gap: 4,
      padding: PAD,
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.border,
      borderRadius: R_CARD,
    },
    tileValue: { color: c.text, fontSize: fs.h1, fontWeight: '700', lineHeight: fs.h1 * 1.1 },
    tileValueSm: { fontSize: fs.h2, lineHeight: fs.h2 * 1.2 },
    tileLabel: { fontSize: fs.caption, color: c.text2 },
    display: { color: c.text, fontSize: fs.display, fontWeight: '800', lineHeight: fs.display * 1.05 },
    displayUnit: { fontSize: fs.h2, fontWeight: '600', color: c.text2 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    badge: {
      minWidth: 44,
      height: 44,
      paddingHorizontal: 8,
      borderRadius: 12,
      backgroundColor: c.text,
      alignItems: 'center',
      justifyContent: 'center',
    },
    badgeText: { color: c.bg, fontSize: fs.h2, fontWeight: '800' },
    badgeSmall: { minWidth: 32, height: 32, borderRadius: 8 },
    badgeSmallText: { fontSize: fs.caption },
    alert: {
      paddingVertical: 12,
      paddingHorizontal: PAD,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: c.border,
      backgroundColor: c.surface,
    },
    alertDanger: { borderColor: c.danger, backgroundColor: c.dangerBg },
    input: {
      minHeight: TAP,
      padding: 12,
      borderWidth: 2,
      borderColor: c.border,
      borderRadius: 12,
      backgroundColor: c.bg,
      color: c.text,
      fontSize: fs.body,
    },
    segmented: {
      flexDirection: 'row',
      padding: 4,
      gap: 4,
      borderRadius: R_BTN,
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.border,
    },
    segBtn: { flexGrow: 1, flexBasis: 0, minHeight: 48, paddingHorizontal: 12, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
    segBtnOn: { backgroundColor: c.bg, borderWidth: 2, borderColor: c.primary },
    segText: { fontSize: fs.label, fontWeight: '600', color: c.text2 },
    segTextOn: { color: c.text },
  });
}
export type Styles = ReturnType<typeof makeStyles>;

export interface Theme {
  c: Colors;
  fs: FontSizes;
  s: Styles;
  night: boolean;
  leftHanded: boolean;
}

const dayFs = fontSizes(1);
export const ThemeContext = createContext<Theme>({
  c: PALETTE.day,
  fs: dayFs,
  s: makeStyles(PALETTE.day, dayFs),
  night: false,
  leftHanded: false,
});

export const useTheme = () => useContext(ThemeContext);
