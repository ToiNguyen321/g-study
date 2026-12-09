import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseManifest, parseRemoteCatalog } from '../contract';
import { encodeUtf8, sha256Hex } from '@/domain/use-cases/backup/sha256';
import manifest from '../../../../test-utils/fixtures/remote-updates/manifest.json';
import catalog from '../../../../test-utils/fixtures/remote-updates/catalog.json';
import lesson from '../../../../test-utils/fixtures/remote-updates/lesson.json';
import deck from '../../../../test-utils/fixtures/remote-updates/deck.json';

/** Raw UTF-8 fixtures are pinned to Assets 32449928252f862ddf62ef7e75e8a563e9e8c3c1; do not reformat. */
describe('Assets public metadata → catalog → independently downloaded items', () => {
  it('pins the Assets pack descriptor contract without bundling or copying its artifacts', () => {
    const base = resolve(
      __dirname,
      '../../../../test-utils/fixtures/remote-updates',
    );
    const m = parseManifest(
      readFileSync(resolve(base, 'manifest-with-packs.json'), 'utf8'),
    );
    const c = parseRemoteCatalog(
      readFileSync(resolve(base, 'catalog.json'), 'utf8'),
      m,
    );
    expect(m.learningContent.packs).toHaveLength(3);
    for (const pack of m.learningContent.packs!) {
      expect(pack.catalogSha256).toBe(m.learningContent.sha256);
      expect(pack.path).toBe(`learning-content/en-vi/packs/${pack.id}.json.gz`);
      expect(pack.itemCount).toBe(
        c.items.filter(
          item =>
            (pack.level === 'all' || pack.level === item.level) &&
            (pack.kind === 'all' || pack.kind === item.kind),
        ).length,
      );
    }
  });

  test.each([
    ['catalog.json', manifest.learningContent],
    ['lesson.json', catalog.lessons[0].download],
    ['deck.json', catalog.decks[0].download],
  ] as const)(
    'verifies exact byte length and SHA-256 of %s',
    (file, descriptor) => {
      const raw = readFileSync(
        resolve(
          __dirname,
          '../../../../test-utils/fixtures/remote-updates',
          file,
        ),
        'utf8',
      );
      const bytes = encodeUtf8(raw);
      expect(bytes.length).toBe(descriptor.byteLength);
      expect(sha256Hex(bytes)).toBe(descriptor.sha256);
      expect(sha256Hex(encodeUtf8(raw + ' '))).not.toBe(descriptor.sha256);
    },
  );

  it('keeps platform announcements absent and preserves stable item IDs and numeric versions', () => {
    expect(manifest.app).toEqual({ ios: null, android: null });
    expect(manifest.learningContent.catalogVersion).toBe(
      catalog.catalogVersion,
    );
    expect(catalog.lessons).toHaveLength(manifest.learningContent.lessonCount);
    expect(catalog.decks).toHaveLength(manifest.learningContent.deckCount);
    expect(lesson.lessonId).toBe(catalog.lessons[0].lessonId);
    expect(lesson.version).toBe(catalog.lessons[0].version);
    expect(deck.deckId).toBe(catalog.decks[0].deckId);
    expect(deck.version).toBe(catalog.decks[0].version);
    expect(deck.entries).toHaveLength(catalog.decks[0].entryCount);
    for (const segment of lesson.segments) {
      expect(
        lesson.sourceText.slice(segment.startOffset, segment.endOffset),
      ).toBe(segment.text);
    }
    for (const item of [lesson, deck]) {
      expect(item.provenance.releaseEligible).toBe(true);
      expect(item.provenance.rightsStatus).toBe('confirmed');
      expect(item.provenance.reviewStatus).toBe('approved');
      // The original author has no external reference URL. Use the pinned artifact URL when mapping.
      expect(item.provenance.referenceUrl).toBeNull();
    }
  });
});
