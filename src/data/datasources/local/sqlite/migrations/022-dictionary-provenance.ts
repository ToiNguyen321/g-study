/** A copied meaning remains attributable after the pack is removed. */
export const dictionaryProvenanceMigration = [
  'ALTER TABLE vocabulary_senses ADD COLUMN source_attribution TEXT',
] as const;
