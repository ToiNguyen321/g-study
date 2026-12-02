export const annotationColorMigration = [
  `ALTER TABLE annotations
    ADD COLUMN color TEXT NOT NULL DEFAULT 'yellow'
    CHECK (color IN ('yellow', 'green', 'blue', 'pink', 'purple'))`,
] as const;
