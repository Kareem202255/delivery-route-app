import type { ComponentType, ReactNode } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  Switch,
  Text,
  View,
  type StyleProp,
  type TextProps,
  type ViewStyle,
} from 'react-native';
import { PAD, R_BTN, TAP, tabular, useTheme } from '../theme';
import type { IconProps } from './Icons';

export function T({ style, tab, ...rest }: TextProps & { tab?: boolean }) {
  const { s } = useTheme();
  return <Text {...rest} style={[s.text, tab && tabular, style]} />;
}

export type BtnVariant = 'primary' | 'success' | 'danger' | 'dangerOutline' | 'secondary' | 'ghost';

export function Btn({
  title,
  onPress,
  variant = 'secondary',
  size,
  block,
  left,
  disabled,
  Icon,
  style,
  accessibilityLabel,
}: {
  title: string;
  onPress: () => void;
  variant?: BtnVariant;
  size?: 'lg' | 'xl';
  block?: boolean;
  left?: boolean;
  disabled?: boolean;
  Icon?: ComponentType<IconProps>;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  const { c, fs } = useTheme();
  const bg: Record<BtnVariant, string> = {
    primary: c.primary,
    success: c.success,
    danger: c.danger,
    dangerOutline: c.bg,
    secondary: c.surface,
    ghost: 'transparent',
  };
  const fg: Record<BtnVariant, string> = {
    primary: c.onPrimary,
    success: c.onSolid,
    danger: c.onSolid,
    dangerOutline: c.danger,
    secondary: c.text,
    ghost: c.primary,
  };
  const border: Record<BtnVariant, string> = {
    primary: 'transparent',
    success: 'transparent',
    danger: 'transparent',
    dangerOutline: c.danger,
    secondary: c.border,
    ghost: 'transparent',
  };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: left ? 'flex-start' : 'center',
          gap: 8,
          minHeight: size === 'xl' ? 72 : size === 'lg' ? 64 : TAP,
          paddingVertical: 8,
          paddingHorizontal: 20,
          borderRadius: R_BTN,
          borderWidth: 2,
          borderColor: border[variant],
          backgroundColor: bg[variant],
          opacity: disabled ? 0.45 : 1,
          transform: [{ scale: pressed && !disabled ? 0.98 : 1 }],
        },
        block && { alignSelf: 'stretch' },
        size === 'lg' && { flex: 1 },
        style,
      ]}
    >
      {Icon && <Icon color={fg[variant]} />}
      <Text style={{ color: fg[variant], fontSize: size === 'xl' ? fs.btnXl : fs.label, fontWeight: '600', textAlign: 'center' }}>
        {title}
      </Text>
    </Pressable>
  );
}

/** Two-button row: `actions` puts the primary (first) button on the thumb side; `nav` keeps Back on the other side. */
export function BtnRow({ kind, children }: { kind?: 'actions' | 'nav'; children: ReactNode }) {
  const { leftHanded } = useTheme();
  const reverse = (kind === 'actions' && !leftHanded) || (kind === 'nav' && leftHanded);
  return <View style={{ flexDirection: reverse ? 'row-reverse' : 'row', gap: 8 }}>{children}</View>;
}

export function IconBtn({
  Icon,
  onPress,
  label,
  danger,
  size,
}: {
  Icon: ComponentType<IconProps>;
  onPress: () => void;
  label: string;
  danger?: boolean;
  size?: number;
}) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={4}
      style={{ minWidth: TAP, minHeight: TAP, borderRadius: R_BTN, alignItems: 'center', justifyContent: 'center' }}
    >
      <Icon color={danger ? c.danger : c.text} size={size} />
    </Pressable>
  );
}

export type Tone = 'success' | 'danger' | 'warning';

export function Chip({ tone, children, Icon }: { tone?: Tone; children: ReactNode; Icon?: ComponentType<IconProps> }) {
  const { c, fs } = useTheme();
  const color = tone ? c[tone] : c.text;
  const bg = tone ? c[`${tone}Bg`] : c.bg;
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        minHeight: 32,
        paddingVertical: 2,
        paddingHorizontal: 12,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: tone ? color : c.border,
        backgroundColor: bg,
        alignSelf: 'flex-start',
      }}
    >
      {Icon && <Icon size={18} color={color} />}
      <Text style={[{ color, fontSize: fs.caption, fontWeight: '600' }, tabular]} numberOfLines={1}>
        {children}
      </Text>
    </View>
  );
}

export function Badge({ n, small }: { n: number | string; small?: boolean }) {
  const { s } = useTheme();
  return (
    <View style={[s.badge, small && s.badgeSmall]}>
      <Text style={[s.badgeText, small && s.badgeSmallText, tabular]}>{n}</Text>
    </View>
  );
}

export function ProgressBar({ value, max, color }: { value: number; max: number; color?: string }) {
  const { c } = useTheme();
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max, now: value }}
      style={{ width: '100%', height: 12, borderRadius: 6, backgroundColor: c.track, overflow: 'hidden' }}
    >
      <View style={{ width: `${pct}%`, height: '100%', borderRadius: 6, backgroundColor: color ?? c.success }} />
    </View>
  );
}

export function Card({ children, style, onPress, label }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; label?: string }) {
  const { s } = useTheme();
  if (onPress)
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[s.card, style]}>
        {children}
      </Pressable>
    );
  return <View style={[s.card, style]}>{children}</View>;
}

export function Tile({ value, label, tone, small }: { value: ReactNode; label: string; tone?: 'success' | 'danger'; small?: boolean }) {
  const { s, c } = useTheme();
  return (
    <View style={[s.tile, tone && { borderColor: c[tone] }]}>
      <Text style={[s.tileValue, small && s.tileValueSm, tone && { color: c[tone] }, tabular]}>{value}</Text>
      <Text style={s.tileLabel}>{label}</Text>
    </View>
  );
}

export function Segmented<V extends string | number>({
  value,
  options,
  onChange,
  wrap,
}: {
  value: V;
  options: { value: V; label: string }[];
  onChange: (v: V) => void;
  wrap?: boolean;
}) {
  const { s } = useTheme();
  return (
    <View style={[s.segmented, wrap && { flexWrap: 'wrap' }]} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            style={[s.segBtn, wrap && { flexBasis: 'auto' }, on && s.segBtnOn]}
          >
            <Text style={[s.segText, on && s.segTextOn]} numberOfLines={1}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function ToggleRow({
  label,
  hint,
  value,
  onChange,
  disabled,
  bordered,
}: {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  bordered?: boolean;
}) {
  const { s, c } = useTheme();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      onPress={() => onChange(!value)}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 16,
        minHeight: 72,
        paddingVertical: 8,
        opacity: disabled ? 0.55 : 1,
        borderTopWidth: bordered ? 1 : 0,
        borderTopColor: c.border,
      }}
    >
      <View style={{ flex: 1 }}>
        <Text style={s.label}>{label}</Text>
        {hint && <Text style={[s.caption, s.text2]}>{hint}</Text>}
      </View>
      <Switch
        value={value}
        disabled={disabled}
        onValueChange={onChange}
        trackColor={{ false: c.track, true: c.primary }}
        thumbColor={value ? c.onPrimary : c.text2}
      />
    </Pressable>
  );
}

export function Alert({ children, danger }: { children: ReactNode; danger?: boolean }) {
  const { s, c } = useTheme();
  return (
    <View style={[s.alert, danger && s.alertDanger]} accessibilityRole={danger ? 'alert' : undefined}>
      <Text style={[s.text, danger && { color: c.danger }]}>{children}</Text>
    </View>
  );
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const { c, fs } = useTheme();
  return (
    <Modal transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' }} onPress={onClose}>
        <Pressable
          onPress={() => undefined}
          style={{
            maxHeight: '90%',
            borderTopLeftRadius: 20,
            borderTopRightRadius: 20,
            borderWidth: 1,
            borderColor: c.border,
            backgroundColor: c.bg,
          }}
        >
          <ScrollView contentContainerStyle={{ gap: 12, paddingTop: 20, paddingHorizontal: PAD, paddingBottom: PAD + 24 }}>
            <Text style={{ color: c.text, fontSize: fs.h2, fontWeight: '700' }} accessibilityRole="header">
              {title}
            </Text>
            <View style={{ gap: 8 }}>{children}</View>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}