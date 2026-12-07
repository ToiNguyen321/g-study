import { isPronunciationJobId } from '@/domain/entities/pronunciation/pronunciation';

import { parsePronunciationDetails } from './validation';

/** Normalizes old Assessment rows to nullable acoustic columns and validates new
 * details before restore opens a mutation transaction. Future detail versions are
 * refused explicitly, not discarded together with their evidence.
 */
export function normalizePronunciationBackup(
  rows: {
    assessments: unknown;
    practiceAttempts: unknown;
    audioAssets: unknown;
  },
  schemaVersion: number,
  ownerId: string,
):
  | { kind: 'right'; assessments: Record<string, unknown>[] }
  | { kind: 'left'; code: 'invalidData' | 'unsupportedVersion' } {
  const fail = (code: 'invalidData' | 'unsupportedVersion' = 'invalidData') =>
    ({ kind: 'left', code } as const);
  if (
    !Array.isArray(rows.assessments) ||
    !Array.isArray(rows.practiceAttempts) ||
    !Array.isArray(rows.audioAssets)
  )
    return fail();
  const record = (value: unknown): value is Record<string, unknown> =>
    !!value && typeof value === 'object' && !Array.isArray(value);
  const attempts = new Map<string, Record<string, unknown>>();
  const assets = new Map<string, Record<string, unknown>>();
  for (const value of rows.practiceAttempts) {
    if (!record(value) || typeof value.id !== 'string') return fail();
    attempts.set(value.id, value);
  }
  for (const value of rows.audioAssets) {
    if (!record(value) || typeof value.id !== 'string') return fail();
    assets.set(value.id, value);
  }
  const assessments: Record<string, unknown>[] = [];
  const jobs = new Set<string>();
  for (const row of rows.assessments) {
    if (!record(row)) return fail();
    const jobId = row.pronunciation_job_id;
    const serialized = row.pronunciation_details;
    if (schemaVersion < 22) {
      if (jobId != null || serialized != null) return fail();
      assessments.push({
        ...row,
        pronunciation_job_id: null,
        pronunciation_details: null,
      });
      continue;
    }
    if (jobId === null && serialized === null) {
      assessments.push(row);
      continue;
    }
    if (
      typeof jobId !== 'string' ||
      !isPronunciationJobId(jobId) ||
      typeof serialized !== 'string' ||
      serialized.length > 131072 ||
      typeof row.attempt_id !== 'string' ||
      row.owner_id !== ownerId ||
      row.provider !== 'pronunciada'
    )
      return fail();
    let raw: unknown;
    try {
      raw = JSON.parse(serialized);
    } catch {
      return fail();
    }
    if (record(raw) && typeof raw.version === 'number' && raw.version > 1)
      return fail('unsupportedVersion');
    const attempt = attempts.get(row.attempt_id);
    const asset =
      attempt && typeof attempt.recording_asset_id === 'string'
        ? assets.get(attempt.recording_asset_id)
        : undefined;
    if (
      !attempt ||
      !asset ||
      attempt.owner_id !== ownerId ||
      asset.owner_id !== ownerId ||
      attempt.type !== 'speaking' ||
      attempt.status !== 'submitted' ||
      typeof attempt.reference_text !== 'string' ||
      typeof asset.duration_ms !== 'number' ||
      asset.kind !== 'recording' ||
      asset.material_id !== attempt.material_id ||
      asset.segment_id !== attempt.segment_id ||
      asset.content_version !== attempt.content_version
    )
      return fail();
    const details = parsePronunciationDetails(
      raw,
      attempt.reference_text,
      asset.duration_ms,
    );
    if (
      !details ||
      attempt.source_language !== details.locale ||
      !['readAloud', 'listenRepeat'].includes(String(attempt.speaking_mode)) ||
      row.model !== details.artifactVersion ||
      row.prompt_version !== details.scoringVersion ||
      row.schema_version !== 1 ||
      row.score !== details.rawScores.overall * 100 ||
      typeof row.metrics !== 'string'
    )
      return fail();
    try {
      const metrics: unknown = JSON.parse(row.metrics);
      if (
        !record(metrics) ||
        Object.keys(metrics).length !== 1 ||
        metrics.accuracy !== details.rawScores.accuracy * 100
      )
        return fail();
    } catch {
      return fail();
    }
    const key = JSON.stringify([ownerId, row.attempt_id, jobId]);
    if (jobs.has(key)) return fail();
    jobs.add(key);
    assessments.push(row);
  }
  return { kind: 'right', assessments };
}
