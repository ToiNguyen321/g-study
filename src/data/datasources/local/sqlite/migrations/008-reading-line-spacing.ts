export const readingLineSpacingMigration = [
  `ALTER TABLE app_settings ADD COLUMN reading_line_spacing TEXT NOT NULL DEFAULT 'standard'
   CHECK (reading_line_spacing IN ('compact', 'standard', 'wide'))`,
] as const;
