import type { SqliteExecutor } from '@/data/datasources/local/sqlite/database';

// GSD1 distinguishes a dictionary from a user database or arbitrary SQLite file.
export const dictionaryApplicationId = 0x47534431;
export const dictionarySchemaVersion = 1;

const tables = {
  dictionary_entries: [['id', 'TEXT', 1, 1]],
  dictionary_forms: [
    ['normalized_form', 'TEXT', 1, 1],
    ['entry_id', 'TEXT', 1, 2],
  ],
  dictionary_senses: [
    ['id', 'TEXT', 1, 1],
    ['entry_id', 'TEXT', 1, 0],
    ['meaning', 'TEXT', 1, 0],
    ['phonetic', 'TEXT', 0, 0],
    ['part_of_speech', 'TEXT', 0, 0],
    ['example', 'TEXT', 0, 0],
  ],
} as const;

/** Validate through fixed read queries only. No SQL from a pack is ever executed by the app. */
export async function validateDictionaryPack(
  database: SqliteExecutor,
  expectedEntries: number,
): Promise<void> {
  await database.execute('PRAGMA trusted_schema = OFF');
  await database.execute('PRAGMA query_only = ON');
  const application = await database.execute('PRAGMA application_id');
  const version = await database.execute('PRAGMA user_version');
  if (
    application.rows[0]?.application_id !== dictionaryApplicationId ||
    version.rows[0]?.user_version !== dictionarySchemaVersion
  )
    throw new Error('Unsupported dictionary format.');
  const integrity = await database.execute('PRAGMA integrity_check');
  if (integrity.rows.length !== 1 || integrity.rows[0].integrity_check !== 'ok')
    throw new Error('Dictionary integrity failed.');
  const schema = await database.execute(
    "SELECT name, type FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'",
  );
  const allowed = new Map<string, string>([
    ['dictionary_entries', 'table'],
    ['dictionary_forms', 'table'],
    ['dictionary_senses', 'table'],
    ['dictionary_senses_entry', 'index'],
  ]);
  if (
    schema.rows.length !== allowed.size ||
    schema.rows.some(
      row => typeof row.name !== 'string' || allowed.get(row.name) !== row.type,
    )
  )
    throw new Error('Unsupported dictionary schema.');
  const tableList = await database.execute('PRAGMA table_list');
  for (const [name, columns] of Object.entries(tables)) {
    if (!tableList.rows.some(row => row.name === name && row.strict === 1))
      throw new Error('Dictionary tables must be strict.');
    // Names come from the constant allowlist, never from a file or request.
    const info = await database.execute(`PRAGMA table_xinfo(${name})`);
    if (
      info.rows.length !== columns.length ||
      info.rows.some((row, index) => {
        const expected = columns[index];
        return (
          row.name !== expected[0] ||
          row.type !== expected[1] ||
          row.notnull !== expected[2] ||
          row.pk !== expected[3] ||
          row.hidden !== 0
        );
      })
    )
      throw new Error('Invalid dictionary columns.');
  }
  const index = await database.execute(
    'PRAGMA index_info(dictionary_senses_entry)',
  );
  const formIndexes = await database.execute(
    'PRAGMA index_list(dictionary_forms)',
  );
  if (index.rows.length !== 1 || index.rows[0].name !== 'entry_id')
    throw new Error('Missing sense index.');
  const formPrimary = formIndexes.rows.find(
    row => row.origin === 'pk' && row.unique === 1,
  );
  if (
    !formPrimary ||
    typeof formPrimary.name !== 'string' ||
    !/^sqlite_autoindex_dictionary_forms_\d+$/.test(formPrimary.name)
  )
    throw new Error('Missing form index.');
  const formIndex = await database.execute(
    `PRAGMA index_info(${formPrimary.name})`,
  );
  if (
    formIndex.rows.length !== 2 ||
    formIndex.rows[0].name !== 'normalized_form' ||
    formIndex.rows[1].name !== 'entry_id'
  )
    throw new Error('Invalid form index.');
  const foreignKeys = await database.execute('PRAGMA foreign_key_check');
  const counts = await database.execute(
    'SELECT count(*) AS count FROM dictionary_entries',
  );
  if (foreignKeys.rows.length || counts.rows[0]?.count !== expectedEntries)
    throw new Error('Invalid dictionary references or entry count.');
  const invalid = await database.execute(`SELECT
    EXISTS(SELECT 1 FROM dictionary_forms form LEFT JOIN dictionary_entries entry ON entry.id = form.entry_id WHERE entry.id IS NULL) AS dangling_form,
    EXISTS(SELECT 1 FROM dictionary_senses sense LEFT JOIN dictionary_entries entry ON entry.id = sense.entry_id WHERE entry.id IS NULL) AS dangling_sense,
    EXISTS(SELECT 1 FROM dictionary_entries entry LEFT JOIN (SELECT DISTINCT entry_id FROM dictionary_senses) senses ON senses.entry_id = entry.id LEFT JOIN (SELECT DISTINCT entry_id FROM dictionary_forms) forms ON forms.entry_id = entry.id WHERE senses.entry_id IS NULL OR forms.entry_id IS NULL) AS empty_entry,
    EXISTS(SELECT 1 FROM dictionary_forms WHERE length(trim(normalized_form)) = 0 OR length(normalized_form) > 300) AS invalid_form,
    EXISTS(SELECT 1 FROM dictionary_senses WHERE length(trim(meaning)) = 0 OR length(meaning) > 2000 OR length(phonetic) > 300 OR length(part_of_speech) > 120 OR length(example) > 2000) AS invalid_sense`);
  if (Object.values(invalid.rows[0] ?? {}).some(value => value !== 0))
    throw new Error('Invalid dictionary content.');
}
