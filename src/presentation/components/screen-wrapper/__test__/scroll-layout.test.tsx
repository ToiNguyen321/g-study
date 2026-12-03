import { ScrollView, StyleSheet, View } from 'react-native';

import { ScreenWrapper } from '@/presentation/components/screen-wrapper';

import { render } from '../../../../../test-utils/render';

test('ScreenWrapper puts the reading width and padding inside the scroll viewport', async () => {
  const root = await render(
    <ScreenWrapper scroll contentWidth="reader">
      <View />
    </ScreenWrapper>,
  );
  const {
    style,
    contentContainerStyle,
    automaticallyAdjustsScrollIndicatorInsets,
  } = root.findByType(ScrollView).props;

  expect(StyleSheet.flatten(style)).toEqual({ flex: 1 });
  expect(StyleSheet.flatten(contentContainerStyle)).toMatchObject({
    width: '100%',
    maxWidth: expect.any(Number),
    padding: { phone: expect.any(Number), tablet: expect.any(Number) },
  });
  expect(automaticallyAdjustsScrollIndicatorInsets).toBe(false);
});
