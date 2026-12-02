import { navigationThemes } from '@/app/navigation-theme';
import { themes } from '@/styles/theme';

function luminance(hex: string) {
  const channel = (offset: number) => {
    const value = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return channel(1) * 0.2126 + channel(3) * 0.7152 + channel(5) * 0.0722;
}

function contrast(foreground: string, background: string) {
  const fg = luminance(foreground);
  const bg = luminance(background);
  return (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
}

test.each(['light', 'dark'] as const)(
  'bảng màu %s đạt mục tiêu tương phản trên các nền sử dụng',
  scheme => {
    const { action, bg, border, status, text, vocabulary } =
      themes[scheme].colors;
    const textPairs = [
      [text.muted, bg.screen],
      [text.muted, bg.surface],
      [action.onPrimary, action.primary],
      [action.onPrimary, action.pressed],
      [action.onSelected, action.selected],
      [status.success, status.successSoft],
      [status.warning, status.warningSoft],
      [status.error, status.errorSoft],
      [status.info, status.infoSoft],
    ];
    for (const surface of [bg.screen, bg.surface, bg.surfaceMuted]) {
      textPairs.push(
        [text.primary, surface],
        [text.secondary, surface],
        [action.primary, surface],
        [status.error, surface],
      );
      expect(contrast(border.focus, surface)).toBeGreaterThanOrEqual(3);
      expect(contrast(border.control, surface)).toBeGreaterThanOrEqual(3);
    }
    for (const { foreground, background } of Object.values(vocabulary)) {
      textPairs.push([
        foreground,
        background === 'transparent' ? bg.screen : background,
      ]);
    }
    for (const [foreground, background] of textPairs) {
      expect(contrast(foreground, background)).toBeGreaterThanOrEqual(4.5);
    }
  },
);

test.each(['light', 'dark'] as const)(
  'React Navigation dùng token của chế độ %s',
  scheme => {
    const { action, bg, border, status, text } = themes[scheme].colors;
    expect(navigationThemes[scheme]).toMatchObject({
      dark: scheme === 'dark',
      colors: {
        primary: action.primary,
        background: bg.screen,
        card: bg.surface,
        text: text.primary,
        border: border.default,
        notification: status.error,
      },
    });
  },
);
