import { aiFailure } from '@/domain/entities/ai/ai';
import type { AiResult } from '@/domain/entities/ai/ai';

type Work = (signal: AbortSignal) => Promise<AiResult<unknown>>;
type Flight = {
  controller: AbortController;
  promise: Promise<AiResult<unknown>>;
  consumers: number;
  finished: boolean;
};

/** A caller can cancel independently. The provider is aborted when the last caller leaves. */
export function createAiRequests(timeoutMs: number) {
  const flights = new Map<string, Flight>();

  function begin(key: string | null, work: Work): Flight {
    const controller = new AbortController();
    let timedOut = false;
    let interrupt = () => {};
    const stopped = new Promise<AiResult<unknown>>(resolve => {
      interrupt = () => resolve(aiFailure(timedOut ? 'timeout' : 'cancelled'));
      controller.signal.addEventListener('abort', interrupt, { once: true });
    });
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
    const execution = Promise.resolve()
      .then(() =>
        controller.signal.aborted ? stopped : work(controller.signal),
      )
      .catch(() => aiFailure('unavailable'));
    const flight: Flight = {
      controller,
      consumers: 0,
      finished: false,
      promise: Promise.race([execution, stopped]).finally(() => {
        flight.finished = true;
        clearTimeout(timer);
        controller.signal.removeEventListener('abort', interrupt);
        if (key !== null && flights.get(key) === flight) {
          flights.delete(key);
        }
      }),
    };
    if (key !== null) {
      flights.set(key, flight);
    }
    return flight;
  }

  return (key: string | null, signal: AbortSignal | undefined, work: Work) => {
    if (signal?.aborted) {
      return Promise.resolve(aiFailure('cancelled'));
    }
    const flight =
      (key !== null ? flights.get(key) : undefined) ?? begin(key, work);
    flight.consumers++;
    return new Promise<AiResult<unknown>>(resolve => {
      function finish(result: AiResult<unknown>) {
        signal?.removeEventListener('abort', cancel);
        resolve(result);
        flight.consumers--;
        if (flight.consumers === 0 && !flight.finished) {
          if (key !== null && flights.get(key) === flight) {
            flights.delete(key);
          }
          flight.controller.abort();
        }
      }
      let settled = false;
      function settle(result: AiResult<unknown>) {
        if (!settled) {
          settled = true;
          finish(result);
        }
      }
      function cancel() {
        settle(aiFailure('cancelled'));
      }
      signal?.addEventListener('abort', cancel, { once: true });
      flight.promise.then(settle);
    });
  };
}
