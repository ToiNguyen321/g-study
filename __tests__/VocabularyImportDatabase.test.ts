import type { ResultState } from '@/core/result-state';
import type { SqliteDatabase } from '@/data/datasources/local/sqlite/database';
import { createSqliteBackupRepository } from '@/data/repositories/backup/sqlite-backup-repository';
import {
  importVocabulary,
  inspectVocabularyImport,
} from '@/data/repositories/vocabulary/import-vocabulary';
import { createLocalApp } from '@/di/local-app';
import type { ImportItem } from '@/domain/use-cases/vocabulary/import-parser';
import type { StudyConfig } from '@/domain/entities/review/study';
import { openTestDatabase } from '../test-utils/open-test-database';

const now = () => new Date('2026-12-05T01:00:00Z');
const items: ImportItem[] = [{ term: 'habit', meaning: 'thói quen' }];
function value<T, E>(result: ResultState<T, E>): T {
  if (result.kind === 'left') throw result.error;
  return result.value;
}
async function setup() {
  const connection = openTestDatabase();
  const app = createLocalApp(async () => connection.database, now);
  const workspace = value(await app.initialize());
  value(await app.completeOnboarding(workspace.settings));
  const scope = {
    ownerId: workspace.profile.id,
    languageProfileId: workspace.languageProfile.id,
  };
  return { ...connection, app, scope, workspace };
}

test('atomic import collapses normalized identities, reuses cards across decks, and replays its receipt', async () => {
  const db = await setup();
  try {
    const batch = [
      ...items,
      { term: ' HABIT ', meaning: ' THÓI QUEN ', type: 'word' },
    ];
    const first = value(
      await db.app.importVocabulary(
        db.scope,
        'vi',
        batch,
        'One',
        undefined,
        'action-1',
      ),
    );
    expect(first.details).toEqual({
      words: 1,
      senses: 1,
      cards: 1,
      memberships: 1,
      skipped: 1,
      missing: 0,
    });
    expect(
      await db.app.importVocabulary(
        db.scope,
        'vi',
        batch,
        'One',
        undefined,
        'action-1',
      ),
    ).toEqual({ kind: 'right', value: first });
    const second = value(
      await db.app.importVocabulary(db.scope, 'vi', items, 'Two'),
    );
    expect(second.details).toMatchObject({
      words: 0,
      senses: 0,
      cards: 0,
      memberships: 1,
      skipped: 1,
    });
    expect(
      (await db.database.execute('SELECT count(*) AS count FROM review_cards'))
        .rows[0].count,
    ).toBe(1);
    expect(
      (
        await db.database.execute(
          'SELECT count(*) AS count FROM vocabulary_occurrences',
        )
      ).rows[0].count,
    ).toBe(0);
  } finally {
    db.close();
  }
});

test('rollback removes the entire graph and retry commits once after a mid-batch failure', async () => {
  const db = await setup();
  try {
    await db.database.execute(
      "CREATE TRIGGER fail_import BEFORE INSERT ON vocabulary WHEN NEW.normalized_form = 'skill' BEGIN SELECT RAISE(ABORT, 'fixture'); END",
    );
    const batch = [...items, { term: 'skill', meaning: 'kỹ năng' }];
    expect(
      (
        await db.app.importVocabulary(
          db.scope,
          'vi',
          batch,
          'Atomic',
          undefined,
          'retry',
        )
      ).kind,
    ).toBe('left');
    for (const table of [
      'vocabulary',
      'vocabulary_senses',
      'review_cards',
      'vocabulary_decks',
      'vocabulary_deck_items',
      'vocabulary_import_receipts',
    ]) {
      expect(
        (await db.database.execute(`SELECT count(*) AS count FROM ${table}`))
          .rows[0].count,
      ).toBe(0);
    }
    await db.database.execute('DROP TRIGGER fail_import');
    expect(
      value(
        await db.app.importVocabulary(
          db.scope,
          'vi',
          batch,
          'Atomic',
          undefined,
          'retry',
        ),
      ).details.words,
    ).toBe(2);
  } finally {
    db.close();
  }
});

test('lost acknowledgement retries the original action without creating another deck or card', async () => {
  const db = await setup();
  try {
    let loseAcknowledgement = true;
    const transport: SqliteDatabase = {
      execute: db.database.execute,
      async transaction(work) {
        await db.database.transaction(work);
        if (loseAcknowledgement) {
          loseAcknowledgement = false;
          throw new Error('Lost acknowledgement');
        }
      },
    };
    const run = () =>
      importVocabulary(
        transport,
        db.scope,
        'vi',
        items,
        now,
        'Receipt',
        undefined,
        'lost-ack',
      );
    expect((await run()).kind).toBe('left');
    expect(value(await run()).details).toMatchObject({
      words: 1,
      cards: 1,
      memberships: 1,
    });
    expect(
      (
        await db.database.execute(
          'SELECT count(*) AS count FROM vocabulary_decks',
        )
      ).rows[0].count,
    ).toBe(1);
  } finally {
    db.close();
  }
});

test('requires consent for new/missing meanings, rejects stale preview, and preserves existing word metadata', async () => {
  const db = await setup();
  try {
    value(await db.app.importVocabulary(db.scope, 'vi', items));
    await db.database.execute(
      "UPDATE vocabulary SET personal_note = 'keep note', phonetic = '/keep/', revision = revision + 1",
    );
    const different = [
      { term: 'habit', meaning: 'tập quán' },
      { term: 'untranslated', meaning: '  ' },
    ];
    expect(
      (await db.app.importVocabulary(db.scope, 'vi', different)).kind,
    ).toBe('left');
    const matches = await inspectVocabularyImport(
      db.database,
      db.scope,
      'vi',
      different,
    );
    await db.database.execute('UPDATE vocabulary SET revision = revision + 1');
    const approval = {
      matches,
      allowNewMeanings: true,
      allowMissingMeanings: true,
    };
    expect(
      (
        await db.app.importVocabulary(
          db.scope,
          'vi',
          different,
          'Stale',
          undefined,
          undefined,
          false,
          approval,
        )
      ).kind,
    ).toBe('left');
    approval.matches = await inspectVocabularyImport(
      db.database,
      db.scope,
      'vi',
      different,
    );
    const saved = value(
      await db.app.importVocabulary(
        db.scope,
        'vi',
        different,
        'Confirmed',
        undefined,
        undefined,
        false,
        approval,
      ),
    );
    expect(saved.details).toMatchObject({
      words: 1,
      senses: 1,
      cards: 1,
      memberships: 1,
      missing: 1,
    });
    expect(
      (
        await db.database.execute(
          "SELECT personal_note, phonetic FROM vocabulary WHERE normalized_form = 'habit'",
        )
      ).rows[0],
    ).toEqual({ personal_note: 'keep note', phonetic: '/keep/' });
  } finally {
    db.close();
  }
});

test('archive restore preserves the shared schedule; deck names remain unique and removing links keeps cards', async () => {
  const db = await setup();
  try {
    const first = value(
      await db.app.importVocabulary(db.scope, 'vi', items, 'Shared'),
    );
    await db.database.execute(
      "UPDATE review_cards SET due_at = '2030-01-01T00:00:00.000Z'",
    );
    await db.database.execute(
      'UPDATE vocabulary SET archived = 1, revision = revision + 1',
    );
    expect(
      (
        await db.app.importVocabulary(
          db.scope,
          'vi',
          items,
          undefined,
          first.deckId,
        )
      ).kind,
    ).toBe('left');
    value(
      await db.app.importVocabulary(
        db.scope,
        'vi',
        items,
        undefined,
        first.deckId,
        undefined,
        true,
      ),
    );
    expect(
      (await db.database.execute('SELECT due_at FROM review_cards')).rows[0]
        .due_at,
    ).toBe('2030-01-01T00:00:00.000Z');
    const decks = db.app.decks(db.scope);
    const deck = value(await decks.list(false))[0];
    value(await decks.setArchived(deck.id, deck.revision, true));
    expect(
      (await db.app.importVocabulary(db.scope, 'vi', items, ' SHARED ')).kind,
    ).toBe('left');
    value(await decks.setArchived(deck.id, deck.revision + 1, false));
    value(
      await decks.removeItem(deck.id, value(await decks.items(deck.id))[0].id),
    );
    expect(value(await decks.items(deck.id))).toHaveLength(0);
    expect(
      (await db.database.execute('SELECT count(*) AS count FROM review_cards'))
        .rows[0].count,
    ).toBe(1);
    value(
      await decks.addSense(
        deck.id,
        String(
          (
            await db.database.execute('SELECT id FROM vocabulary_senses')
          ).rows[0].id,
        ),
      ),
    );
    expect(value(await decks.items(deck.id))).toHaveLength(1);
  } finally {
    db.close();
  }
});

test('deck source filters before limits and scheduled ratings update All and backup round-trip', async () => {
  const db = await setup();
  const target = await setup();
  try {
    value(
      await db.app.importVocabulary(db.scope, 'vi', [
        { term: 'aaa', meaning: 'ngoài bộ' },
      ]),
    );
    const imported = value(
      await db.app.importVocabulary(db.scope, 'vi', items, 'Review'),
    );
    const config: StudyConfig = {
      deckId: imported.deckId,
      mode: 'scheduled',
      reveal: 'quick',
      direction: 'targetToExplanation',
      filter: 'due_and_new',
      limit: 1,
    };
    const study = db.app.study(db.scope);
    const state = value(await study.start(config));
    expect(state.current?.card.surfaceForm).toBe('habit');
    const card = state.current!.card;
    value(
      await study.rate(
        state.session.id,
        state.current!.id,
        card.revision,
        'good',
        false,
      ),
    );
    expect(
      (
        await db.database.execute(
          'SELECT due_at FROM review_cards WHERE id = ?',
          [card.id],
        )
      ).rows[0].due_at,
    ).not.toBe(card.dueAt);
    const snapshot = value(
      await createSqliteBackupRepository(db.database).readSnapshot(),
    );
    value(
      await createSqliteBackupRepository(target.database).restoreSnapshot(
        snapshot,
      ),
    );
    const restored = createSqliteBackupRepository(target.database);
    expect(value(await restored.readSnapshot())).toEqual(snapshot);
    expect(
      (
        await target.database.execute(
          'SELECT count(*) AS count FROM vocabulary_deck_items',
        )
      ).rows[0].count,
    ).toBe(1);
    expect(
      (
        await target.database.execute(
          'SELECT count(*) AS count FROM vocabulary_import_receipts',
        )
      ).rows[0].count,
    ).toBe(0);
  } finally {
    db.close();
    target.close();
  }
});

test('rejects a deck or membership from another profile at both repository and SQL boundaries', async () => {
  const db = await setup();
  try {
    const deck = value(
      await db.app.importVocabulary(db.scope, 'vi', items, 'Private'),
    );
    const result = await db.database.execute(
      `INSERT INTO language_profiles (owner_id, target_language, explanation_language, locale, daily_review_goal, created_at, updated_at) VALUES (?, 'en', 'vi', 'en-US', 20, ?, ?) RETURNING id`,
      [db.scope.ownerId, now().toISOString(), now().toISOString()],
    );
    const otherScope = {
      ...db.scope,
      languageProfileId: String(result.rows[0].id),
    };
    expect(
      (
        await db.app.importVocabulary(
          otherScope,
          'vi',
          items,
          undefined,
          deck.deckId,
        )
      ).kind,
    ).toBe('left');
    value(
      await db.app.importVocabulary(otherScope, 'vi', [
        { term: 'skill', meaning: 'kỹ năng' },
      ]),
    );
    const sense = (
      await db.database.execute(
        'SELECT sense.id FROM vocabulary_senses sense JOIN vocabulary word ON word.id = sense.vocabulary_id WHERE word.language_profile_id = ?',
        [otherScope.languageProfileId],
      )
    ).rows[0];
    expect(
      (await db.app.decks(db.scope).addSense(deck.deckId!, String(sense.id)))
        .kind,
    ).toBe('left');
    await expect(
      db.database.execute(
        'INSERT INTO vocabulary_deck_items (owner_id, deck_id, sense_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
        [
          db.scope.ownerId,
          deck.deckId!,
          String(sense.id),
          now().toISOString(),
          now().toISOString(),
        ],
      ),
    ).rejects.toThrow('invalid deck scope');
  } finally {
    db.close();
  }
});
