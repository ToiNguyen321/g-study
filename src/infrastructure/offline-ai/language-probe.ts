import type { InferenceSession, Tensor } from 'onnxruntime-common';

import { offlineInference } from './inference';

type ModelKind = 'context' | 'grammar' | 'nli';
type Session = Pick<
  InferenceSession,
  'inputNames' | 'outputNames' | 'run' | 'release'
>;
type Engine = {
  open(path: string): Promise<Session>;
  tensor(ids: readonly number[]): Tensor;
};
type ModelLease = {
  /** Already verified, app-private path from the resource owner, never UI input. */
  path: string;
  release(): Promise<void>;
};
type ProbeRequest = {
  model: ModelKind;
  ids: readonly number[];
  typeIds?: readonly number[];
};
type ProbeResult =
  | { kind: 'completed'; shape: readonly number[]; values: Float32Array }
  | {
      kind:
        | 'busy'
        | 'cancelled'
        | 'invalidInput'
        | 'invalidResponse'
        | 'unavailable';
    };

async function loadNativeOrt(): Promise<Engine> {
  const ort = await import('onnxruntime-react-native');
  return {
    open: path =>
      ort.InferenceSession.create(path, {
        executionProviders: ['cpu'],
        intraOpNumThreads: 2,
        interOpNumThreads: 1,
        executionMode: 'sequential',
      }),
    tensor: ids =>
      new ort.Tensor(
        'int64',
        BigInt64Array.from(ids, value => BigInt(value)),
        [1, ids.length],
      ),
  };
}

/** Native RN boundary for isolated T28 probes, not an enabled provider or grader.
 * Uses the installed ORT binding, one T24 lease, one session and CPU only. The
 * resource owner must verify pin/hash/generation and hold its file lease through
 * release. No URL/path enters the request. No model is loaded at composition.
 * Cancellation fences publication while run/release keep the lease until settled.
 * Always closes after a probe: idle-retention optimization needs device evidence.
 */
export function createLanguageModelProbe(
  resolve: (model: ModelKind, signal: AbortSignal) => Promise<ModelLease>,
  loadEngine: () => Promise<Engine> = loadNativeOrt,
) {
  return {
    async run(
      request: ProbeRequest,
      signal: AbortSignal,
    ): Promise<ProbeResult> {
      if (signal.aborted) return { kind: 'cancelled' };
      const ids = [...request.ids];
      const types = request.typeIds ? [...request.typeIds] : ids.map(() => 0);
      const limit = request.model === 'nli' ? 256 : 128;
      if (
        !['context', 'grammar', 'nli'].includes(request.model) ||
        ids.length < 2 ||
        ids.length > limit ||
        ids.some(id => !Number.isSafeInteger(id) || id < 0 || id >= 30522) ||
        types.length !== ids.length ||
        types.some(id => id !== 0 && id !== 1) ||
        (request.model === 'nli' && !request.typeIds)
      )
        return { kind: 'invalidInput' };
      const model = request.model;
      try {
        const job = await offlineInference.run(
          async active => {
            let file: ModelLease | undefined;
            let session: Session | undefined;
            const tensors: Tensor[] = [];
            const outputs: Tensor[] = [];
            try {
              file = await resolve(model, active);
              if (active.aborted) return { kind: 'cancelled' } as const;
              const engine = await loadEngine();
              if (active.aborted) return { kind: 'cancelled' } as const;
              session = await engine.open(file.path);
              if (active.aborted) return { kind: 'cancelled' } as const;
              if (
                session.inputNames.length !== 3 ||
                !['input_ids', 'attention_mask', 'token_type_ids'].every(name =>
                  session!.inputNames.includes(name),
                ) ||
                session.outputNames.length < 1
              )
                return { kind: 'invalidResponse' } as const;
              const makeTensor = (values: number[]) => {
                const value = engine.tensor(values);
                tensors.push(value);
                return value;
              };
              const feed = {
                input_ids: makeTensor(ids),
                attention_mask: makeTensor(ids.map(() => 1)),
                token_type_ids: makeTensor(types),
              };
              const result = await session.run(feed);
              outputs.push(...Object.values(result));
              if (active.aborted) return { kind: 'cancelled' } as const;
              const output = result[session.outputNames[0]];
              const shape =
                model === 'nli'
                  ? [1, 3]
                  : [1, ids.length, model === 'context' ? 384 : 1];
              if (
                !output ||
                output.type !== 'float32' ||
                JSON.stringify(output.dims) !== JSON.stringify(shape) ||
                !(output.data instanceof Float32Array) ||
                output.data.length !==
                  shape.reduce((size, dim) => size * dim, 1) ||
                output.data.some(value => !Number.isFinite(value))
              )
                return { kind: 'invalidResponse' } as const;
              return {
                kind: 'completed',
                shape,
                values: output.data.slice(),
              } as const;
            } finally {
              try {
                for (const tensor of new Set([...outputs, ...tensors]))
                  tensor.dispose();
              } finally {
                try {
                  await session?.release();
                } finally {
                  await file?.release();
                }
              }
            }
          },
          signal,
          'language-probe',
        );
        return job.kind === 'completed'
          ? job.value
          : { kind: job.kind === 'busy' ? 'busy' : 'cancelled' };
      } catch {
        return { kind: signal.aborted ? 'cancelled' : 'unavailable' };
      }
    },
  };
}
