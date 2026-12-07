const text = { type: 'string', minLength: 1, maxLength: 1200 };
const issue = {
  type: 'object',
  additionalProperties: false,
  required: ['type', 'original', 'correction', 'explanation', 'severity'],
  properties: {
    type: { enum: ['grammar', 'vocabulary', 'translation', 'spelling'] },
    original: text,
    correction: text,
    explanation: text,
    severity: { enum: ['low', 'medium', 'high'] },
  },
};

/** Internal generation schemas; never persisted as a new Assessment format.
 * Refusals carry no model-produced payload. Scores stay unavailable until calibration.
 */
export function offlineLanguageSchema(
  task: 'explainVocabulary' | 'assessTranslation',
) {
  const properties =
    task === 'explainVocabulary'
      ? { meaning: text, example: text, exampleTranslation: text }
      : {
          summary: text,
          errors: { type: 'array', maxItems: 6, items: issue },
          suggestions: { type: 'array', maxItems: 4, items: text },
          correctedText: text,
        };
  const required =
    task === 'explainVocabulary'
      ? ['meaning']
      : ['summary', 'errors', 'suggestions'];
  return {
    oneOf: [
      {
        type: 'object',
        additionalProperties: false,
        required: ['status', ...required],
        properties: { status: { const: 'ok' }, ...properties },
      },
      {
        type: 'object',
        additionalProperties: false,
        required: ['status'],
        properties: { status: { enum: ['insufficient', 'unsafe'] } },
      },
    ],
  };
}
