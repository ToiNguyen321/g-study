import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import {
  faArrowDown,
  faBell,
  faBackwardStep,
  faBoxArchive,
  faBookOpen,
  faChartColumn,
  faCheck,
  faChevronLeft,
  faChevronRight,
  faCircleExclamation,
  faCircleHalfStroke,
  faClockRotateLeft,
  faClone,
  faCloudArrowDown,
  faEye,
  faFilter,
  faFolderOpen,
  faGear,
  faHeadphones,
  faHighlighter,
  faHouse,
  faLanguage,
  faLayerGroup,
  faMagnifyingGlass,
  faMicrophone,
  faMoon,
  faEllipsis,
  faNoteSticky,
  faPalette,
  faPause,
  faPenToSquare,
  faPlay,
  faPlus,
  faQuoteLeft,
  faRepeat,
  faRotate,
  faTextHeight,
  faStop,
  faSun,
  faTrash,
  faTriangleExclamation,
  faVolumeHigh,
  faWandMagicSparkles,
  faXmark,
} from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { View } from 'react-native';
import { useUnistyles } from 'react-native-unistyles';

import { translate } from '@/locales/i18n';
import type { TranslationKey } from '@/locales/i18n';

import { styles } from './styles';

const iconDefinitions = {
  bell: faBell,
  quote: faQuoteLeft,
  add: faPlus,
  appearanceSystem: faCircleHalfStroke,
  sun: faSun,
  moon: faMoon,
  archive: faBoxArchive,
  back: faChevronLeft,
  backup: faCloudArrowDown,
  bookOpen: faBookOpen,
  folder: faFolderOpen,
  check: faCheck,
  chevronRight: faChevronRight,
  close: faXmark,
  download: faArrowDown,
  edit: faPenToSquare,
  more: faEllipsis,
  eye: faEye,
  filter: faFilter,
  flashcard: faClone,
  highlighter: faHighlighter,
  home: faHouse,
  language: faLanguage,
  library: faBookOpen,
  listening: faHeadphones,
  microphone: faMicrophone,
  mistakes: faCircleExclamation,
  note: faNoteSticky,
  palette: faPalette,
  pause: faPause,
  play: faPlay,
  practice: faHeadphones,
  progress: faChartColumn,
  repeat: faRepeat,
  restore: faClockRotateLeft,
  rewind: faBackwardStep,
  rotate: faRotate,
  search: faMagnifyingGlass,
  settings: faGear,
  sparkles: faWandMagicSparkles,
  stop: faStop,
  textSize: faTextHeight,
  translate: faLanguage,
  trash: faTrash,
  vocabulary: faLayerGroup,
  volume: faVolumeHigh,
  warning: faTriangleExclamation,
} satisfies Record<string, IconDefinition>;

export type IconName = keyof typeof iconDefinitions;
export type IconTone =
  | 'primary'
  | 'secondary'
  | 'muted'
  | 'onPrimary'
  | 'onSelected'
  | 'action'
  | 'error'
  | 'success'
  | 'warning';

/** Renders a FontAwesome SVG icon, decorative by default unless `labelKey` is provided. */
export function Icon({
  name,
  tone = 'primary',
  size = 'md',
  labelKey,
  testID,
}: {
  name: IconName;
  tone?: IconTone;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  labelKey?: TranslationKey;
  testID?: string;
}) {
  const { theme } = useUnistyles();
  const palette = {
    primary: theme.colors.text.primary,
    secondary: theme.colors.text.secondary,
    muted: theme.colors.text.muted,
    onPrimary: theme.colors.action.onPrimary,
    onSelected: theme.colors.action.onSelected,
    action: theme.colors.action.primary,
    error: theme.colors.status.error,
    success: theme.colors.status.success,
    warning: theme.colors.status.warning,
  } as const satisfies Record<IconTone, string>;
  const pixelSize = {
    xs: 14,
    sm: theme.dimensions.smallIconSize,
    md: theme.dimensions.iconSize,
    lg: 26,
  }[size];

  return (
    <View
      accessible={labelKey !== undefined}
      accessibilityElementsHidden={labelKey === undefined}
      importantForAccessibility={labelKey === undefined ? 'no' : 'auto'}
      accessibilityRole={labelKey === undefined ? undefined : 'image'}
      accessibilityLabel={
        labelKey === undefined ? undefined : translate(labelKey)
      }
      testID={testID}
      style={styles.container}
    >
      <FontAwesomeIcon
        icon={iconDefinitions[name]}
        size={pixelSize}
        color={palette[tone]}
      />
    </View>
  );
}
