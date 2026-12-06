/** Device-local evidence derived from the existing owner, never a verified entitlement or enrollment date. */
export type LocalIdentityEvidence = {
  ownerId: string;
  firstLocalSeenAt: string | null;
  firstObservedAppVersion: string | null;
  accountId: string | null;
  evidenceSource: 'localProfile';
};

/** Accepts canonical UTC evidence only; malformed/missing dates remain unknown rather than becoming today. */
export function utcEvidenceTime(value: unknown): number | null {
  if (typeof value !== 'string') return null;
  const milliseconds = Date.parse(value);
  if (!Number.isFinite(milliseconds)) return null;
  const canonical = new Date(milliseconds).toISOString();
  return value === canonical || value === canonical.replace('.000Z', 'Z')
    ? milliseconds
    : null;
}

/** Reuses owner identity; it never generates IDs, consults the clock, infers a plan or invents installation version. */
export function localIdentityEvidence(profile: {
  id: string;
  createdAt: unknown;
}): LocalIdentityEvidence {
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(profile.id))
    throw new Error('Invalid local owner identity.');
  return {
    ownerId: profile.id,
    firstLocalSeenAt:
      utcEvidenceTime(profile.createdAt) !== null &&
      typeof profile.createdAt === 'string'
        ? profile.createdAt
        : null,
    // There is no persisted, runtime-observed build evidence or remote account linkage in P0.
    firstObservedAppVersion: null,
    accountId: null,
    evidenceSource: 'localProfile',
  };
}
