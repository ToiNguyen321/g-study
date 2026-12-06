/** Fixture schema for verifying exact form and multi-sense lookup without a production pack. */
export const dictionaryFixtureSchema = [
  'PRAGMA application_id = 1196639281',
  'PRAGMA user_version = 1',
  'CREATE TABLE dictionary_entries (id TEXT PRIMARY KEY NOT NULL) STRICT',
  'CREATE TABLE dictionary_forms (normalized_form TEXT NOT NULL, entry_id TEXT NOT NULL REFERENCES dictionary_entries(id), PRIMARY KEY(normalized_form, entry_id)) STRICT',
  'CREATE TABLE dictionary_senses (id TEXT PRIMARY KEY NOT NULL, entry_id TEXT NOT NULL REFERENCES dictionary_entries(id), meaning TEXT NOT NULL, phonetic TEXT, part_of_speech TEXT, example TEXT) STRICT',
  'CREATE INDEX dictionary_senses_entry ON dictionary_senses(entry_id)',
] as const;
