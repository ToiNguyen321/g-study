import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { loadQaModule as load, repositoryRoot as root } from './qa-modules.mjs';

const engine = JSON.parse(
  readFileSync(
    path.join(root, 'src/assets/pronunciation/engine-lock.json'),
    'utf8',
  ),
);
const [mode, pack, qa] = process.argv.slice(2);
if (mode === 'targets') {
  const { parseEnglishFrontendData } = load(
    path.join(root, 'src/infrastructure/offline-ai/english-frontend/data.ts'),
  );
  const { createEnglishTarget } = load(
    path.join(root, 'src/infrastructure/offline-ai/english-frontend/target.ts'),
  );
  const data = parseEnglishFrontendData(
    readFileSync(path.join(pack, 'en.lex.tsv'), 'utf8'),
    readFileSync(path.join(pack, 'en.lts.tsv'), 'utf8'),
  );
  const cases = [
    { id: 'en-clean', text: 'It was good for me' },
    { id: 'en-learner-1', text: 'It was a beautiful day for a float' },
    { id: 'en-learner-2', text: 'Follow the link below to register' },
    { id: 'en-mismatch', text: 'She reads the book every morning.' },
  ];
  for (const entry of cases) {
    const result = createEnglishTarget(entry.text, data);
    if (result.kind !== 'right')
      throw Error(`Frontend rejected ${entry.id}: ${result.error.code}`);
    writeFileSync(
      path.join(qa, `${entry.id}.target.json`),
      JSON.stringify(result.value),
    );
  }
  writeFileSync(path.join(qa, 'cases.json'), JSON.stringify(cases, null, 2));
  console.log(
    JSON.stringify({ status: 'targets-built-from-pack', cases: cases.length }),
  );
} else if (mode === 'validate') {
  const { mapPronunciadaResult } = load(
    path.join(root, 'src/infrastructure/offline-ai/pronunciada-result.ts'),
  );
  const cases = JSON.parse(readFileSync(pack, 'utf8'));
  const report = cases.map(entry => {
    const target = JSON.parse(readFileSync(entry.target, 'utf8'));
    const result = mapPronunciadaResult({
      json: readFileSync(entry.result, 'utf8'),
      target,
      referenceText: target.text,
      durationMs: entry.durationMs,
      engineVersion: 'pronunciada-' + engine.revision,
      artifactVersion: 'pronunciation-en-v1.0.0',
      scoringVersion: 'pronunciada-en-v1-strictness-0.5-frontend-v1',
    });
    if (result.kind !== 'right')
      throw Error(`App rejected ${entry.id}: ${result.error.code}`);
    return {
      id: entry.id,
      rawScores: result.value.rawScores,
      words: result.value.words.length,
      phones: result.value.words.reduce((n, word) => n + word.phones.length, 0),
    };
  });
  console.log(
    JSON.stringify({ status: 'app-mapper-validated', cases: report }, null, 2),
  );
} else throw Error('Expected targets or validate');
