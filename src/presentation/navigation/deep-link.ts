const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type StudyDeepLinkTarget =
  | {
      kind: 'reader';
      materialId: string;
      contentVersion?: number;
      profileId?: string;
    }
  | { kind: 'review' }
  | { kind: 'vocabulary'; vocabularyId?: string; profileId?: string }
  | { kind: 'library' }
  | { kind: 'today' };

const allowedQueryKeys: Record<StudyDeepLinkTarget['kind'], readonly string[]> =
  {
    reader: ['materialId', 'contentVersion', 'profileId'],
    review: [],
    vocabulary: ['vocabularyId', 'profileId'],
    library: [],
    today: [],
  };

/**
 * Parses and validates allowlisted `gstudy://` deep links from widgets and Live Activities.
 * Rejects unknown hosts, duplicate query parameters, unknown parameters, and invalid IDs/versions.
 */
export function parseStudyDeepLink(rawUrl: string): StudyDeepLinkTarget | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  const schemeMatch =
    /^([a-z][a-z0-9+.-]*):\/\/([^?#]*)(?:\?([^#]*))?(?:#.*)?$/i.exec(trimmed);
  if (!schemeMatch) return null;

  const scheme = schemeMatch[1].toLowerCase();
  if (scheme !== 'gstudy') return null;

  const hostAndPath = schemeMatch[2].replace(/\/+$/, '').toLowerCase();
  const kind = (
    ['reader', 'review', 'vocabulary', 'library', 'today'] as const
  ).find(candidate => candidate === hostAndPath);
  if (!kind) return null;

  const params = new Map<string, string>();
  const queryString = schemeMatch[3];
  if (queryString && queryString.length > 0) {
    const allowed = new Set(allowedQueryKeys[kind]);
    for (const part of queryString.split('&')) {
      if (!part) return null;
      const eq = part.indexOf('=');
      if (eq <= 0) return null;
      const key = decodeURIComponent(part.slice(0, eq));
      const value = decodeURIComponent(part.slice(eq + 1));
      if (!allowed.has(key) || params.has(key) || value.length === 0) {
        return null;
      }
      params.set(key, value);
    }
  }

  if (kind === 'reader') {
    const materialId = params.get('materialId');
    if (!materialId || !uuidPattern.test(materialId)) return null;
    const rawVersion = params.get('contentVersion');
    let contentVersion: number | undefined;
    if (rawVersion !== undefined) {
      if (!/^\d+$/.test(rawVersion)) return null;
      const parsed = Number(rawVersion);
      if (!Number.isSafeInteger(parsed) || parsed <= 0) return null;
      contentVersion = parsed;
    }
    const profileId = params.get('profileId');
    if (profileId !== undefined && !uuidPattern.test(profileId)) return null;
    return { kind: 'reader', materialId, contentVersion, profileId };
  }

  if (kind === 'vocabulary') {
    const vocabularyId = params.get('vocabularyId');
    if (vocabularyId !== undefined && !uuidPattern.test(vocabularyId)) {
      return null;
    }
    const profileId = params.get('profileId');
    if (profileId !== undefined && !uuidPattern.test(profileId)) return null;
    return { kind: 'vocabulary', vocabularyId, profileId };
  }

  return { kind };
}
