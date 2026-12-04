import type { StudyWidgetPrivacyState } from '@/domain/entities/widget/study-widget';
import { WidgetSettings } from '@/presentation/screens/settings/components/widget-settings';

import { findNative, press, render } from '../../../../../test-utils/render';

function makePrivacy(
  overrides: Partial<StudyWidgetPrivacyState> = {},
): StudyWidgetPrivacyState {
  return {
    supported: true,
    liveActivitySupported: true,
    liveActivityEnabled: true,
    liveActivityAuthorized: true,
    lockContentPersisted: false,
    runtimeGrantActive: false,
    lockContentAllowed: false,
    needsReconfirm: false,
    privacyEpoch: 1,
    appGroupAvailable: true,
    pendingError: false,
    ...overrides,
  };
}

describe('WidgetSettings (S17)', () => {
  it('renders nothing when widgets/live activity are unsupported', async () => {
    const root = await render(
      <WidgetSettings
        privacy={makePrivacy({ supported: false })}
        saving={false}
        error={false}
        onSelectLiveActivity={jest.fn()}
        onSelectLockContent={jest.fn()}
        onConfirmLockContent={jest.fn()}
      />,
    );
    expect(findNative(root, 'settings.widgets.card')).toHaveLength(0);
  });

  it('toggles Live Activity and Lock Screen study content cleanly', async () => {
    const onSelectLiveActivity = jest.fn();
    const onSelectLockContent = jest.fn();
    const onConfirmLockContent = jest.fn();

    const root = await render(
      <WidgetSettings
        privacy={makePrivacy()}
        saving={false}
        error={false}
        onSelectLiveActivity={onSelectLiveActivity}
        onSelectLockContent={onSelectLockContent}
        onConfirmLockContent={onConfirmLockContent}
      />,
    );

    expect(findNative(root, 'settings.widgets.card')).toHaveLength(1);
    expect(findNative(root, 'settings.widget.reconfirm')).toHaveLength(0);

    await press(findNative(root, 'settings.widget.liveActivity.off')[0]);
    expect(onSelectLiveActivity).toHaveBeenCalledWith(false);

    await press(findNative(root, 'settings.widget.lockContent.on')[0]);
    expect(onSelectLockContent).toHaveBeenCalledWith(true);
  });

  it('displays cold-start reconfirm prompt and error banner when flagged', async () => {
    const onSelectLockContent = jest.fn();
    const onConfirmLockContent = jest.fn();

    const root = await render(
      <WidgetSettings
        privacy={makePrivacy({
          lockContentPersisted: true,
          lockContentAllowed: false,
          needsReconfirm: true,
          pendingError: true,
        })}
        saving={false}
        error={false}
        onSelectLiveActivity={jest.fn()}
        onSelectLockContent={onSelectLockContent}
        onConfirmLockContent={onConfirmLockContent}
      />,
    );

    expect(findNative(root, 'settings.widget.reconfirm')).toHaveLength(1);
    expect(findNative(root, 'settings.widget.error')).toHaveLength(1);

    await press(findNative(root, 'settings.widget.lockContent.confirm')[0]);
    expect(onConfirmLockContent).toHaveBeenCalledTimes(1);

    await press(findNative(root, 'settings.widget.lockContent.turnOff')[0]);
    expect(onSelectLockContent).toHaveBeenCalledWith(false);
  });
});
