import { Pressable, View } from 'react-native';
import type { Stop } from '../types';
import { useTheme } from '../theme';
import { IconCheck, IconMinus, IconX } from './Icons';

const STATUS_TEXT: Record<Stop['status'], string> = {
  todo: 'not delivered',
  partial: 'partly delivered',
  delivered: 'delivered',
  failed: 'not done',
};

export function stopAriaLabel(stop: Stop): string {
  const n = stop.parcels.length;
  const done = stop.parcels.filter((p) => p.status === 'delivered').length;
  const status = stop.status === 'partial' ? `${done} of ${n} delivered` : STATUS_TEXT[stop.status];
  const reason = stop.status === 'failed' && stop.failReason ? `, ${stop.failReason}` : '';
  return `Stop ${stop.order}, ${stop.address}, ${n} parcel${n === 1 ? '' : 's'}, ${status}${reason}`;
}

function Box({ status, small }: { status: Stop['status']; small?: boolean }) {
  const { c } = useTheme();
  const size = small ? 32 : 36;
  const fill = status === 'partial' ? c.warning : status === 'delivered' ? c.success : c.bg;
  const border = status === 'partial' ? c.warning : status === 'delivered' ? c.success : status === 'failed' ? c.danger : c.text2;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: 8,
        borderWidth: 3,
        borderColor: border,
        backgroundColor: fill,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {status === 'delivered' && <IconCheck size={small ? 22 : 26} color={c.onSolid} />}
      {status === 'partial' && <IconMinus size={26} color={c.onSolid} />}
      {status === 'failed' && <IconX size={24} color={c.danger} />}
    </View>
  );
}

export function StopCheckbox({ stop, onToggle }: { stop: Stop; onToggle: () => void }) {
  const handled = stop.status === 'delivered' || stop.status === 'failed';
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: stop.status === 'delivered' ? true : stop.status === 'partial' ? 'mixed' : false }}
      accessibilityLabel={`${stopAriaLabel(stop)}. ${handled ? 'Tap to undo' : 'Tap to mark delivered'}`}
      onPress={onToggle}
      style={{ width: 72, height: 72, alignItems: 'center', justifyContent: 'center' }}
    >
      <Box status={stop.status} />
    </Pressable>
  );
}

export function ParcelCheckbox({ checked, label, onToggle }: { checked: boolean; label: string; onToggle: () => void }) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={`${label}, ${checked ? 'delivered' : 'not delivered'}`}
      onPress={onToggle}
      style={{ width: 56, height: 56, alignItems: 'center', justifyContent: 'center' }}
    >
      <Box status={checked ? 'delivered' : 'todo'} small />
    </Pressable>
  );
}
