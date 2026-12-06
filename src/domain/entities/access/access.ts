/** Commercial vocabulary only; no current plan assigns features or quotas. */
export const accessPlans = ['free', 'gold', 'premium'] as const;
export type AccessPlan = (typeof accessPlans)[number];

/** Stable keys for capabilities already present. Access does not imply native/model/provider readiness. */
export const accessFeatureKeys = Object.freeze([
  'library.materials',
  'reader.reading',
  'vocabulary.manage',
  'vocabulary.import',
  'decks.custom',
  'review.flashcards',
  'practice.translation',
  'practice.dictation',
  'practice.speaking',
  'progress.summary',
  'learning.catalog',
  'learning.placement',
  'dictionary.full',
  'audio.offline',
  'ai.assistance',
  'backup.export',
  'backup.restore',
] as const);
export type AccessFeatureKey = (typeof accessFeatureKeys)[number];

export type AccessDecision =
  | {
      allowed: true;
      reason: 'monetizationDisabled';
      featureKey: AccessFeatureKey;
      policyVersion: string;
      limit: null;
      remaining: null;
    }
  | {
      allowed: false;
      reason: 'unknownFeature';
      policyVersion: string;
    };

/** Future verifier output, not a token and not proof by itself. Never deserialize this from learning backups.
 * Legacy feature lists are the promised snapshot; there is no implicit grant for future features or plans.
 */
export type VerifiedGrantFacts = {
  grantId: string;
  subjectId: string;
  policyVersion: string;
  featureKeys: readonly AccessFeatureKey[];
  issuedAt: string;
  status: 'active' | 'revoked';
} & (
  | { source: 'legacy'; expiresAt: null }
  | { source: 'purchase'; expiresAt: string | null }
);
