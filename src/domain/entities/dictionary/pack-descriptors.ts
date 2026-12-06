import { parseDictionaryReleaseDescriptor } from './release-descriptor';
import release from './full-descriptor.json';
import type { DictionaryDescriptor } from '@/domain/use-cases/dictionary/install';

/** Pins the current Full release; the installer respects each version's enabled flag. */
const current = parseDictionaryReleaseDescriptor(release);
export const dictionaryPackDescriptors: readonly DictionaryDescriptor[] =
  current ? [current] : [];
