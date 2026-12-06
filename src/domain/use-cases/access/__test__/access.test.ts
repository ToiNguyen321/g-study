import {
  accessFeatureKeys,
  accessPlans,
} from '@/domain/entities/access/access';
import type { VerifiedGrantFacts } from '@/domain/entities/access/access';
import {
  localIdentityEvidence,
  utcEvidenceTime,
} from '@/domain/entities/access/local-identity';
import { createEntitlementService, findVerifiedFeatureGrant } from '../access';

const subjectId = 'verified-subject-fixture';
const now = '2026-12-06T12:00:00.000Z';
const legacy: VerifiedGrantFacts = {
  grantId: 'legacy-fixture',
  subjectId,
  policyVersion: 'promised-features-v1',
  featureKeys: ['dictionary.full', 'vocabulary.import'],
  source: 'legacy',
  issuedAt: '2026-01-01T00:00:00.000Z',
  expiresAt: null,
  status: 'active',
};
const purchase: VerifiedGrantFacts = {
  grantId: 'purchase-fixture',
  subjectId,
  policyVersion: 'future-fixture-policy',
  featureKeys: ['dictionary.full', 'learning.catalog'],
  source: 'purchase',
  issuedAt: '2026-12-01T00:00:00.000Z',
  expiresAt: '2026-12-07T00:00:00.000Z',
  status: 'active',
};

describe('T22 P0 open access', () => {
  test('keeps every implemented feature open without identity, plan, grant, clock, quota or network', () => {
    const service = createEntitlementService();
    expect(accessPlans).toEqual(['free', 'gold', 'premium']);
    expect(service.policy.monetizationEnabled).toBe(false);
    for (const featureKey of accessFeatureKeys) {
      expect(service.getAccess(featureKey)).toEqual({
        allowed: true,
        reason: 'monetizationDisabled',
        featureKey,
        policyVersion: 'gstudy-open-v1',
        limit: null,
        remaining: null,
      });
    }
    expect(Object.isFrozen(service.policy)).toBe(true);
  });

  test('unknown keys do not advertise a capability that has not been implemented', () => {
    expect(
      createEntitlementService().getAccess('future.unimplemented'),
    ).toEqual({
      allowed: false,
      reason: 'unknownFeature',
      policyVersion: 'gstudy-open-v1',
    });
  });

  test('old, edited or missing local dates cannot create a trusted legacy or Premium claim', () => {
    const id = '00000000-0000-4000-8000-000000000001';
    for (const createdAt of [
      '1900-01-01T00:00:00.000Z',
      now,
      null,
      'invalid',
    ]) {
      const identity = localIdentityEvidence({ id, createdAt });
      expect(identity.ownerId).toBe(id);
      expect(identity.firstObservedAppVersion).toBeNull();
      expect(identity.accountId).toBeNull();
      expect(identity).not.toHaveProperty('plan');
      expect(identity).not.toHaveProperty('legacyGrant');
      expect(
        findVerifiedFeatureGrant('dictionary.full', null, [], now),
      ).toBeNull();
    }
  });

  test('does not normalize malformed evidence into a plausible enrollment date', () => {
    expect(utcEvidenceTime('2026-02-31T00:00:00.000Z')).toBeNull();
    expect(utcEvidenceTime('2026-12-06T12:00:00+07:00')).toBeNull();
    expect(utcEvidenceTime('2026-12-06T12:00:00Z')).toBe(Date.parse(now));
    expect(() =>
      localIdentityEvidence({ id: 'device-serial', createdAt: now }),
    ).toThrow();
  });
});

describe('T22 future verified-grant rules — fixtures only, no billing/enrollment', () => {
  test('legacy feature rights survive subscription expiry without adding future features', () => {
    const afterExpiry = '2027-01-01T00:00:00.000Z';
    expect(
      findVerifiedFeatureGrant(
        'dictionary.full',
        subjectId,
        [purchase, legacy],
        afterExpiry,
      ),
    ).toEqual(legacy);
    expect(
      findVerifiedFeatureGrant(
        'learning.catalog',
        subjectId,
        [purchase, legacy],
        afterExpiry,
      ),
    ).toBeNull();
    expect(
      findVerifiedFeatureGrant('learning.placement', subjectId, [legacy], now),
    ).toBeNull();
  });

  test('unions explicit rights and prefers the promised legacy source for overlapping features', () => {
    expect(
      findVerifiedFeatureGrant(
        'dictionary.full',
        subjectId,
        [purchase, legacy],
        now,
      )?.source,
    ).toBe('legacy');
    expect(
      findVerifiedFeatureGrant(
        'learning.catalog',
        subjectId,
        [legacy, purchase],
        now,
      )?.source,
    ).toBe('purchase');
  });

  test('rejects different subjects, revoked grants, future issuance and expiry boundaries', () => {
    expect(
      findVerifiedFeatureGrant(
        'dictionary.full',
        'other-subject',
        [legacy, purchase],
        now,
      ),
    ).toBeNull();
    expect(
      findVerifiedFeatureGrant(
        'dictionary.full',
        subjectId,
        [{ ...legacy, status: 'revoked' }],
        now,
      ),
    ).toBeNull();
    expect(
      findVerifiedFeatureGrant(
        'dictionary.full',
        subjectId,
        [{ ...legacy, issuedAt: '2027-01-01T00:00:00.000Z' }],
        now,
      ),
    ).toBeNull();
    expect(
      findVerifiedFeatureGrant(
        'learning.catalog',
        subjectId,
        [purchase],
        purchase.expiresAt!,
      ),
    ).toBeNull();
    expect(
      findVerifiedFeatureGrant(
        'learning.catalog',
        subjectId,
        [{ ...purchase, expiresAt: 'invalid' }],
        now,
      ),
    ).toBeNull();
    expect(
      findVerifiedFeatureGrant(
        'dictionary.full',
        subjectId,
        [legacy],
        'invalid',
      ),
    ).toBeNull();
  });
});
