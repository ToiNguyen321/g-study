export const themeModeMigration = [
  `ALTER TABLE app_settings ADD COLUMN theme_mode TEXT NOT NULL DEFAULT 'system'
   CHECK (theme_mode IN ('system', 'light', 'dark'))`,
] as const;
