/** Publisher-controlled destinations only. Remote metadata cannot supply or override Store URLs. */
export const storeLinks: { ios: string | null; android: string | null } = {
  ios: null,
  android: null,
};

export function configuredStoreUrl(platform: string): string | null {
  if (
    platform === 'ios' &&
    storeLinks.ios &&
    /^https:\/\/apps\.apple\.com\/(?:[a-z]{2}\/)?app\/[a-zA-Z0-9_-]+\/id\d+$/.test(
      storeLinks.ios,
    )
  )
    return storeLinks.ios;
  if (
    platform === 'android' &&
    storeLinks.android ===
      'https://play.google.com/store/apps/details?id=com.danik.gstudy'
  )
    return storeLinks.android;
  return null;
}
