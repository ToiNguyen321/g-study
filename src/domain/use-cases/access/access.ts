import { accessFeatureKeys } from '@/domain/entities/access/access';
import type {
  AccessDecision,
  AccessFeatureKey,
  VerifiedGrantFacts,
} from '@/domain/entities/access/access';
import { utcEvidenceTime } from '@/domain/entities/access/local-identity';

export type EntitlementService = ReturnType<typeof createEntitlementService>;

/** P0 is intentionally not configurable to paid mode; a future owner-approved implementation must replace this policy. */
export const openAccessPolicy = Object.freeze({
  policyVersion: 'gstudy-open-v1',
  monetizationEnabled: false as const,
});

/** All implemented features remain open, including offline/unknown identity. No I/O, local timestamps or claimed plan are consulted.
 * Unknown keys are configuration errors, not paywalls. Feature owners still check actual capability and consent.
 */
export function createEntitlementService() {
  return Object.freeze({
    policy: openAccessPolicy,
    getAccess(featureKey: string): AccessDecision {
      const known = accessFeatureKeys.find(key => key === featureKey);
      if (!known)
        return {
          allowed: false,
          reason: 'unknownFeature',
          policyVersion: openAccessPolicy.policyVersion,
        };
      return {
        allowed: true,
        reason: 'monetizationDisabled',
        featureKey: known,
        policyVersion: openAccessPolicy.policyVersion,
        limit: null,
        remaining: null,
      };
    },
  });
}

/** Pure future-policy rule for already verified facts; this does NOT verify a receipt, signature or enrollment.
 * Not wired into P0 access. A future adapter must supply subject-bound verified facts and trusted time;
 * local identity dates, device clock, user-provided plan and imported backups are not grant sources.
 * Legacy rights survive plan changes, and only include the explicitly promised feature list.
 */
export function findVerifiedFeatureGrant(
  featureKey: AccessFeatureKey,
  subjectId: string | null,
  grants: readonly VerifiedGrantFacts[],
  verifiedNow: string,
): VerifiedGrantFacts | null {
  const current = utcEvidenceTime(verifiedNow);
  if (!subjectId || current === null) return null;
  const matching = grants.filter(grant => {
    const issued = utcEvidenceTime(grant.issuedAt);
    if (
      !grant.grantId ||
      !grant.policyVersion ||
      grant.subjectId !== subjectId ||
      grant.status !== 'active' ||
      !grant.featureKeys.includes(featureKey) ||
      issued === null ||
      issued > current
    )
      return false;
    if (grant.source === 'legacy') return grant.expiresAt === null;
    if (grant.source !== 'purchase') return false;
    if (grant.expiresAt === null) return true;
    const expires = utcEvidenceTime(grant.expiresAt);
    return expires !== null && expires > issued && expires > current;
  });
  return (
    matching.find(grant => grant.source === 'legacy') ?? matching[0] ?? null
  );
}
