import { createOfflineTranslation } from '../offline-translation';
import { fakeOfflineTranslation } from '../../../../../test-utils/fake-offline-translation';

const scope = { ownerId: 'owner-qa', languageProfileId: 'profile-qa' };
const pair = { sourceLanguage: 'en-US', targetLanguage: 'vi' };

describe('offline translation rules', () => {
  it('keeps exact input, uses the selected direction and caches within the model generation', async () => {
    const fake = fakeOfflineTranslation();
    const service = createOfflineTranslation(
      scope,
      fake.runtime,
      () => () => true,
    );
    const signal = new AbortController().signal;
    const input = { ...pair, text: ' Hello world. ' };

    const translated = await service.translate(input, signal);
    expect(translated).toMatchObject({
      kind: 'right',
      value: {
        source: 'provider',
        metadata: {
          provider: 'google-mlkit',
          model: 'fixture-sdk:vi:revision-unknown',
        },
        output: { translatedText: 'Translated:  Hello world. ' },
      },
    });
    expect(fake.runtime.translate).toHaveBeenCalledWith(
      { text: input.text, sourceLanguage: 'en', targetLanguage: 'vi' },
      signal,
      'interactive',
    );
    await expect(service.translate(input, signal)).resolves.toMatchObject({
      value: { source: 'cache' },
    });
    expect(fake.runtime.translate).toHaveBeenCalledTimes(1);
    fake.changeModel();
    await service.translate(input, signal);
    expect(fake.runtime.translate).toHaveBeenCalledTimes(2);
    await service.translate(
      { text: 'Xin chào.', sourceLanguage: 'vi', targetLanguage: 'en' },
      signal,
    );
    expect(fake.runtime.translate).toHaveBeenLastCalledWith(
      { text: 'Xin chào.', sourceLanguage: 'vi', targetLanguage: 'en' },
      signal,
      'interactive',
    );
  });

  it('does not download on missing-model inference and rejects oversized input without truncation', async () => {
    const fake = fakeOfflineTranslation();
    fake.runtime.status.mockResolvedValueOnce({
      kind: 'right',
      value: { supported: true, ready: false, model: 'fixture-sdk' },
    });
    const service = createOfflineTranslation(
      scope,
      fake.runtime,
      () => () => true,
    );
    const signal = new AbortController().signal;

    await expect(
      service.translate({ ...pair, text: 'Hello.' }, signal),
    ).resolves.toMatchObject({ error: { code: 'modelMissing' } });
    await expect(
      service.translate({ ...pair, text: 'a'.repeat(2001) }, signal),
    ).resolves.toMatchObject({ error: { code: 'tooLong' } });
    expect(fake.runtime.download).not.toHaveBeenCalled();
    expect(fake.runtime.translate).not.toHaveBeenCalled();
  });

  it('rejects a stale native callback and does not cache it', async () => {
    const fake = fakeOfflineTranslation();
    let current = true;
    fake.runtime.translate.mockImplementationOnce(async () => {
      current = false;
      return { kind: 'right', value: 'stale' };
    });
    const service = createOfflineTranslation(
      scope,
      fake.runtime,
      () => () => current,
    );
    const input = { ...pair, text: 'Hello.' };
    const signal = new AbortController().signal;

    await expect(service.translate(input, signal)).resolves.toMatchObject({
      error: { code: 'cancelled' },
    });
    current = true;
    await expect(service.translate(input, signal)).resolves.toMatchObject({
      value: { source: 'provider' },
    });
    expect(fake.runtime.translate).toHaveBeenCalledTimes(2);
  });

  it('evicts old entries and does not reuse a cache across owners', async () => {
    const fake = fakeOfflineTranslation();
    const service = createOfflineTranslation(
      scope,
      fake.runtime,
      () => () => true,
    );
    const signal = new AbortController().signal;
    for (let index = 0; index < 65; index++)
      await service.translate({ ...pair, text: `Sentence ${index}.` }, signal);
    await service.translate({ ...pair, text: 'Sentence 0.' }, signal);
    expect(fake.runtime.translate).toHaveBeenCalledTimes(66);
    const other = createOfflineTranslation(
      { ...scope, ownerId: 'another-owner' },
      fake.runtime,
      () => () => true,
    );
    await other.translate({ ...pair, text: 'Sentence 0.' }, signal);
    expect(fake.runtime.translate).toHaveBeenCalledTimes(67);
  });
});
