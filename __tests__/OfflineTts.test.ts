import type { ResultState } from '@/core/result-state';
import { createSqliteOfflineTts } from '@/data/repositories/audio/sqlite-offline-tts';
import { createLocalApp } from '@/di/local-app';
import type { OfflineConfig } from '@/domain/entities/audio/offline-tts';
import { audioFailure } from '@/domain/entities/audio/sample-audio';
import type { SampleAudioFiles } from '@/domain/services/audio-ports';
import type { OfflineSpeechProvider } from '@/domain/services/offline-tts-ports';
import {
  createOfflineTts,
  offlineCacheKey,
} from '@/domain/use-cases/audio/offline-tts';
import { sha256Hex } from '@/domain/use-cases/backup/sha256';

import { openTestDatabase } from '../test-utils/open-test-database';
import { wavFixture } from '../test-utils/wav-fixture';

const config: OfflineConfig = { model: 'NanoInt8', voice: 'Jasper' };
const right = <T>(value: T) => ({ kind: 'right', value } as const);

function unwrap<T, E>(result: ResultState<T, E>): T {
  if (result.kind === 'left') throw result.error;
  return result.value;
}

test('cache Kitten dùng nguyên văn và phân biệt model cùng giọng', () => {
  const key = offlineCacheKey(config, 'U.S. English.');
  expect(offlineCacheKey(config, 'U.S. English.')).toBe(key);
  expect(offlineCacheKey(config, 'US English.')).not.toBe(key);
  expect(
    offlineCacheKey({ ...config, voice: 'Bella' }, 'U.S. English.'),
  ).not.toBe(key);
  expect(
    offlineCacheKey({ ...config, model: 'Micro' }, 'U.S. English.'),
  ).not.toBe(key);
});

test('tạm dừng ở ranh giới câu, tiếp tục phần thiếu và giữ asset dùng chung khi xóa bài', async () => {
  const { database, close } = openTestDatabase();
  const app = createLocalApp(
    async () => database,
    () => new Date('2026-12-03T01:00:00Z'),
  );
  const wave = wavFixture();
  const storage = new Map<string, Uint8Array>();
  let id = 0;
  const files: SampleAudioFiles = {
    async put(bytes) {
      const fileId = String(++id);
      storage.set(fileId, bytes);
      return right({ fileId, checksum: sha256Hex(bytes) });
    },
    async matches(asset) {
      const bytes = storage.get(asset.fileId);
      return right(bytes !== undefined && sha256Hex(bytes) === asset.checksum);
    },
    async remove(fileId) {
      storage.delete(fileId);
      return right(undefined);
    },
  };
  const synthesize = jest.fn(async () => right(wave));
  const provider: OfflineSpeechProvider = {
    models: async () => right([]),
    install: async () => audioFailure('offlineDownloadFailed'),
    prepare: async () => right(undefined),
    remove: async () => right(undefined),
    synthesize,
    hasAudioSpace: async () => right(true),
  };
  try {
    const workspace = unwrap(await app.initialize());
    const scope = {
      ownerId: workspace.profile.id,
      languageProfileId: workspace.languageProfile.id,
    };
    const library = app.library(scope);
    const reader = app.reader(scope);
    const service = createOfflineTts(
      createSqliteOfflineTts(database, scope),
      provider,
      files,
      () => false,
    );
    async function makeLesson(title: string, sourceText: string) {
      const material = unwrap(
        await library.save({ title, sourceText, tags: [] }, null),
      );
      const document = unwrap(await reader.read(material.id));
      return document.segments.map(segment => ({
        materialId: material.id,
        contentVersion: document.contentVersion,
        segmentId: segment.id,
        text: segment.text,
      }));
    }
    const first = await makeLesson('First', 'Shared sentence. New sentence.');
    const second = await makeLesson('Second', 'Shared sentence.');

    const progressHistory: Array<{ ready: number; currentIndex?: number }> = [];
    expect(
      unwrap(
        await service.run(config, first, status => {
          progressHistory.push({
            ready: status.ready,
            currentIndex: status.currentIndex,
          });
          if (status.ready === 1)
            service.requestStop(first[0].materialId, 'paused');
        }),
      ),
    ).toBe('paused');
    expect(progressHistory).toEqual([
      { ready: 0, currentIndex: undefined },
      { ready: 0, currentIndex: 0 },
      { ready: 1, currentIndex: 0 },
      { ready: 1, currentIndex: undefined },
    ]);
    expect(synthesize).toHaveBeenCalledTimes(1);
    expect(unwrap(await service.run(config, first, () => {}))).toBe(
      'completed',
    );
    expect(synthesize).toHaveBeenCalledTimes(2);
    expect(unwrap(await service.run(config, second, () => {}, true))).toBe(
      'completed',
    );
    expect(synthesize).toHaveBeenCalledTimes(2);

    const shared = unwrap(await service.readSentence(second[0], config));
    expect(shared).not.toBeNull();
    unwrap(await service.deleteLesson(first[0].materialId));
    expect(storage.size).toBe(1);
    expect(unwrap(await service.readSentence(second[0], config))).toEqual(
      shared,
    );

    const cloudSample = jest.fn(async () => right(wave));
    const signal = new AbortController().signal;
    const preview = unwrap(
      await service.generateGeminiPreview('Kore', signal, cloudSample),
    );
    const reopened = createOfflineTts(
      createSqliteOfflineTts(database, scope),
      provider,
      files,
      () => false,
    );
    unwrap(await reopened.clean());
    expect(
      unwrap(await reopened.generateGeminiPreview('Kore', signal, cloudSample)),
    ).toEqual(preview);
    expect(cloudSample).toHaveBeenCalledTimes(1);
    const other = unwrap(
      await reopened.generateGeminiPreview('Puck', signal, cloudSample),
    );
    expect(other.cacheKey).not.toBe(preview.cacheKey);
    expect(cloudSample).toHaveBeenCalledTimes(2);
  } finally {
    close();
  }
});
