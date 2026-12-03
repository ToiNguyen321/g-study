export const autoSaveHighlightedVocabularyMigration = [
  `ALTER TABLE app_settings ADD COLUMN auto_save_highlighted_vocabulary INTEGER NOT NULL DEFAULT 1
   CHECK (auto_save_highlighted_vocabulary IN (0, 1))`,
];
