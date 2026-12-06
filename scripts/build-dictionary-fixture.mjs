import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';

// Fixture only: an explicit new path avoids overwriting an existing pack.
const output = process.argv[2];
if (!output || !output.endsWith('.sqlite'))
  throw new Error('Provide a new .sqlite output path.');
const { existsSync } = await import('node:fs');
if (existsSync(output)) throw new Error('Output already exists.');
const fixture = JSON.parse(
  readFileSync(
    new URL('../app-docs/fixtures/dictionary-en-vi.json', import.meta.url),
    'utf8',
  ),
);
const db = new DatabaseSync(output);
db.exec(
  'PRAGMA application_id=1196639281; PRAGMA user_version=1; PRAGMA foreign_keys=ON; CREATE TABLE dictionary_entries (id TEXT PRIMARY KEY NOT NULL) STRICT; CREATE TABLE dictionary_forms (normalized_form TEXT NOT NULL, entry_id TEXT NOT NULL REFERENCES dictionary_entries(id), PRIMARY KEY(normalized_form, entry_id)) STRICT; CREATE TABLE dictionary_senses (id TEXT PRIMARY KEY NOT NULL, entry_id TEXT NOT NULL REFERENCES dictionary_entries(id), meaning TEXT NOT NULL, phonetic TEXT, part_of_speech TEXT, example TEXT) STRICT; CREATE INDEX dictionary_senses_entry ON dictionary_senses(entry_id);',
);
const entryStatement = db.prepare('INSERT INTO dictionary_entries VALUES (?)');
const formStatement = db.prepare('INSERT INTO dictionary_forms VALUES (?, ?)');
const senseStatement = db.prepare(
  'INSERT INTO dictionary_senses VALUES (?, ?, ?, ?, ?, ?)',
);
db.exec('BEGIN');
try {
  for (const entry of fixture.entries) {
    entryStatement.run(entry.id);
    for (const form of entry.forms)
      formStatement.run(
        form.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase(),
        entry.id,
      );
    for (const sense of entry.senses)
      senseStatement.run(
        sense.id,
        entry.id,
        sense.meaning,
        sense.phonetic ?? null,
        sense.partOfSpeech ?? null,
        sense.example ?? null,
      );
  }
  db.exec('COMMIT');
} catch (error) {
  db.exec('ROLLBACK');
  throw error;
} finally {
  db.close();
}
const bytes = readFileSync(output);
process.stdout.write(
  `${JSON.stringify({
    schemaVersion: 1,
    targetLanguage: 'en',
    explanationLanguage: 'vi',
    source: fixture.source,
    entries: fixture.entries.length,
    bytes: bytes.length,
    sha256: createHash('sha256').update(bytes).digest('hex'),
  })}\n`,
);
