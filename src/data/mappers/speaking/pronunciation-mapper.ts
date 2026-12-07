import type { SqliteRow } from '@/data/datasources/local/sqlite/database';
import { readerText } from '@/data/mappers/reader/reader-mapper';
import { mapTranslationAssessment } from '@/data/mappers/translation/translation-mapper';
import type { SpeakingAttempt } from '@/domain/entities/speaking/speaking';
import type { PronunciationAssessment } from '@/domain/services/pronunciation';
import { parsePronunciationDetails } from '@/domain/use-cases/pronunciation/validation';
import { isPronunciationJobId } from '@/domain/entities/pronunciation/pronunciation';

/** Validates persisted acoustic evidence against its own submitted prompt/media,
 * then maps the existing Assessment payload without fabricating delivery metrics.
 */
export function mapPronunciationAssessment(
  row: SqliteRow,
  attempt: SpeakingAttempt,
): PronunciationAssessment {
  const assessment = mapTranslationAssessment(row);
  const jobId = readerText(row, 'pronunciation_job_id');
  const details = parsePronunciationDetails(
    JSON.parse(readerText(row, 'pronunciation_details')),
    attempt.referenceText,
    attempt.asset.durationMs,
  );
  if (
    !details ||
    !isPronunciationJobId(jobId) ||
    assessment.metadata.provider !== 'pronunciada' ||
    assessment.metadata.model !== details.artifactVersion ||
    assessment.metadata.promptVersion !== details.scoringVersion ||
    assessment.metadata.schemaVersion !== 1 ||
    assessment.output.score !== details.rawScores.overall * 100 ||
    assessment.output.metrics.accuracy !== details.rawScores.accuracy * 100 ||
    Object.keys(assessment.output.metrics).length !== 1
  )
    throw new Error('Invalid stored pronunciation assessment.');
  return { ...assessment, jobId, pronunciationDetails: details };
}
