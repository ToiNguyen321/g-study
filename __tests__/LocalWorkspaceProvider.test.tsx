import { act } from 'react-test-renderer';

import {
  LocalWorkspaceProvider,
  useLocalWorkspace,
  useLocalWorkspaceActions,
} from '@/app/local-workspace-provider';
import type { LocalWorkspace } from '@/domain/entities/local-profile/local-workspace';

import { render } from '../test-utils/render';

const record = {
  id: 'profile-a',
  ownerId: 'owner',
  createdAt: 'now',
  updatedAt: 'now',
  deletedAt: null,
  revision: 2,
};
const workspace: LocalWorkspace = {
  profile: { id: 'owner', createdAt: 'now' },
  languageProfile: {
    ...record,
    targetLanguage: 'en',
    explanationLanguage: 'vi',
    locale: 'en-US',
    dailyReviewGoal: 20,
    preferredVoice: null,
  },
  settings: {
    ...record,
    id: 'settings',
    activeLanguageProfileId: 'profile-a',
    aiEnabled: false,
    providerConfigId: null,
    uiLocale: 'vi',
    themeMode: 'system',
    autoSaveHighlightedVocabulary: false,
  },
};

test('ignores stale profile and older revision callbacks', async () => {
  let current = workspace;
  let update: (profile: LocalWorkspace['languageProfile']) => void = () => {};
  function Consumer() {
    current = useLocalWorkspace();
    update = useLocalWorkspaceActions().updateLanguageProfile;
    return null;
  }
  const initialize = async () => ({ kind: 'right' as const, value: workspace });
  await render(
    <LocalWorkspaceProvider
      initialize={initialize}
      renderFallback={content => content}
    >
      <Consumer />
    </LocalWorkspaceProvider>,
  );
  await act(async () =>
    update({ ...workspace.languageProfile, id: 'profile-b', revision: 3 }),
  );
  expect(current.languageProfile.id).toBe('profile-a');
  await act(async () =>
    update({ ...workspace.languageProfile, revision: 1, dailyReviewGoal: 3 }),
  );
  expect(current.languageProfile.dailyReviewGoal).toBe(20);
  await act(async () =>
    update({ ...workspace.languageProfile, revision: 3, dailyReviewGoal: 30 }),
  );
  expect(current.languageProfile.dailyReviewGoal).toBe(30);
});
