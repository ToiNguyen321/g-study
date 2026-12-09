import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { encodeUtf8, sha256Hex } from '@/domain/use-cases/backup/sha256';
import type { UpdateManifest } from '@/domain/remote-updates/contract';

/** Exact public UTF-8 bytes, shared only by boundary fakes and contract tests. */
export function remoteFixture(
  name: 'manifest' | 'catalog' | 'lesson' | 'deck',
) {
  return readFileSync(
    resolve(__dirname, 'fixtures/remote-updates', `${name}.json`),
    'utf8',
  );
}

export function metadataFixture(revision = 1, count = 100) {
  const source = JSON.parse(remoteFixture('catalog'));
  source.lessons = Array.from({ length: count }, (_, i) => ({
    ...source.lessons[0],
    lessonId: `fixture-lesson-${i}`,
  }));
  source.decks = [];
  const catalogRaw = JSON.stringify(source);
  const bytes = encodeUtf8(catalogRaw);
  const manifest: UpdateManifest = JSON.parse(remoteFixture('manifest'));
  manifest.revision = revision;
  manifest.learningContent = {
    ...manifest.learningContent,
    lessonCount: count,
    deckCount: 0,
    byteLength: bytes.length,
    sha256: sha256Hex(bytes),
  };
  return {
    manifest,
    catalogRaw,
    manifestRaw: () => JSON.stringify(manifest),
    source,
  };
}
