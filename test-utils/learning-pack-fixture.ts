import { gzipSync } from 'node:zlib';
import { encodeUtf8, sha256Hex } from '@/domain/use-cases/backup/sha256';
import {
  parseManifest,
  parseRemoteCatalog,
} from '@/domain/remote-updates/contract';
import type { LearningPack } from '@/domain/remote-updates/contract';
import { remoteFixture } from './remote-update-fixtures';

/** Generate a tiny pack in memory during tests; production .gz artifacts remain exclusively in Assets. */
export function learningPackFixture() {
  const c = JSON.parse(remoteFixture('catalog'));
  c.lessons = [c.lessons[0]];
  c.decks = [c.decks[0]];
  const catalogRaw = JSON.stringify(c),
    bytes = encodeUtf8(catalogRaw);
  const m = parseManifest(remoteFixture('manifest'));
  m.learningContent = {
    ...m.learningContent,
    lessonCount: 1,
    deckCount: 1,
    byteLength: bytes.length,
    sha256: sha256Hex(bytes),
  };
  const catalog = parseRemoteCatalog(catalogRaw, m);
  const records = catalog.items.map(item => ({
    kind: item.kind,
    id: item.id,
    version: item.version,
    raw: remoteFixture(item.kind),
  }));
  const lines = records.map(({ raw, ...record }) =>
    JSON.stringify({
      ...record,
      payloadBase64: Buffer.from(raw).toString('base64'),
    }),
  );
  const envelope = `{"schemaVersion":1,"items":[\n${lines.join(',\n')}\n]}\n`;
  const compressed = gzipSync(envelope, { level: 9 }),
    sha256 = sha256Hex(compressed),
    id = `all-all-${sha256}`;
  const pack: LearningPack = {
    id,
    level: 'all',
    kind: 'all',
    path: `learning-content/en-vi/packs/${id}.json.gz`,
    byteLength: compressed.length,
    sha256,
    uncompressedByteLength: Buffer.byteLength(envelope),
    itemCount: 2,
    catalogSha256: m.learningContent.sha256,
  };
  m.learningContent.packs = [pack];
  return {
    manifest: m,
    catalog,
    catalogRaw,
    records,
    pack,
    envelope,
    compressed,
  };
}
