import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { createGunzip } from 'node:zlib';
import { createInterface } from 'node:readline';
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

// Builds a reviewable local artifact; publishing and selecting a host are separate actions.
const [input, output, rankingFile, expectedSourceHash, expectedRankingHash] =
  process.argv.slice(2);
if (
  !input ||
  !output?.endsWith('.sqlite') ||
  existsSync(output) ||
  !rankingFile ||
  !expectedSourceHash ||
  !expectedRankingHash
)
  throw new Error(
    'Provide source, new .sqlite output, ranking and both pinned SHA-256 values.',
  );
const digest = value => createHash('sha256').update(value).digest('hex');
if (
  digest(readFileSync(input)) !== expectedSourceHash ||
  digest(readFileSync(rankingFile)) !== expectedRankingHash
)
  throw new Error('Source or ranking hash differs from the pinned version.');
const db = new DatabaseSync(output);
db.exec(
  'PRAGMA application_id=1196639281; PRAGMA user_version=1; PRAGMA foreign_keys=ON; CREATE TABLE dictionary_entries (id TEXT PRIMARY KEY NOT NULL) STRICT; CREATE TABLE dictionary_forms (normalized_form TEXT NOT NULL, entry_id TEXT NOT NULL REFERENCES dictionary_entries(id), PRIMARY KEY(normalized_form, entry_id)) STRICT; CREATE TABLE dictionary_senses (id TEXT PRIMARY KEY NOT NULL, entry_id TEXT NOT NULL REFERENCES dictionary_entries(id), meaning TEXT NOT NULL, phonetic TEXT, part_of_speech TEXT, example TEXT) STRICT; CREATE INDEX dictionary_senses_entry ON dictionary_senses(entry_id);',
);
const entry = db.prepare('INSERT OR IGNORE INTO dictionary_entries VALUES (?)');
const form = db.prepare('INSERT OR IGNORE INTO dictionary_forms VALUES (?, ?)');
const sense = db.prepare(
  'INSERT OR IGNORE INTO dictionary_senses VALUES (?, ?, ?, ?, ?, ?)',
);
const normalize = value =>
  value.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('en-US');
const rankedTerms = rankingFile
  ? new Set(
      readFileSync(rankingFile, 'utf8')
        .split(/\r?\n/)
        .slice(0, 10000)
        .map(normalize)
        .filter(Boolean),
    )
  : null;
let count = 0,
  senses = 0,
  excludedSenses = 0;
db.exec('BEGIN');
try {
  const lines = createInterface({
    input: createReadStream(input).pipe(createGunzip()),
    crlfDelay: Infinity,
  });
  for await (const line of lines) {
    const row = JSON.parse(line);
    if (
      row.lang_code !== 'en' ||
      typeof row.word !== 'string' ||
      !Array.isArray(row.senses)
    )
      continue;
    const normalized = normalize(row.word);
    if (!normalized || normalized.length > 300) continue;
    if (rankedTerms && !rankedTerms.has(normalized)) continue;
    const valid = row.senses.filter(
      item =>
        Array.isArray(item.glosses) &&
        item.glosses.length &&
        item.glosses.every(gloss => typeof gloss === 'string' && gloss.trim()),
    );
    if (!valid.length) continue;
    const id = digest(line);
    const inserted = entry.run(id);
    if (inserted.changes) count++;
    form.run(normalized, id);
    if (Array.isArray(row.forms))
      for (const alias of row.forms) {
        if (typeof alias.form === 'string') {
          const key = normalize(alias.form);
          if (key && key.length <= 300) form.run(key, id);
        }
      }
    const ipa = Array.isArray(row.sounds)
      ? row.sounds.find(item => typeof item.ipa === 'string')?.ipa ?? null
      : null;
    for (const item of valid) {
      const meaning = item.glosses.join(' — ');
      const example = Array.isArray(item.examples)
        ? item.examples.find(value => typeof value.text === 'string')?.text ??
          null
        : null;
      if (
        meaning.length > 2000 ||
        (ipa?.length ?? 0) > 300 ||
        (example?.length ?? 0) > 2000 ||
        (row.pos?.length ?? 0) > 120
      ) {
        excludedSenses++;
        continue;
      }
      const added = sense.run(
        digest(`${id}\0${meaning}`),
        id,
        meaning,
        ipa,
        typeof row.pos === 'string' ? row.pos : null,
        example,
      );
      if (added.changes) senses++;
    }
  }
  db.exec(
    'DELETE FROM dictionary_forms WHERE entry_id IN (SELECT entry.id FROM dictionary_entries entry WHERE NOT EXISTS (SELECT 1 FROM dictionary_senses sense WHERE sense.entry_id = entry.id)); DELETE FROM dictionary_entries WHERE NOT EXISTS (SELECT 1 FROM dictionary_senses sense WHERE sense.entry_id = dictionary_entries.id)',
  );
  count = Number(
    db.prepare('SELECT count(*) AS count FROM dictionary_entries').get().count,
  );
  db.exec('COMMIT');
} catch (error) {
  db.exec('ROLLBACK');
  throw error;
} finally {
  db.close();
}
const size = statSync(output).size;
if (size > 50 * 1024 * 1024)
  throw new Error(
    `Pack exceeds 50 MiB: ${size} bytes; retain artifact for review.`,
  );
const hash = createHash('sha256').update(readFileSync(output)).digest('hex');
process.stdout.write(
  `${JSON.stringify({
    schemaVersion: 1,
    targetLanguage: 'en',
    explanationLanguage: 'vi',
    sourceVersion: expectedSourceHash,
    licenseReviewRequired: true,
    downloadBytes: size,
    excludedSenses,
    entries: count,
    senses,
    installedBytes: size,
    sha256: hash,
    source: 'Vietnamese Wiktionary via kaikki.org/Wiktextract',
    sourceUrl: 'https://kaikki.org/viwiktionary/rawdata.html',
    license: 'CC BY-SA / GFDL; attribution required',
    rankingSha256: rankingFile ? digest(readFileSync(rankingFile)) : null,
    rankedTerms: rankedTerms?.size ?? null,
  })}\n`,
);
