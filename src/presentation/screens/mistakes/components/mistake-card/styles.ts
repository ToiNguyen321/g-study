import { StyleSheet } from 'react-native-unistyles';

import type { MistakeStatus } from '@/domain/entities/mistake/mistake';

export const styles = StyleSheet.create(
  ({ colors, radius, spacing, borderWidths }) => ({
    card: {
      backgroundColor: colors.bg.surface,
      borderColor: colors.border.default,
      borderWidth: borderWidths.default,
      borderRadius: radius.lg,
      overflow: 'hidden',
    },
    pressable: {
      padding: spacing.lg,
      gap: spacing.xs,
    },
    pressed: {
      backgroundColor: colors.bg.surfaceMuted,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    typeBadge: (status: MistakeStatus) => ({
      alignSelf: 'flex-start',
      paddingHorizontal: spacing.sm,
      paddingVertical: 2,
      borderRadius: radius.pill,
      backgroundColor:
        status === 'open' ? colors.status.errorSoft : colors.status.successSoft,
    }),
  }),
);
