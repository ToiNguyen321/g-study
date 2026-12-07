import { AppState } from 'react-native';
import { Tensor } from 'onnxruntime-common';
import type { InferenceSession } from 'onnxruntime-common';

import { createLanguageModelProbe } from '../language-probe';
import { offlineInference } from '../inference';

const previous = AppState.currentState;
beforeEach(() => {
  AppState.currentState = 'active';
});
afterEach(() => {
  offlineInference.cancel();
  AppState.currentState = previous;
});
const request = {
  model: 'nli' as const,
  ids: [101, 7592, 102, 2088, 102],
  typeIds: [0, 0, 0, 1, 1],
};

function fixture() {
  let capturedTypes: BigInt64Array | undefined;
  const releaseFile = jest.fn(async () => {});
  const releaseSession = jest.fn(async () => {});
  const run = jest.fn(async (feeds: InferenceSession.FeedsType) => {
    const types = feeds.token_type_ids.data;
    if (!(types instanceof BigInt64Array))
      throw Error('Expected native int64 segment IDs');
    // Snapshot at the SDK boundary: the adapter correctly disposes input tensors
    // before it returns, so inspecting their data after completion is invalid.
    capturedTypes = types.slice();
    return {
      logits: new Tensor('float32', new Float32Array([1, 2, 3]), [1, 3]),
    };
  });
  const resolve = jest.fn(async () => ({
    path: '/private/verified-qa/model.onnx',
    release: releaseFile,
  }));
  const open = jest.fn(async () => ({
    inputNames: ['input_ids', 'attention_mask', 'token_type_ids'],
    outputNames: ['logits'],
    run,
    release: releaseSession,
  }));
  const probe = createLanguageModelProbe(resolve, async () => ({
    open,
    tensor: ids =>
      new Tensor(
        'int64',
        BigInt64Array.from(ids, x => BigInt(x)),
        [1, ids.length],
      ),
  }));
  return {
    probe,
    resolve,
    open,
    run,
    releaseFile,
    releaseSession,
    capturedTypes: () => capturedTypes,
  };
}
it('loads lazily, uses correct pair tensors, validates shape and releases session before the file', async () => {
  const value = fixture();
  expect(value.resolve).not.toHaveBeenCalled();
  expect(await value.probe.run(request, new AbortController().signal)).toEqual({
    kind: 'completed',
    shape: [1, 3],
    values: new Float32Array([1, 2, 3]),
  });
  expect(value.capturedTypes()).toEqual(
    BigInt64Array.from([0n, 0n, 0n, 1n, 1n]),
  );
  expect(value.releaseSession.mock.invocationCallOrder[0]).toBeLessThan(
    value.releaseFile.mock.invocationCallOrder[0],
  );
});
it('retains the heavy lease until a canceled native run really settles and never publishes it', async () => {
  const value = fixture();
  let complete!: () => void;
  let begun!: () => void;
  const started = new Promise<void>(r => {
    begun = r;
  });
  value.run.mockImplementation(async () => {
    begun();
    await new Promise<void>(r => {
      complete = r;
    });
    return {
      logits: new Tensor('float32', new Float32Array([1, 2, 3]), [1, 3]),
    };
  });
  const controller = new AbortController();
  const pending = value.probe.run(request, controller.signal);
  await started;
  controller.abort();
  expect(await value.probe.run(request, new AbortController().signal)).toEqual({
    kind: 'busy',
  });
  expect(value.releaseSession).not.toHaveBeenCalled();
  complete();
  expect(await pending).toEqual({ kind: 'cancelled' });
  expect(value.releaseSession).toHaveBeenCalledTimes(1);
  expect(value.releaseFile).toHaveBeenCalledTimes(1);
});
it('rejects invalid requests and malformed native outputs without leaking resources', async () => {
  const value = fixture();
  expect(
    await value.probe.run(
      { ...request, typeIds: [1] },
      new AbortController().signal,
    ),
  ).toEqual({ kind: 'invalidInput' });
  expect(value.resolve).not.toHaveBeenCalled();
  value.run.mockResolvedValue({
    logits: new Tensor('float32', new Float32Array([NaN, 0, 0]), [1, 3]),
  });
  expect(await value.probe.run(request, new AbortController().signal)).toEqual({
    kind: 'invalidResponse',
  });
  expect(value.releaseFile).toHaveBeenCalledTimes(1);
});
