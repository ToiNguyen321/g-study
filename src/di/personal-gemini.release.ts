import { aiFailure } from '@/domain/entities/ai/ai';
import nativeGemini from '@/specs/NativeGStudyGemini';

import { geminiSample } from './gemini-sample';
import type { createPersonalGemini } from './personal-gemini';

export { geminiSample };

/** Production composition retains the native hash used by legacy audio addresses. */
export const personalGemini: ReturnType<typeof createPersonalGemini> = {
  async configuration() {
    return aiFailure('unavailable');
  },
  async save() {
    return aiFailure('unavailable');
  },
  async remove() {
    return aiFailure('unavailable');
  },
  digest(input) {
    return nativeGemini
      ? nativeGemini.digest(input)
      : Promise.reject(new Error('Native digest unavailable.'));
  },
  async studyReport() {
    return aiFailure('unavailable');
  },
  async service() {
    return null;
  },
};
