import { parseManifest } from '../contract';
import { remoteFixture } from '../../../../test-utils/remote-update-fixtures';

const play =
  'https://play.google.com/store/apps/details?id=com.danik.gstudy.en';
const appStore = 'https://apps.apple.com/vn/app/gstudy-english/id123456789';

function manifestWithLink(
  platform: 'ios' | 'android',
  storeUrl?: string | null,
) {
  const manifest = parseManifest(remoteFixture('manifest'));
  manifest.app[platform] = {
    latestVersion: '2.0.0',
    latestBuild: 2,
    ...(storeUrl === undefined ? {} : { storeUrl }),
  };
  return JSON.stringify(manifest);
}

describe('publisher Store destinations in downloaded metadata', () => {
  it.each([
    ['ios', appStore],
    ['ios', 'https://apps.apple.com/app/id123456789'],
    ['android', play],
    ['android', `${play}&hl=vi&gl=VN`],
  ] as const)(
    'retains the validated %s listing for the update action',
    (platform, url) => {
      expect(
        parseManifest(manifestWithLink(platform, url)).app[platform]?.storeUrl,
      ).toBe(url);
    },
  );

  it.each(['ios', 'android'] as const)(
    'keeps old %s manifests usable without a Store link',
    platform => {
      expect(
        parseManifest(manifestWithLink(platform)).app[platform]?.storeUrl,
      ).toBeUndefined();
      expect(
        parseManifest(manifestWithLink(platform, null)).app[platform]?.storeUrl,
      ).toBeNull();
    },
  );

  it.each([
    ['android', appStore],
    ['ios', play],
    [
      'android',
      'https://play.google.com/store/apps/details?id=com.danik.gstudy',
    ],
    ['android', 'https://play.google.com/store/apps/details?id=com.other.app'],
    ['android', `${play}&redirect=https://example.com`],
    ['android', `${play}\n`],
    [
      'android',
      'http://play.google.com/store/apps/details?id=com.danik.gstudy.en',
    ],
    [
      'android',
      'https://play.google.com.evil.test/store/apps/details?id=com.danik.gstudy.en',
    ],
    ['ios', 'https://apps.apple.com@evil.test/app/id123456789'],
    ['ios', 'file:///private/store-link'],
    ['ios', 'https://apps.apple.com/app/id123456789?redirect=evil'],
    ['ios', 'https://apps.apple.com/app/id123456789#redirect'],
  ] as const)(
    'rejects an unsafe or mismatched %s destination (%s)',
    (platform, url) => {
      expect(() => parseManifest(manifestWithLink(platform, url))).toThrow(
        'invalidStoreUrl',
      );
    },
  );
});
