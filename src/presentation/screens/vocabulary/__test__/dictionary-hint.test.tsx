import { useState } from 'react';
import { act } from 'react-test-renderer';

import { localApp } from '@/di/local-app';
import type { DictionaryLookup } from '@/domain/services/offline-dictionary';
import { DictionarySuggestions } from '@/presentation/components/dictionary-suggestions';
import { useDictionaryLookup } from '@/presentation/hooks/use-dictionary-lookup';
import { findNative, press, render } from '../../../../../test-utils/render';

type Manager = Awaited<ReturnType<typeof localApp.offlineDictionary>>;
const installedFull = {
  id: 'full',
  version: '1',
  path: '/qa/full.sqlite',
  sha256: 'a'.repeat(64),
};

function managerFor(
  result: DictionaryLookup,
  installed: Awaited<ReturnType<Manager['installed']>>,
) {
  const metadata = jest.fn(async () => installed);
  const manager: Manager = {
    basic: null,
    descriptors: [],
    activePack: () => (installed ? 'full' : 'basic'),
    installed: metadata,
    isReady: async () => true,
    lookup: async () => ({
      lookup: async () => result,
      batchLookup: async () => [],
    }),
    install: async () => ({ kind: 'unavailable' }),
    remove: async () => {},
  };
  jest.spyOn(localApp, 'offlineDictionary').mockResolvedValue(manager);
  return { manager, metadata };
}

function Harness({ term = 'unlisted' }: { term?: string }) {
  const model = useDictionaryLookup(term, 'owner');
  return (
    <DictionarySuggestions
      {...model}
      disabled={false}
      onLookup={() => {
        return model.lookup();
      }}
      onSelect={() => {}}
    />
  );
}

afterEach(() => jest.restoreAllMocks());

test('a completed miss without Full shows a small download hint, never before lookup', async () => {
  managerFor({ kind: 'missing' }, null);
  const root = await render(<Harness />);
  expect(findNative(root, 'vocabulary.dictionary.fullHint')).toHaveLength(0);
  await press(findNative(root, 'vocabulary.dictionary.lookup')[0]);
  expect(findNative(root, 'vocabulary.dictionary.fullHint')).toHaveLength(1);
});

test.each(['full', 'fallback'] as const)(
  'a miss with an installed Full pack does not suggest downloading it again (%s)',
  async mode => {
    const { manager } = managerFor({ kind: 'missing' }, installedFull);
    if (mode === 'fallback') manager.activePack = () => 'basic';
    const root = await render(<Harness />);
    await press(findNative(root, 'vocabulary.dictionary.lookup')[0]);
    expect(findNative(root, 'vocabulary.dictionary.fullHint')).toHaveLength(0);
  },
);

test.each<DictionaryLookup>([
  { kind: 'match', senses: [{ id: 'sense', meaning: 'nghĩa', source: 'QA' }] },
  { kind: 'unavailable' },
  { kind: 'error' },
])(
  'a $kind result is not presented as a reason to download Full',
  async result => {
    const { metadata } = managerFor(result, null);
    const root = await render(<Harness />);
    await press(findNative(root, 'vocabulary.dictionary.lookup')[0]);
    expect(findNative(root, 'vocabulary.dictionary.fullHint')).toHaveLength(0);
    expect(metadata).not.toHaveBeenCalled();
  },
);

test('changing the term drops a pending miss and its late Full metadata', async () => {
  const { manager } = managerFor({ kind: 'missing' }, null);
  let finish!: (value: null) => void;
  manager.installed = () =>
    new Promise(resolve => {
      finish = resolve;
    });
  let setTerm!: (value: string) => void;
  function Editor() {
    const [term, set] = useState('first');
    setTerm = set;
    return <Harness term={term} />;
  }
  const root = await render(<Editor />);
  await press(findNative(root, 'vocabulary.dictionary.lookup')[0]);
  expect(findNative(root, 'vocabulary.dictionary.fullHint')).toHaveLength(0);
  await act(async () => setTerm('second'));
  await act(async () => finish(null));
  expect(findNative(root, 'vocabulary.dictionary.fullHint')).toHaveLength(0);
});
