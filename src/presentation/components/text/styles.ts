import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(({ colors, typography }) => ({
  ...typography,
  heading: typography.sectionTitle,
  primary: { color: colors.text.primary },
  secondary: { color: colors.text.secondary },
  disabled: { color: colors.text.disabled },
  onSelected: { color: colors.action.onSelected },
  onPrimary: { color: colors.action.onPrimary },
  action: { color: colors.action.primary },
  success: { color: colors.status.success },
  warning: { color: colors.status.warning },
  error: { color: colors.status.error },
  alignLeft: { textAlign: 'left' },
  alignCenter: { textAlign: 'center' },
  alignRight: { textAlign: 'right' },
}));
