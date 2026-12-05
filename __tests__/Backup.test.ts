/// <reference types="node" />
import type { ResultState } from '@/core/result-state';
import { createLocalApp } from '@/di/local-app';
import type { BackupMediaPort } from '@/domain/entities/backup/backup';
import { backupFailure } from '@/domain/entities/backup/backup';
import { encodeUtf8, sha256Hex } from '@/domain/use-cases/backup/sha256';
import {
  buildZipArchive,
  parseZipArchive,
} from '@/domain/use-cases/backup/zip';

import { openTestDatabase } from '../test-utils/open-test-database';
import { wavFixture } from '../test-utils/wav-fixture';

function value<T, E>(result: ResultState<T, E>) {
  if (result.kind === 'left') throw result.error;
  return result.value;
}

function createMemoryMediaPort(): {
  port: BackupMediaPort;
  files: Map<string, Uint8Array>;
  failWriteOnSecond?: boolean;
} {
  const files = new Map<string, Uint8Array>();
  let writes = 0;
  const state = {
    files,
    failWriteOnSecond: false,
    port: {
      async readAudio(kind, fileId, byteLength, checksum) {
        const key = `${kind}:${fileId}`;
        const data = files.get(key);
        if (
          !data ||
          data.length !== byteLength ||
          sha256Hex(data) !== checksum
        ) {
          return backupFailure('storage');
        }
        return { kind: 'right', value: data };
      },
      async writeAudio(kind, fileId, bytes) {
        writes++;
        if (state.failWriteOnSecond && writes >= 2) {
          return backupFailure('storage');
        }
        files.set(`${kind}:${fileId}`, bytes);
        return { kind: 'right', value: undefined };
      },
      async removeAudio(kind, fileId) {
        files.delete(`${kind}:${fileId}`);
        return { kind: 'right', value: undefined };
      },
      async exportArchive() {
        return { kind: 'right', value: true };
      },
      async pickArchive() {
        return { kind: 'right', value: null };
      },
    } satisfies BackupMediaPort,
  };
  return state;
}

test('F08-A2: export và restore giữ nguyên nội dung, phiên bản cũ, từ vựng, review log, lỗi và audio; loại AI cache & secret', async () => {
  const sourceDb = openTestDatabase();
  const targetDb = openTestDatabase();
  const now = () => new Date('2026-12-02T10:00:00.000Z');
  const sourceMedia = createMemoryMediaPort();
  const targetMedia = createMemoryMediaPort();

  try {
    const sourceApp = createLocalApp(async () => sourceDb.database, now);
    const workspace = value(await sourceApp.initialize());
    const scope = {
      ownerId: workspace.profile.id,
      languageProfileId: workspace.languageProfile.id,
    };
    await sourceDb.database.execute(
      `INSERT INTO language_profiles (id, owner_id, created_at, updated_at, target_language, explanation_language, locale, daily_review_goal, archived)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [
        'archived-profile',
        scope.ownerId,
        now().toISOString(),
        now().toISOString(),
        'en',
        'fr',
        'en-US',
        20,
      ],
    );

    // Configure settings with AI enabled + providerConfigId (must be sanitized out of backup).
    await sourceDb.database.execute(
      `UPDATE app_settings SET ai_enabled = 1, provider_config_id = 'secret-gateway-id', theme_mode = 'dark',
       auto_save_highlighted_vocabulary = 0
       WHERE id = ?`,
      [workspace.settings.id],
    );
    await sourceDb.database.execute(
      `INSERT INTO ai_cache (owner_id, task, cache_key, schema_version, payload, created_at)
       VALUES (?, 'translate', ?, 1, '{"translatedText":"Xin chào"}', ?)`,
      [scope.ownerId, 'a'.repeat(64), now().toISOString()],
    );

    const library = sourceApp.library(scope);
    const material = value(
      await library.save(
        { title: 'Backup book', tags: ['daily'], sourceText: 'Old line.' },
        null,
      ),
    );
    const updatedMaterial = value(
      await library.save(
        { title: 'Backup book', tags: ['daily'], sourceText: 'New line.' },
        material,
        true,
      ),
    );
    const reader = sourceApp.reader(scope);
    const segment = value(await reader.read(updatedMaterial.id)).segments[0];

    // Add vocabulary + review log + dictation + mistake.
    const vocab = sourceApp.vocabulary(scope, 'vi');
    value(
      await vocab.save({
        word: { surfaceForm: 'backup', type: 'word', personalNote: 'note' },
        sense: {
          kind: 'new',
          draft: {
            meaning: 'sao lưu',
            definition: '',
            example: '',
            exampleTranslation: '',
          },
        },
      }),
    );
    const review = sourceApp.review(scope);
    const card = value(await review.dueQueue()).cards[0];
    value(
      await review.rate({
        cardId: card.id,
        revision: card.revision,
        rating: 'good',
        actionId: 'backup-review-1',
      }),
    );

    const dictation = sourceApp.dictation(scope, 'en');
    const draft = value(
      await dictation.open({
        materialId: updatedMaterial.id,
        contentVersion: 2,
        segmentId: segment.id,
      }),
    );
    const submitted = value(await dictation.submit(draft, 'New', false));
    const assessmentId = value(await dictation.readResult(submitted.id))
      .assessment.id;
    value(await sourceApp.mistakes(scope).saveFromAssessment(assessmentId, 0));

    // Add reference WAV + recording M4A files.
    const wavBytes = wavFixture();
    const wavId = '00000000-0000-4000-8000-000000000101';
    const wavRowId = '00000000-0000-4000-8000-000000000112';
    const recBytes = new Uint8Array([1, 2, 3, 4, 5, 6]);
    const recId = '00000000-0000-4000-8000-000000000102';
    sourceMedia.files.set(`reference:${wavId}`, wavBytes);
    sourceMedia.files.set(`recording:${recId}`, recBytes);

    await sourceDb.database.execute(
      `INSERT INTO audio_assets (id, owner_id, material_id, segment_id, content_version, kind, mime_type,
        relative_path, byte_length, duration_ms, status, text_hash, cache_key, locale, voice, model, checksum, created_at, updated_at)
       VALUES (?, ?, ?, ?, 2, 'reference', 'audio/wav', ?, ?, 1000, 'ready', ?, ?, 'en-US', 'Kore', 'gemini-3.8-flash-lite-tts', ?, ?, ?)`,
      [
        wavRowId,
        scope.ownerId,
        updatedMaterial.id,
        segment.id,
        `reference-audio/${wavId}.wav`,
        wavBytes.length,
        'b'.repeat(64),
        'c'.repeat(64),
        sha256Hex(wavBytes),
        now().toISOString(),
        now().toISOString(),
      ],
    );
    await sourceDb.database.execute(
      `INSERT INTO audio_assets (id, owner_id, material_id, segment_id, content_version, kind, mime_type,
        relative_path, byte_length, duration_ms, status, checksum, created_at, updated_at)
       VALUES (?, ?, ?, ?, 2, 'recording', 'audio/mp4', ?, ?, 1200, 'ready', ?, ?, ?)`,
      [
        recId,
        scope.ownerId,
        updatedMaterial.id,
        segment.id,
        `recordings/${recId}.m4a`,
        recBytes.length,
        sha256Hex(recBytes),
        now().toISOString(),
        now().toISOString(),
      ],
    );

    await sourceDb.database.execute(
      'INSERT INTO recording_drafts (owner_id, material_id, content_version, segment_id, audio_asset_id) VALUES (?, ?, ?, ?, ?)',
      [scope.ownerId, updatedMaterial.id, 2, segment.id, recId],
    );
    const sourceBackup = sourceApp.backup(sourceMedia.port);
    const { bytes: archiveBytes } = value(
      await sourceBackup.buildArchiveBytes(false),
    );
    const rawZipText = JSON.stringify(
      value(parseZipArchive(archiveBytes)).map(entry =>
        entry.path.endsWith('.json')
          ? new TextDecoder().decode(entry.bytes)
          : entry.path,
      ),
    );
    expect(rawZipText).not.toContain('secret-gateway-id');
    expect(rawZipText).not.toContain('ai_cache');

    // Initialize clean target DB (different ownerId) with an old recording and restore archive into it.
    const targetApp = createLocalApp(async () => targetDb.database, now);
    const oldTarget = value(await targetApp.initialize());
    const oldScope = {
      ownerId: oldTarget.profile.id,
      languageProfileId: oldTarget.languageProfile.id,
    };
    const oldMaterial = value(
      await targetApp
        .library(oldScope)
        .save(
          { title: 'Stale target', tags: [], sourceText: 'Delete me.' },
          null,
        ),
    );
    const oldSegment = value(
      await targetApp.reader(oldScope).read(oldMaterial.id),
    ).segments[0];
    const staleId = '00000000-0000-4000-8000-000000000999';
    const staleBytes = new Uint8Array([9, 9]);
    targetMedia.files.set(`recording:${staleId}`, staleBytes);
    await targetDb.database.execute(
      `INSERT INTO audio_assets (id, owner_id, material_id, segment_id, content_version, kind, mime_type,
        relative_path, byte_length, duration_ms, status, checksum, created_at, updated_at)
       VALUES (?, ?, ?, ?, 1, 'recording', 'audio/mp4', ?, ?, 500, 'ready', ?, ?, ?)`,
      [
        staleId,
        oldTarget.profile.id,
        oldMaterial.id,
        oldSegment.id,
        `recordings/${staleId}.m4a`,
        staleBytes.length,
        sha256Hex(staleBytes),
        now().toISOString(),
        now().toISOString(),
      ],
    );

    const targetBackup = targetApp.backup(targetMedia.port);
    const pkg = value(targetBackup.inspectArchiveBytes(archiveBytes));
    expect(pkg.preview).toMatchObject({
      materialsCount: 1,
      vocabularyCount: 1,
      attemptsCount: 1,
      reviewLogsCount: 1,
      mistakesCount: 1,
      mediaFilesCount: 2,
      missingMediaCount: 0,
    });

    // Restore an archive whose recording path collides with different live bytes.
    const collisionBytes = new Uint8Array([8, 0, 8]);
    await targetDb.database.execute(
      'UPDATE audio_assets SET id = ?, relative_path = ?, byte_length = ?, checksum = ? WHERE id = ?',
      [
        recId,
        `recordings/${recId}.m4a`,
        collisionBytes.length,
        sha256Hex(collisionBytes),
        staleId,
      ],
    );
    targetMedia.files.delete(`recording:${staleId}`);
    targetMedia.files.set(`recording:${recId}`, collisionBytes);
    await targetDb.database.execute(
      "CREATE TRIGGER fail_import BEFORE INSERT ON materials BEGIN SELECT RAISE(ABORT, 'fixture'); END",
    );
    expect(await targetBackup.restorePackage(pkg)).toMatchObject({
      kind: 'left',
      error: { code: 'storage' },
    });
    expect([...targetMedia.files]).toEqual([
      [`recording:${recId}`, collisionBytes],
    ]);
    await targetDb.database.execute('DROP TRIGGER fail_import');
    value(await targetBackup.restorePackage(pkg));

    const restoredWorkspace = value(await targetApp.initialize());
    expect(restoredWorkspace.profile.id).toBe(workspace.profile.id);
    expect(
      (
        await targetDb.database.execute(
          'SELECT archived FROM language_profiles WHERE id = ?',
          ['archived-profile'],
        )
      ).rows,
    ).toEqual([{ archived: 1 }]);
    expect(restoredWorkspace.profile.id).not.toBe(oldTarget.profile.id);
    expect(restoredWorkspace.settings.themeMode).toBe('dark');
    expect(restoredWorkspace.settings.providerConfigId).toBeNull();
    expect(restoredWorkspace.settings.aiEnabled).toBe(false);
    expect(restoredWorkspace.settings.autoSaveHighlightedVocabulary).toBe(
      false,
    );
    expect(
      (await targetDb.database.execute('SELECT owner_id FROM ai_cache')).rows,
    ).toHaveLength(0);
    expect(
      (await targetDb.database.execute('SELECT id FROM segments')).rows,
    ).toHaveLength(2);
    expect(
      (await targetDb.database.execute('SELECT id FROM mistakes')).rows,
    ).toHaveLength(1);
    expect(targetMedia.files.get(`reference:${wavId}`)).toEqual(wavBytes);
    const {
      rows: [restoredDraft],
    } = await targetDb.database.execute(
      'SELECT audio_asset_id FROM recording_drafts',
    );
    expect(restoredDraft.audio_asset_id).not.toBe(recId);
    expect(
      targetMedia.files.get(`recording:${restoredDraft.audio_asset_id}`),
    ).toEqual(recBytes);
    expect(targetMedia.files.has(`recording:${recId}`)).toBe(false);
    expect(
      (await targetDb.database.execute('PRAGMA foreign_key_check')).rows,
    ).toEqual([]);
    expect(
      targetMedia.files.has('recording:00000000-0000-4000-8000-000000000999'),
    ).toBe(false);
  } finally {
    sourceDb.close();
    targetDb.close();
  }
});

test('F08-A3/A4: từ chối archive hỏng/sai version/traversal/checksum; rollback khi lỗi storage và xác nhận thiếu audio', async () => {
  const db = openTestDatabase();
  const now = () => new Date('2026-12-02T10:00:00.000Z');
  const media = createMemoryMediaPort();

  try {
    const app = createLocalApp(async () => db.database, now);
    const workspace = value(await app.initialize());
    const scope = {
      ownerId: workspace.profile.id,
      languageProfileId: workspace.languageProfile.id,
    };
    const material = value(
      await app
        .library(scope)
        .save(
          { title: 'Original live', tags: [], sourceText: 'Keep me.' },
          null,
        ),
    );
    const segment = value(await app.reader(scope).read(material.id))
      .segments[0];
    const backup = app.backup(media.port);
    const validArchive = value(await backup.buildArchiveBytes(false)).bytes;

    // 1. Corrupted bytes.
    expect(
      backup.inspectArchiveBytes(new Uint8Array([1, 2, 3, 4])),
    ).toMatchObject({ kind: 'left', error: { code: 'invalidArchive' } });

    // 2. Traversal path inside ZIP central directory.
    const validEntries = value(parseZipArchive(validArchive));
    const traversalZip = buildZipArchive([
      ...validEntries,
      { path: 'media/recordings/safe.m4a', bytes: new Uint8Array([1]) },
    ]);
    // Replace 'media/recordings/safe.m4a' with '../evil.txt' directly in raw bytes.
    const replaced = new Uint8Array(traversalZip);
    const needle = encodeUtf8('media/recordings/safe.m4a');
    const evil = encodeUtf8('../../evil/bad-entry.txt!');
    for (let i = 0; i <= replaced.length - needle.length; i++) {
      let match = true;
      for (let j = 0; j < needle.length; j++) {
        if (replaced[i + j] !== needle[j]) {
          match = false;
          break;
        }
      }
      if (match) replaced.set(evil, i);
    }
    expect(backup.inspectArchiveBytes(replaced)).toMatchObject({
      kind: 'left',
      error: { code: 'unsafePath' },
    });

    // 3. Unsupported future version.
    const manifestObj = JSON.parse(
      new TextDecoder().decode(
        validEntries.find(e => e.path === 'manifest.json')!.bytes,
      ),
    );
    const futureManifest = encodeUtf8(
      JSON.stringify({ ...manifestObj, formatVersion: 99 }),
    );
    const futureZip = buildZipArchive([
      { path: 'manifest.json', bytes: futureManifest },
      ...validEntries.filter(e => e.path !== 'manifest.json'),
    ]);
    expect(backup.inspectArchiveBytes(futureZip)).toMatchObject({
      kind: 'left',
      error: { code: 'unsupportedVersion' },
    });

    const currentData = JSON.parse(
      new TextDecoder().decode(
        validEntries.find(entry => entry.path === 'data.json')!.bytes,
      ),
    );
    delete currentData.appSettings.auto_save_highlighted_vocabulary;
    const legacyData = encodeUtf8(JSON.stringify(currentData));
    const legacyZip = buildZipArchive([
      {
        path: 'manifest.json',
        bytes: encodeUtf8(
          JSON.stringify({
            ...manifestObj,
            schemaVersion: 14,
            checksums: {
              ...manifestObj.checksums,
              'data.json': sha256Hex(legacyData),
            },
          }),
        ),
      },
      { path: 'data.json', bytes: legacyData },
      ...validEntries.filter(
        entry => entry.path !== 'manifest.json' && entry.path !== 'data.json',
      ),
    ]);
    expect(
      value(backup.inspectArchiveBytes(legacyZip)).data.appSettings
        .auto_save_highlighted_vocabulary,
    ).toBe(1);

    // 4. Checksum mismatch.
    const badData = encodeUtf8('{"corrupted":true}');
    const badChecksumZip = buildZipArchive([
      validEntries.find(e => e.path === 'manifest.json')!,
      { path: 'data.json', bytes: badData },
    ]);
    expect(backup.inspectArchiveBytes(badChecksumZip)).toMatchObject({
      kind: 'left',
      error: { code: 'checksumMismatch' },
    });

    // 5. Missing media requires allowIncomplete confirmation.
    const missingWavId = '00000000-0000-4000-8000-000000000201';
    await db.database.execute(
      `INSERT INTO audio_assets (id, owner_id, material_id, segment_id, content_version, kind, mime_type,
        relative_path, byte_length, duration_ms, status, text_hash, cache_key, locale, voice, model, checksum, created_at, updated_at)
       VALUES (?, ?, ?, ?, 1, 'reference', 'audio/wav', ?, 100, 1000, 'ready', ?, ?, 'en-US', 'Kore', 'gemini-3.8-flash-lite-tts', ?, ?, ?)`,
      [
        missingWavId,
        scope.ownerId,
        material.id,
        segment.id,
        `reference-audio/${missingWavId}.wav`,
        'b'.repeat(64),
        'd'.repeat(64),
        'e'.repeat(64),
        now().toISOString(),
        now().toISOString(),
      ],
    );
    expect(await backup.buildArchiveBytes(false)).toMatchObject({
      kind: 'left',
      error: { code: 'incompleteExport' },
    });
    expect(await backup.buildArchiveBytes(true)).toMatchObject({
      kind: 'right',
    });

    // 6. Simulated DB error during restore rolls back without losing original data.
    const validPkg = value(backup.inspectArchiveBytes(validArchive));
    await db.database.execute(
      `CREATE TRIGGER fail_restore BEFORE INSERT ON materials BEGIN SELECT RAISE(ABORT, 'fixture'); END`,
    );
    expect(await backup.restorePackage(validPkg)).toMatchObject({
      kind: 'left',
      error: { code: 'storage' },
    });
    await db.database.execute('DROP TRIGGER fail_restore');
    expect(value(await app.library(scope).get(material.id)).title).toBe(
      'Original live',
    );
  } finally {
    db.close();
  }
});
