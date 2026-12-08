import { useState } from 'react';
import { Alert } from 'react-native';
import { act } from 'react-test-renderer';
import { ResourcePreparation } from '../components/resource-preparation';
import { pronunciationResources } from '@/di/pronunciation';
import { translate } from '@/locales/i18n';
import { findNative, press, render } from '../../../../../test-utils/render';

let mockTranslationReady = false;
let mockVoiceReady = false;
let mockPronunciationReady = false;
const mockTranslationDownload = jest.fn();
const mockVoiceInstall = jest.fn();
const mockPronunciationInstall = jest.fn();
const mockTts = {
  models: async () => ({
    kind: 'right',
    value: [{ id: 'NanoInt8', downloadBytes: 1024, installed: mockVoiceReady }],
  }),
  install: (...args: unknown[]) => mockVoiceInstall(...args),
};
jest.mock('@/presentation/hooks/use-offline-tts', () => ({
  useOfflineTts: () => mockTts,
}));
jest.mock('@/di/offline-translation', () => ({
  offlineTranslationModels: {
    available: true,
    status: async () => ({
      kind: 'right',
      value: { supported: true, ready: mockTranslationReady, model: 'qa' },
    }),
    subscribe: () => () => {},
    download: (...args: unknown[]) => mockTranslationDownload(...args),
  },
}));
jest.mock('@/di/pronunciation', () => ({
  pronunciationResources: {
    runtime: { available: true },
    preparing: false,
    qaPreview: false,
    downloadBytes: 2048,
    status: async () => ({
      supported: true,
      resource: mockPronunciationReady ? 'ready' : 'missing',
    }),
    install: (...args: unknown[]) => mockPronunciationInstall(...args),
  },
}));

beforeEach(() => {
  mockTranslationReady = mockVoiceReady = mockPronunciationReady = false;
  mockTranslationDownload.mockReset().mockImplementation(async () => {
    mockTranslationReady = true;
    return { kind: 'right', value: undefined };
  });
  mockVoiceInstall.mockReset().mockImplementation(async () => {
    mockVoiceReady = true;
    return { kind: 'right', value: undefined };
  });
  mockPronunciationInstall.mockReset().mockImplementation(async () => {
    mockPronunciationReady = true;
    return 'ready';
  });
});
afterEach(() => jest.restoreAllMocks());

async function tap(root: Awaited<ReturnType<typeof render>>, id: string) {
  await press(findNative(root, id)[0]);
}
async function confirm(
  spy: jest.SpyInstance<void, Parameters<typeof Alert.alert>>,
) {
  const buttons = spy.mock.calls.at(-1)?.[2];
  expect(buttons).toHaveLength(2);
  await act(async () => {
    buttons?.[1].onPress?.();
  });
}

test('opening is metadata only; installed packs cannot be selected or downloaded again', async () => {
  mockTranslationReady = mockVoiceReady = true;
  const finish = jest.fn(async () => {});
  const root = await render(
    <ResourcePreparation
      back={jest.fn()}
      finish={finish}
      finishing={false}
      error={false}
    />,
  );
  for (const id of ['translation', 'voice'])
    expect(
      findNative(root, `onboarding.resources.${id}`)[0].props
        .accessibilityState,
    ).toMatchObject({ disabled: true });
  expect(findNative(root, 'onboarding.resources.download')).toHaveLength(0);
  expect(mockTranslationDownload).not.toHaveBeenCalled();
  expect(mockVoiceInstall).not.toHaveBeenCalled();
  expect(mockPronunciationInstall).not.toHaveBeenCalled();
  await tap(root, 'onboarding.resources.continue');
  expect(finish).toHaveBeenCalledTimes(1);
});

test('only selected packs download after confirmation; cancel starts nothing', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const root = await render(
    <ResourcePreparation
      back={jest.fn()}
      finish={async () => {}}
      finishing={false}
      error={false}
    />,
  );
  await tap(root, 'onboarding.resources.translation');
  await tap(root, 'onboarding.resources.voice');
  await tap(root, 'onboarding.resources.download');
  expect(mockTranslationDownload).not.toHaveBeenCalled();
  await act(async () => {
    alert.mock.calls[0][2]?.[0].onPress?.();
  });
  expect(mockVoiceInstall).not.toHaveBeenCalled();
  await tap(root, 'onboarding.resources.download');
  await confirm(alert);
  expect(mockTranslationDownload).toHaveBeenCalledWith(true);
  expect(mockVoiceInstall).toHaveBeenCalledTimes(1);
  expect(mockPronunciationInstall).not.toHaveBeenCalled();
  expect(
    findNative(root, 'onboarding.resources.translation')[0].props
      .accessibilityRole,
  ).toBe('text');
  expect(findNative(root, 'onboarding.resources.download')).toHaveLength(0);
});

test('failure can retry and never disables entry to learning', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  mockTranslationDownload.mockResolvedValueOnce({
    kind: 'left',
    error: { code: 'downloadFailed' },
  });
  const root = await render(
    <ResourcePreparation
      back={jest.fn()}
      finish={async () => {}}
      finishing={false}
      error={false}
    />,
  );
  await tap(root, 'onboarding.resources.translation');
  await tap(root, 'onboarding.resources.download');
  await confirm(alert);
  expect(findNative(root, 'onboarding.resources.retry')).toHaveLength(1);
  expect(
    findNative(root, 'onboarding.resources.continue')[0].props
      .accessibilityState.disabled,
  ).toBe(false);
  await tap(root, 'onboarding.resources.download');
  await confirm(alert);
  expect(mockTranslationDownload).toHaveBeenCalledTimes(2);
  expect(findNative(root, 'onboarding.resources.retry')).toHaveLength(0);
});

test('pronunciation shows measured bytes and real verification phase before it is ready', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  let resolve!: (value: string) => void;
  mockPronunciationInstall.mockImplementationOnce(
    () =>
      new Promise(done => {
        resolve = done;
      }),
  );
  const root = await render(
    <ResourcePreparation
      back={jest.fn()}
      finish={async () => {}}
      finishing={false}
      error={false}
    />,
  );
  await tap(root, 'onboarding.resources.pronunciation');
  await tap(root, 'onboarding.resources.download');
  await confirm(alert);
  const [, cellular, phase, progress] = mockPronunciationInstall.mock.calls[0];
  expect(cellular).toBe(true);
  await act(async () => {
    progress({ completed: 1024, total: 2048, unit: 'bytes' });
  });
  expect(
    findNative(root, 'onboarding.resources.progress.pronunciation.bar')[0].props
      .accessibilityValue.now,
  ).toBe(50);
  await act(async () => {
    phase('verifying');
  });
  expect(
    findNative(root, 'onboarding.resources.progress.pronunciation'),
  ).toHaveLength(0);
  expect(
    findNative(root, 'onboarding.resources.continue')[0].props
      .accessibilityState.disabled,
  ).toBe(false);
  await act(async () => {
    mockPronunciationReady = true;
    resolve('ready');
  });
  expect(
    findNative(root, 'onboarding.resources.pronunciation')[0].props
      .accessibilityState,
  ).toMatchObject({ disabled: true });
});

test('entering a lesson detaches UI while confirmed downloads and the queue continue', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  let resolve!: (value: unknown) => void;
  mockTranslationDownload.mockImplementationOnce(
    () =>
      new Promise(done => {
        resolve = done;
      }),
  );
  function Harness() {
    const [open, setOpen] = useState(true);
    return open ? (
      <ResourcePreparation
        back={jest.fn()}
        finish={async () => {
          setOpen(false);
        }}
        finishing={false}
        error={false}
      />
    ) : null;
  }
  const root = await render(<Harness />);
  await tap(root, 'onboarding.resources.translation');
  await tap(root, 'onboarding.resources.voice');
  await tap(root, 'onboarding.resources.download');
  await confirm(alert);
  expect(mockVoiceInstall).not.toHaveBeenCalled();
  await tap(root, 'onboarding.resources.continue');
  expect(findNative(root, 'onboarding.resources.screen')).toHaveLength(0);
  await act(async () => {
    mockTranslationReady = true;
    resolve({ kind: 'right', value: undefined });
  });
  expect(mockVoiceInstall).toHaveBeenCalledTimes(1);
});

test('pronunciation remains hidden when its runtime quality gate is closed', async () => {
  jest.replaceProperty(pronunciationResources.runtime, 'available', false);
  const root = await render(
    <ResourcePreparation
      back={jest.fn()}
      finish={async () => {}}
      finishing={false}
      error={false}
    />,
  );
  expect(findNative(root, 'onboarding.resources.pronunciation')).toHaveLength(
    0,
  );
});

test.each([true, false])(
  'all installed packs show a ready screen with one learning action (pronunciation available: %s)',
  async available => {
    jest.replaceProperty(
      pronunciationResources.runtime,
      'available',
      available,
    );
    mockTranslationReady = mockVoiceReady = mockPronunciationReady = true;
    const finish = jest.fn(async () => {});
    const root = await render(
      <ResourcePreparation
        back={jest.fn()}
        finish={finish}
        finishing={false}
        error={false}
      />,
    );
    expect(
      findNative(root, 'onboarding.resources.heading')[0].props.children,
    ).toBe(translate('onboarding.resources.readyTitle'));
    expect(findNative(root, 'onboarding.resources.download')).toHaveLength(0);
    expect(
      findNative(root, 'onboarding.resources.continue')[0].props
        .accessibilityLabel,
    ).toBe(translate('onboarding.try'));
    expect(
      findNative(root, 'onboarding.resources.translation')[0].props
        .accessibilityRole,
    ).toBe('text');
    await tap(root, 'onboarding.resources.continue');
    expect(finish).toHaveBeenCalledTimes(1);
    expect(mockTranslationDownload).not.toHaveBeenCalled();
  },
);

test('the download flow changes immediately to ready when the last available pack finishes', async () => {
  jest.replaceProperty(pronunciationResources.runtime, 'available', false);
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const root = await render(
    <ResourcePreparation
      back={jest.fn()}
      finish={async () => {}}
      finishing={false}
      error={false}
    />,
  );
  await tap(root, 'onboarding.resources.translation');
  await tap(root, 'onboarding.resources.voice');
  await tap(root, 'onboarding.resources.download');
  await confirm(alert);
  expect(findNative(root, 'onboarding.resources.download')).toHaveLength(0);
  expect(
    findNative(root, 'onboarding.resources.heading')[0].props.children,
  ).toBe(translate('onboarding.resources.readyTitle'));
  expect(
    findNative(root, 'onboarding.resources.continue')[0].props
      .accessibilityLabel,
  ).toBe(translate('onboarding.try'));
});
