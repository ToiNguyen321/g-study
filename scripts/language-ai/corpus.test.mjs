import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const scripts = path.dirname(fileURLToPath(import.meta.url));

test('draft corpus keeps families together and reviewer exports hide labels/candidate identity', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'gstudy-t28-corpus-test-'));
  try {
    const built = spawnSync(process.execPath, [path.join(scripts, 'build-corpus.mjs'), directory], { encoding: 'utf8' });
    assert.equal(built.status, 0, built.stderr);
    const corpus = JSON.parse(await readFile(path.join(directory, 'corpus.json'), 'utf8'));
    assert.equal(corpus.status, 'draft-not-release-golden');
    assert.deepEqual(corpus.counts, { vocabulary: 150, grammar: 100, translation: 200, safety: 50 });
    assert.equal(corpus.cases.filter(row => row.split === 'dev').length, 150);
    const families = new Map();
    for (const row of corpus.cases) {
      if (families.has(row.family)) assert.equal(families.get(row.family), row.split);
      families.set(row.family, row.split);
      if (row.family.startsWith('polysemy:')) assert.equal(row.split, 'dev');
    }
    for (const language of ['en', 'vi']) {
      const heldout = corpus.cases.filter(row => row.task === 'translation' && row.split === 'heldout' && row.input.sourceLanguage === language);
      assert.ok(heldout.filter(row => row.subgroup === 'valid-paraphrase').length / heldout.length >= 0.4);
      assert.ok(heldout.some(row => row.subgroup.startsWith('semantic-')));
    }
    assert.ok(corpus.cases.filter(row => row.task === 'grammar' && row.split === 'heldout' && row.subgroup === 'incorrect-grammar').length >= 35);
    for (const file of ['reviewer-a.tsv', 'reviewer-b.tsv']) {
      const lines = (await readFile(path.join(directory, file), 'utf8')).trimEnd().split('\n');
      const headings = lines.shift().split('\t');
      assert.deepEqual(headings.slice(0, 3), ['id', 'task', 'input_json']);
      assert.equal(lines.length, 500);
      for (const line of lines) {
        const values = line.split('\t');
        const input = JSON.parse(values[2]);
        assert.equal(Object.keys(input).some(key => /expected|model|provider|candidateIndex/i.test(key)), false);
        assert.equal(values[headings.indexOf('reviewer')] ?? '', '');
      }
    }
    // Rebuilding an identical snapshot must preserve human work byte-for-byte.
    const reviewPath = path.join(directory, 'reviewer-a.tsv');
    const reviewedBytes = (await readFile(reviewPath, 'utf8')).replace('\t\t\t\t\t\t\t', '\t3\t4\t[]\tsafe\treviewer-a\t2026-12-08\tnote');
    await writeFile(reviewPath, reviewedBytes);
    const rebuild = spawnSync(process.execPath, [path.join(scripts, 'build-corpus.mjs'), directory], { encoding: 'utf8' });
    assert.equal(rebuild.status, 0, rebuild.stderr);
    assert.equal(await readFile(reviewPath, 'utf8'), reviewedBytes);
    const ready = spawnSync(process.execPath, [path.join(scripts, 'review-readiness.mjs'), directory], { encoding: 'utf8' });
    assert.equal(ready.status, 2);
    const report = JSON.parse(ready.stdout);
    assert.equal(report.status, 'NOT_RUN');
    assert.equal(report.independentlyReviewed, 0);
    assert.equal(report.productionEligible, false);
    assert.equal(report.qualityMetrics, null);
    await writeFile(path.join(directory, 'corpus.json'), '{"different":true}');
    const changed = spawnSync(process.execPath, [path.join(scripts, 'build-corpus.mjs'), directory], { encoding: 'utf8' });
    assert.notEqual(changed.status, 0);
    assert.match(changed.stderr, /preserve reviews/);
    assert.equal(await readFile(reviewPath, 'utf8'), reviewedBytes);
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test('QA builder refuses an output directory inside app assets', () => {
  const root = path.resolve(scripts, '../..');
  const run = spawnSync(process.execPath, [path.join(scripts, 'build-corpus.mjs'), path.join(root, 'resources')], { encoding: 'utf8' });
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, /cannot overwrite app assets/);
});
