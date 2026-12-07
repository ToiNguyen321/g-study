import { OfflineResourceLinks } from '../components/offline-resource-links';
import { findNative, press, render } from '../../../../../test-utils/render';

test('the Settings resource group routes approved models and hides unapproved entries', async () => {
  const openModel = jest.fn();
  const openHidden = jest.fn();
  const openVoice = jest.fn();
  const root = await render(
    <OfflineResourceLinks
      openOfflineAudio={openVoice}
      openOfflineDictionary={() => {}}
      openLearningContent={() => {}}
      models={[
        {
          title: 'learning.offlineContent',
          icon: 'bookOpen',
          testID: 'settings.fixture.approved',
          onPress: openModel,
          capability: {
            enabledInBuild: true,
            supportedOnDevice: true,
            resource: 'missing',
          },
        },
        {
          title: 'learning.offlineContent',
          icon: 'bookOpen',
          testID: 'settings.fixture.unapproved',
          onPress: openHidden,
          capability: {
            enabledInBuild: false,
            supportedOnDevice: true,
            resource: 'missing',
          },
        },
      ]}
    />,
  );

  expect(findNative(root, 'settings.fixture.unapproved')).toHaveLength(0);
  await press(findNative(root, 'settings.fixture.approved')[0]);
  await press(findNative(root, 'settings.audio.offline')[0]);

  expect(openModel).toHaveBeenCalledTimes(1);
  expect(openHidden).not.toHaveBeenCalled();
  expect(openVoice).toHaveBeenCalledTimes(1);
});
