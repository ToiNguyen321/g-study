import { readingFontSizes } from '@/domain/entities/reader/reader';

const layout = {
  spacing: { none: 0, xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 40 },
  radius: { sm: 8, md: 12, lg: 16, xl: 24, pill: 999 },
  borderWidths: { default: 1, focus: 2 },
  dimensions: {
    minTouchTarget: 48,
    headerHeight: 56,
    tabBarHeight: 62,
    iconSize: 22,
    smallIconSize: 18,
    multilineInputHeight: 120,
    contentMaxWidth: 720,
    readerMaxWidth: 640,
    tabletBreakpoint: 768,
  },
  typography: {
    display: { fontSize: 28, lineHeight: 36, fontWeight: '700' },
    screenTitle: { fontSize: 24, lineHeight: 32, fontWeight: '700' },
    headerTitle: { fontSize: 18, lineHeight: 24, fontWeight: '600' },
    sectionTitle: { fontSize: 18, lineHeight: 26, fontWeight: '600' },
    cardTitle: { fontSize: 16, lineHeight: 24, fontWeight: '600' },
    body: { fontSize: 16, lineHeight: 24, fontWeight: '400' },
    bodySmall: { fontSize: 14, lineHeight: 20, fontWeight: '400' },
    label: { fontSize: 14, lineHeight: 20, fontWeight: '600' },
    caption: { fontSize: 12, lineHeight: 18, fontWeight: '400' },
    reading: { fontSize: 18, lineHeight: 30, fontWeight: '400' },
  },
  readingFontSizes,
} as const;

type ColorTokens = {
  bg: Record<
    'screen' | 'surface' | 'surfaceMuted' | 'disabled' | 'overlay',
    string
  >;
  text: Record<'primary' | 'secondary' | 'muted' | 'disabled', string>;
  action: Record<
    'primary' | 'onPrimary' | 'pressed' | 'selected' | 'onSelected',
    string
  >;
  border: Record<'default' | 'control' | 'focus', string>;
  status: Record<
    | 'success'
    | 'warning'
    | 'error'
    | 'info'
    | 'successSoft'
    | 'warningSoft'
    | 'errorSoft'
    | 'infoSoft',
    string
  >;
  vocabulary: Record<
    'unsaved' | 'new' | 'learning' | 'familiar' | 'mastered',
    { background: string; foreground: string }
  >;
  highlight: Record<
    'yellow' | 'green' | 'blue' | 'pink' | 'purple',
    { background: string; foreground: string; swatch: string }
  >;
};

const lightColors: ColorTokens = {
  bg: {
    screen: '#F8FAFC',
    surface: '#FFFFFF',
    surfaceMuted: '#F1F5F9',
    disabled: '#E2E8F0',
    overlay: '#00000066',
  },
  text: {
    primary: '#0F172A',
    secondary: '#475569',
    muted: '#64748B',
    disabled: '#64748B',
  },
  action: {
    primary: '#0F766E',
    onPrimary: '#FFFFFF',
    pressed: '#115E59',
    selected: '#CCFBF1',
    onSelected: '#115E59',
  },
  border: { default: '#E2E8F0', control: '#64748B', focus: '#0F766E' },
  status: {
    success: '#15803D',
    successSoft: '#DCFCE7',
    warning: '#92400E',
    warningSoft: '#FEF3C7',
    error: '#B91C1C',
    errorSoft: '#FEE2E2',
    info: '#1D4ED8',
    infoSoft: '#DBEAFE',
  },
  vocabulary: {
    unsaved: { background: 'transparent', foreground: '#0F172A' },
    new: { background: '#FEE2E2', foreground: '#991B1B' },
    learning: { background: '#FEF3C7', foreground: '#92400E' },
    familiar: { background: '#DBEAFE', foreground: '#1E40AF' },
    mastered: { background: '#DCFCE7', foreground: '#166534' },
  },
  highlight: {
    yellow: { background: '#FEF08A', foreground: '#713F12', swatch: '#EAB308' },
    green: { background: '#BBF7D0', foreground: '#14532D', swatch: '#22C55E' },
    blue: { background: '#BFDBFE', foreground: '#1E3A8A', swatch: '#3B82F6' },
    pink: { background: '#FBCFE8', foreground: '#831843', swatch: '#EC4899' },
    purple: { background: '#E9D5FF', foreground: '#581C87', swatch: '#A855F7' },
  },
};

const darkColors: ColorTokens = {
  bg: {
    screen: '#0F172A',
    surface: '#1E293B',
    surfaceMuted: '#273449',
    disabled: '#334155',
    overlay: '#00000099',
  },
  text: {
    primary: '#F1F5F9',
    secondary: '#CBD5E1',
    muted: '#94A3B8',
    disabled: '#94A3B8',
  },
  action: {
    primary: '#5EEAD4',
    onPrimary: '#0F172A',
    pressed: '#2DD4BF',
    selected: '#134E4A',
    onSelected: '#99F6E4',
  },
  border: { default: '#334155', control: '#94A3B8', focus: '#5EEAD4' },
  status: {
    success: '#86EFAC',
    successSoft: '#14532D',
    warning: '#FCD34D',
    warningSoft: '#78350F',
    error: '#FCA5A5',
    errorSoft: '#7F1D1D',
    info: '#93C5FD',
    infoSoft: '#1E3A8A',
  },
  vocabulary: {
    unsaved: { background: 'transparent', foreground: '#F1F5F9' },
    new: { background: '#7F1D1D', foreground: '#FECACA' },
    learning: { background: '#78350F', foreground: '#FDE68A' },
    familiar: { background: '#1E3A8A', foreground: '#BFDBFE' },
    mastered: { background: '#14532D', foreground: '#BBF7D0' },
  },
  highlight: {
    yellow: { background: '#713F12', foreground: '#FEF08A', swatch: '#FACC15' },
    green: { background: '#14532D', foreground: '#BBF7D0', swatch: '#4ADE80' },
    blue: { background: '#1E3A8A', foreground: '#BFDBFE', swatch: '#60A5FA' },
    pink: { background: '#831843', foreground: '#FBCFE8', swatch: '#F472B6' },
    purple: { background: '#581C87', foreground: '#E9D5FF', swatch: '#C084FC' },
  },
};

export type AppColorScheme = 'light' | 'dark';
export type AppTheme = typeof layout & { colors: ColorTokens };
export type TypographyVariant = keyof AppTheme['typography'];

export const themes = {
  light: { ...layout, colors: lightColors },
  dark: { ...layout, colors: darkColors },
} satisfies Record<AppColorScheme, AppTheme>;
