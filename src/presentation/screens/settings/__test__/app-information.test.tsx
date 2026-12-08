import { Text as NativeText } from 'react-native';
import { offlineTranslationModels } from '@/di/offline-translation';

import { LicenseNotices } from '../components/app-information/license-notices';
import { AboutHighlights } from '../components/app-information/about-highlights';
import cmudict from '../components/app-information/notices.json';
import { findNative, press, render } from '../../../../../test-utils/render';

jest.mock('@/di/offline-translation', () => ({
  offlineTranslationModels: { available: false },
}));

test.each([false, true])(
  'About promotes offline translation only when the binary supports it (%s)',
  async available => {
    jest.replaceProperty(offlineTranslationModels, 'available', available);
    const root = await render(<AboutHighlights />);
    expect(findNative(root, 'settings.about.highlight.offline')).toHaveLength(
      available ? 1 : 0,
    );
    for (const id of ['content', 'practice', 'review', 'local']) {
      expect(findNative(root, `settings.about.highlight.${id}`)).toHaveLength(
        1,
      );
    }
  },
);

test('licenses open as one document without library rows or search and preserve original notices', async () => {
  const root = await render(<LicenseNotices />);
  expect(findNative(root, 'settings.about.license.content')).toHaveLength(0);
  await press(findNative(root, 'settings.about.licenses.toggle')[0]);
  expect(findNative(root, 'settings.about.licenses.search')).toHaveLength(0);
  expect(
    root.findAll(
      node =>
        typeof node.props.testID === 'string' &&
        node.props.testID.startsWith('settings.about.license.resource:'),
    ),
  ).toHaveLength(0);
  const content = findNative(root, 'settings.about.license.content')[0];
  const text = content
    .findAllByType(NativeText)
    .map(node => node.props.children)
    .join('\n');
  expect(text).toContain(cmudict.cmudict);
  expect(text).toContain('GNU GENERAL PUBLIC LICENSE');
  const originals = require('@/assets/legal/texts.json') as Record<
    string,
    string
  >;
  for (const original of Object.values(originals))
    expect(text).toContain(original);
  await press(findNative(root, 'settings.about.licenses.toggle')[0]);
  expect(findNative(root, 'settings.about.license.content')).toHaveLength(0);
});
