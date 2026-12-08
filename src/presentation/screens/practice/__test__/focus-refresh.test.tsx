import { useState } from 'react';
import { act } from 'react-test-renderer';

import type { ReaderDocument } from '@/domain/entities/reader/reader';
import { usePracticeViewModel } from '../hook';
import { render } from '../../../../../test-utils/render';

let mockFocused = true;
const mockList = jest.fn();
const mockRead = jest.fn();
let mockLibrary = { list: mockList };
let mockReader = { read: mockRead };
jest.mock('@react-navigation/native', () => ({
  useIsFocused: () => mockFocused,
  useNavigation: () => ({ navigate: jest.fn() }),
}));
jest.mock('@/presentation/hooks/use-library', () => ({
  useLibrary: () => mockLibrary,
}));
jest.mock('@/presentation/hooks/use-reader', () => ({
  useReader: () => mockReader,
}));

beforeEach(() => {
  mockList.mockReset();
  mockRead.mockReset();
  mockLibrary = { list: mockList };
  mockReader = { read: mockRead };
  mockFocused = true;
});

test('tab and detail round trips retain the selected sentence during revalidation', async () => {
  const document: ReaderDocument = {
    id: 'reading',
    title: 'Reading',
    contentVersion: 1,
    readingFontSize: 18,
    readingLineSpacing: 'standard',
    currentSegmentId: 'a',
    segments: [
      { id: 'a', text: 'First sentence.' },
      { id: 'b', text: 'Another sentence.' },
    ],
    annotations: [],
  };
  mockList.mockResolvedValue({
    kind: 'right',
    value: [{ id: 'reading', title: 'Reading' }],
  });
  mockRead.mockResolvedValueOnce({ kind: 'right', value: document });
  let model!: ReturnType<typeof usePracticeViewModel>;
  let focus!: (value: boolean) => void;
  function Harness() {
    const [focused, setFocused] = useState(true);
    focus = setFocused;
    mockFocused = focused;
    model = usePracticeViewModel();
    return null;
  }
  await render(<Harness />);
  await act(async () => model.selectSegment('b'));
  expect(model.selectedSegment?.id).toBe('b');
  let resolve!: (value: unknown) => void;
  mockRead.mockImplementationOnce(
    () =>
      new Promise(done => {
        resolve = done;
      }),
  );
  await act(async () => focus(false));
  await act(async () => focus(true));
  expect(model.loadingSegments).toBe(false);
  expect(model.selectedSegment?.id).toBe('b');
  await act(async () => resolve({ kind: 'right', value: document }));
  expect(model.selectedSegment?.id).toBe('b');
  expect(mockRead).toHaveBeenCalledTimes(2);
});

test('a different workspace hides the old reading and cannot reuse its sentence selection', async () => {
  const document: ReaderDocument = {
    id: 'reading',
    title: 'Old workspace',
    contentVersion: 1,
    readingFontSize: 18,
    readingLineSpacing: 'standard',
    currentSegmentId: 'a',
    segments: [
      { id: 'a', text: 'First sentence.' },
      { id: 'b', text: 'Another sentence.' },
    ],
    annotations: [],
  };
  mockList.mockResolvedValue({
    kind: 'right',
    value: [{ id: 'reading', title: 'Old workspace' }],
  });
  mockRead.mockResolvedValue({ kind: 'right', value: document });
  let update!: () => void;
  let model!: ReturnType<typeof usePracticeViewModel>;
  function Harness() {
    const [, setRevision] = useState(0);
    update = () => setRevision(value => value + 1);
    model = usePracticeViewModel();
    return null;
  }
  await render(<Harness />);
  await act(async () => model.selectSegment('b'));
  let finishList!: (value: unknown) => void;
  let finishRead!: (value: unknown) => void;
  mockLibrary = {
    list: jest.fn(
      () =>
        new Promise(resolve => {
          finishList = resolve;
        }),
    ),
  };
  mockReader = {
    read: jest.fn(
      () =>
        new Promise(resolve => {
          finishRead = resolve;
        }),
    ),
  };
  await act(async () => update());
  expect(model.materials).toBeNull();
  expect(model.selectedSegment).toBeNull();
  await act(async () =>
    finishList({
      kind: 'right',
      value: [{ id: 'reading', title: 'New workspace' }],
    }),
  );
  expect(model.selectedSegment).toBeNull();
  await act(async () =>
    finishRead({
      kind: 'right',
      value: { ...document, title: 'New workspace' },
    }),
  );
  expect(model.selectedMaterial?.title).toBe('New workspace');
  expect(model.selectedSegment?.id).toBe('a');
});

test('returning after the selected reading was removed clears its cached sentences', async () => {
  const document: ReaderDocument = {
    id: 'reading',
    title: 'Reading',
    contentVersion: 1,
    readingFontSize: 18,
    readingLineSpacing: 'standard',
    currentSegmentId: 'a',
    segments: [{ id: 'a', text: 'First sentence.' }],
    annotations: [],
  };
  mockList.mockResolvedValue({
    kind: 'right',
    value: [{ id: 'reading', title: 'Reading' }],
  });
  mockRead.mockResolvedValue({ kind: 'right', value: document });
  let focus!: (value: boolean) => void;
  let model!: ReturnType<typeof usePracticeViewModel>;
  function Harness() {
    const [focused, setFocused] = useState(true);
    focus = setFocused;
    mockFocused = focused;
    model = usePracticeViewModel();
    return null;
  }
  await render(<Harness />);
  expect(model.selectedSegment?.id).toBe('a');
  await act(async () => focus(false));
  mockList.mockResolvedValueOnce({ kind: 'right', value: [] });
  await act(async () => focus(true));
  expect(model.materials).toEqual([]);
  expect(model.selectedMaterial).toBeNull();
  expect(model.selectedSegment).toBeNull();
  expect(model.segments).toEqual([]);
});
