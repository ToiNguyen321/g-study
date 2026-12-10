import { createLocalApp } from '@/di/local-app';
import { createSqliteTranslationRepository } from '@/data/repositories/translation/sqlite-translation-repository';
import { readReminderSources } from '../sources';
import { openTestDatabase } from '../../../../../test-utils/open-test-database';
it('uses committed completion only, fences scope/version/archive and treats an opened draft as unfinished', async () => {
  const connection = openTestDatabase(),
    now = () => new Date(2026, 11, 10, 10);
  try {
    const app = createLocalApp(async () => connection.database, now),
      workspace = await app.initialize();
    if (workspace.kind === 'left') throw workspace.error;
    const scope = {
      ownerId: workspace.value.profile.id,
      languageProfileId: workspace.value.languageProfile.id,
    };
    const saved = await app
      .library(scope)
      .save(
        { title: 'QA reminder', sourceText: 'I study every day.', tags: [] },
        null,
      );
    if (saved.kind === 'left') throw saved.error;
    const sources = await readReminderSources(
      connection.database,
      scope,
      now(),
    );
    const source = sources.find(
      s => s.source.materialId === saved.value.id,
    )!.source;
    const translation = createSqliteTranslationRepository(
      connection.database,
      scope,
      now,
    );
    const opened = await translation.open(
      source,
      { sourceLanguage: 'en', targetLanguage: 'vi' },
      'forward',
      false,
    );
    if (opened.kind === 'left') throw opened.error;
    expect(
      (await readReminderSources(connection.database, scope, now())).find(
        s => s.source.materialId === saved.value.id,
      )?.completed,
    ).toEqual([]);
    const submitted = await translation.writeAttempt(
      opened.value,
      'Tôi học mỗi ngày.',
      true,
    );
    expect(submitted.kind).toBe('right');
    expect(
      (await readReminderSources(connection.database, scope, now())).find(
        s => s.source.materialId === saved.value.id,
      )?.completed,
    ).toEqual(['translation']);
    expect(
      await readReminderSources(
        connection.database,
        { ...scope, ownerId: 'other' },
        now(),
      ),
    ).toEqual([]);
    const updated = await app
      .library(scope)
      .save(
        { title: 'QA reminder', sourceText: 'A new sentence.', tags: [] },
        saved.value,
        true,
      );
    if (updated.kind === 'left') throw updated.error;
    expect(
      (await readReminderSources(connection.database, scope, now())).find(
        s => s.source.materialId === saved.value.id,
      )?.completed,
    ).toEqual([]);
    await app.library(scope).setArchived(updated.value, true);
    expect(
      (await readReminderSources(connection.database, scope, now())).some(
        s => s.source.materialId === saved.value.id,
      ),
    ).toBe(false);
  } finally {
    connection.close();
  }
});
