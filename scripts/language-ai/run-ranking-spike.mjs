/** Runs only original development fixtures against the approved local model.
 * Host/Catalyst CPU timings are diagnostics, never mobile acceptance evidence.
 * Uses the actual app WordPiece preflight and lexical baseline, no npm install.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { loadQaDomain, repositoryRoot as root } from './qa-module.mjs';
const directory = path.resolve(process.argv[2] ?? '/private/tmp/gstudy-t28-minilm');
const { encodeAsciiWordPiece } = await loadQaDomain('wordpiece.ts');
const { rankDictionaryCandidates } = await loadQaDomain('baseline.ts');
const candidate = JSON.parse(await readFile(path.join(root, 'scripts/language-ai/minilm-candidate.json'), 'utf8'));
const bytes = await readFile(path.join(directory, 'model.onnx'));
if (bytes.length !== candidate.model.bytes || createHash('sha256').update(bytes).digest('hex') !== candidate.model.sha256) throw Error('Model hash/size mismatch');
const vocabulary = new Map((await readFile(path.join(directory, 'vocab.txt'), 'utf8')).trimEnd().split('\n').map((word, index) => [word, index]));
const fixtures = JSON.parse(await readFile(path.join(root, 'scripts/language-ai/ranking-fixtures.json'), 'utf8')).cases;
const texts = fixtures.flatMap(item => [item.context, ...item.candidates]);
// Repeats exercise a single owned context, not multiple sessions or fake cold loads.
texts.push(...Array(30).fill(fixtures[0].context));
const tokens = texts.map(text => encodeAsciiWordPiece(text, vocabulary));
if (tokens.some(result => result.kind !== 'tokens')) throw Error('Unsupported or over-budget fixture');
const run = spawnSync(path.resolve(process.argv[3] ?? path.join(directory, 'spike-ort')), [path.join(directory, 'model.onnx')], { input: tokens.map(result => result.ids.join(' ')).join('\n') + '\n', encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 });
if (run.status !== 0) throw Error(`Native spike failed ${run.status}: ${run.stderr}`);
const outputs = run.stdout.trim().split('\n').map(line => JSON.parse(line));
if (outputs.length !== texts.length) throw Error('Native output count mismatch');
if (outputs.some(row => row.embedding.length !== 384 || row.embedding.some(value => !Number.isFinite(value)) || Math.abs(row.embedding.reduce((sum, x) => sum + x * x, 0) - 1) > 0.001)) throw Error('Invalid embedding');
const cosine = (a, b) => a.reduce((sum, x, i) => sum + x * b[i], 0);
const cases = fixtures.map((entry, index) => {
  const context = outputs[index * 3].embedding;
  const similarities = [0, 1].map(i => cosine(context, outputs[index * 3 + 1 + i].embedding));
  const predicted = similarities[0] === similarities[1] ? null : similarities[0] > similarities[1] ? 0 : 1;
  const ranked = rankDictionaryCandidates(entry.context, entry.candidates.map((example, i) => ({ id: String(i), meaning: 'QA candidate', example, source: 'original-dev-fixture' })));
  return { id: entry.id, predicted, proposedExpected: entry.expected, draftAgreement: predicted === entry.expected, lexicalDraftAgreement: Number(ranked[0].id) === entry.expected, internalSimilarities: similarities };
});
const durations = outputs.slice(-30).map(row => row.ms).sort((a, b) => a - b);
const report = {
  status: 'development-diagnostics-not-acceptance', runtime: JSON.parse(run.stderr.trim().split('\n')[0]),
  modelBytes: bytes.length, supportBytes: (await Promise.all(candidate.supportFiles.map(name => readFile(path.join(directory, name))))).reduce((sum, value) => sum + value.length, 0),
  fixtures: cases.length, draftAgreement: cases.filter(item => item.draftAgreement).length,
  lexicalDraftAgreement: cases.filter(item => item.lexicalDraftAgreement).length,
  warmHost: { n: durations.length, p50Ms: durations[14], p95Ms: durations[28], maxMs: durations[29], maxRssBytes: Math.max(...outputs.map(row => row.hostMaxRssBytes)) }, cases,
  limitations: ['Original English fixtures lack two-reviewer bilingual adjudication.', 'English gloss ranking does not prove Vietnamese dictionary sense selection.', 'No grammar or translation evaluator, grade, mistake or confidence is produced.', 'Mac Catalyst CPU only; iOS device/RN bridge/Android/battery/lifecycle and held-out quality NOT RUN.', 'No production activation or new native runtime.'],
};
await writeFile(path.join(directory, 'ranking-report.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ ...report, cases: undefined }));
