import type { ReaderDocument } from '@/domain/entities/reader/reader';
import type { ReaderRepository } from '@/domain/repositories/reader-repository';
import type { OfflineDictionary } from '@/domain/services/offline-dictionary';

import { explainReaderContext } from '../context';

const input = {
  location: {
    materialId: 'qa-material',
    contentVersion: 1,
    segmentId: 'qa-segment',
  },
  request: { term: 'bank', context: 'The bank.', start: 4, end: 8 },
};
const document: ReaderDocument = {
  id: 'qa-material',
  title: 'QA source',
  contentVersion: 1,
  readingFontSize: 16,
  readingLineSpacing: 'standard',
  currentSegmentId: 'qa-segment',
  segments: [{ id: 'qa-segment', text: 'The bank.' }],
  annotations: [],
};

function fixture(source: ReaderDocument = document) {
  const read = jest.fn<
    ReturnType<ReaderRepository['read']>,
    Parameters<ReaderRepository['read']>
  >(async () => ({ kind: 'right', value: source }));
  const lookup = jest.fn<
    ReturnType<OfflineDictionary['lookup']>,
    Parameters<OfflineDictionary['lookup']>
  >(async () => ({
    kind: 'match',
    senses: [{ id: 'qa-sense', meaning: 'ngân hàng', source: 'QA dictionary' }],
  }));
  const dictionary = jest.fn(
    async (): Promise<OfflineDictionary> => ({
      lookup,
      batchLookup: async () => [],
    }),
  );
  const lesson = jest.fn(async () => null);
  return { read, lookup, dictionary, lesson };
}

test('current occurrence resolves real lexical candidates without saving or choosing a meaning', async () => {
  const ports = fixture();
  const result = await explainReaderContext(
    input,
    ports,
    ports.lesson,
    ports.dictionary,
    new AbortController().signal,
  );
  expect(ports.read).toHaveBeenCalledWith('qa-material');
  expect(ports.lookup).toHaveBeenCalledWith('bank', expect.any(AbortSignal));
  expect(result).toEqual({
    kind: 'candidates',
    senses: [{ id: 'qa-sense', meaning: 'ngân hàng', source: 'QA dictionary' }],
  });
});

test.each([
  { ...document, contentVersion: 2 },
  { ...document, segments: [{ id: 'another-segment', text: 'The bank.' }] },
  { ...document, segments: [{ id: 'qa-segment', text: 'Changed source.' }] },
])(
  'stale version, segment or context stops before catalog and dictionary access',
  async source => {
    const ports = fixture(source);
    expect(
      await explainReaderContext(
        input,
        ports,
        ports.lesson,
        ports.dictionary,
        new AbortController().signal,
      ),
    ).toEqual({ kind: 'unavailable' });
    expect(ports.lesson).not.toHaveBeenCalled();
    expect(ports.dictionary).not.toHaveBeenCalled();
  },
);

test('cancellation while resolving the source prevents subsequent catalog/dictionary work', async () => {
  const ports = fixture();
  const controller = new AbortController();
  ports.read.mockImplementationOnce(async () => {
    controller.abort();
    return { kind: 'right', value: document };
  });
  expect(
    await explainReaderContext(
      input,
      ports,
      ports.lesson,
      ports.dictionary,
      controller.signal,
    ),
  ).toEqual({ kind: 'cancelled' });
  expect(ports.lesson).not.toHaveBeenCalled();
  expect(ports.dictionary).not.toHaveBeenCalled();
});

test('a missing dictionary preserves manual entry without inventing a meaning', async () => {
  const ports = fixture();
  ports.dictionary.mockRejectedValueOnce(new Error('QA missing pack'));
  expect(
    await explainReaderContext(
      input,
      ports,
      ports.lesson,
      ports.dictionary,
      new AbortController().signal,
    ),
  ).toEqual({ kind: 'unavailable' });
});
