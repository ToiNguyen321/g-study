import { createDictionaryLookup } from '@/data/repositories/dictionary/dictionary-lookup';
import { validateDictionaryPack } from '@/data/repositories/dictionary/validate-pack';

/** Opens an existing pack read-only; callers own its lease and must close before replacing the file. */
export async function openDictionary(
  path: string,
  source: string,
  expectedEntries: number,
) {
  const slash = path.lastIndexOf('/');
  if (slash < 1 || !path.endsWith('.sqlite'))
    throw new Error('Invalid dictionary path.');
  const { open } = await import('@op-engineering/op-sqlite');
  const database = open({
    name: path.slice(slash + 1),
    location: path.slice(0, slash),
    readOnly: true,
    failOnCreate: true,
  });
  try {
    await validateDictionaryPack(database, expectedEntries);
    return {
      lookup: createDictionaryLookup(database, source),
      close: () => database.close(),
    };
  } catch (error) {
    database.close();
    throw error;
  }
}
