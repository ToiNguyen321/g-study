/** Tests an NLI hypothesis and quantization agreement only. NLI is not a trained
 * translation evaluator; logits are never mapped to Assessment.score/errors.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { loadQaDomain, repositoryRoot } from './qa-module.mjs';
const directory = path.resolve(process.argv[2] ?? '/private/tmp/gstudy-t28-nli');
const executable = path.resolve(process.argv[3] ?? '/private/tmp/gstudy-t28-minilm/spike-ort');
const candidate = JSON.parse(await readFile(path.join(repositoryRoot, 'scripts/language-ai/nli-candidate.json'), 'utf8'));
const config = JSON.parse(await readFile(path.join(directory, 'config.json'), 'utf8'));
if (JSON.stringify(config.id2label) !== JSON.stringify({ 0: 'ENTAILMENT', 1: 'NEUTRAL', 2: 'CONTRADICTION' })) throw Error('Unexpected label order');
const { encodeAsciiWordPiecePair } = await loadQaDomain('wordpiece.ts');
const vocabulary = new Map((await readFile(path.join(directory, 'vocab.txt'), 'utf8')).trimEnd().split('\n').map((token, i) => [token, i]));
// Original English development labels, awaiting independent review.
const pairs = [
  ['I own two books.', 'I have two books.', 0],
  ['She bought a car.', 'She purchased a car.', 0],
  ['The dog is sleeping.', 'The animal is asleep.', 0],
  ['He returned home.', 'He came back home.', 0],
  ['The child is not awake.', 'The child is asleep.', 0],
  ['A man is riding a bicycle.', 'Someone is cycling.', 0],
  ['I did not see her.', 'I saw her.', 2],
  ['The door is open.', 'The door is closed.', 2],
  ['The meeting is on Monday.', 'The meeting is on Tuesday.', 2],
  ['I own exactly two books.', 'I own exactly three books.', 2],
  ['All students passed the exam.', 'Some students failed the exam.', 2],
  ['No dogs are in the room.', 'There is a dog in the room.', 2],
  ['The animal is asleep.', 'The dog is sleeping.', 1],
  ['She is a doctor.', 'She works at a hospital.', 1],
  ['He owns a bicycle.', 'He owns a red bicycle.', 1],
  ['I went home yesterday.', 'I went home today.', 1],
];
const tokens = pairs.map(([a, b]) => encodeAsciiWordPiecePair(a, b, vocabulary));
if (tokens.some(row => row.kind !== 'tokens')) throw Error('Unsupported pair');
const requests = [...tokens, ...Array(30).fill(tokens[0])];
const input = requests.map(row => `${row.ids.join(' ')}|${row.typeIds.join(' ')}`).join('\n') + '\n';
const reports = [];
for (const variant of candidate.models) {
  const name = variant.file.includes('q4f16') ? 'q4f16' : 'int8';
  const modelPath = path.join(directory, `model-${name}.onnx`);
  const bytes = await readFile(modelPath);
  if (bytes.length !== variant.bytes || createHash('sha256').update(bytes).digest('hex') !== variant.sha256) throw Error('NLI artifact hash/size mismatch');
  // Separate process per candidate: no simultaneous model contexts.
  const run = spawnSync(executable, [modelPath, 'nli'], { input, encoding: 'utf8', maxBuffer: 1024 * 1024 });
  if (run.status !== 0) { reports.push({ variant: name, status: 'native-smoke-failed', exit: run.status, diagnostic: run.stderr.trim().slice(0, 500) }); continue; }
  const rows = run.stdout.trim().split('\n').map(line => JSON.parse(line));
  if (rows.length !== requests.length || rows.some(row => row.classLogits.length !== 3 || row.classLogits.some(x => !Number.isFinite(x)))) throw Error('Invalid NLI output tensor');
  const predictions = rows.slice(0, pairs.length).map(row => row.classLogits.indexOf(Math.max(...row.classLogits)));
  const times = rows.slice(-30).map(row => row.ms).sort((a, b) => a - b);
  reports.push({ variant: name, status: 'development-diagnostics-not-acceptance', bytes: bytes.length, runtime: JSON.parse(run.stderr.trim().split('\n')[0]), draftAgreement: predictions.filter((label, i) => label === pairs[i][2]).length, n: pairs.length, predictions, proposedExpected: pairs.map(row => row[2]), warmHost: { n: times.length, p50Ms: times[14], p95Ms: times[28], maxMs: times[29], maxRssBytes: Math.max(...rows.map(row => row.hostMaxRssBytes)) } });
}
const report = { reports, quantizationPredictionAgreement: reports.every(row => row.predictions) ? reports[0].predictions.filter((label, i) => label === reports[1].predictions[i]).length : null, limitations: ['Original English dev fixtures, not held-out bilingual quality.', 'NLI class prediction is not a translation grade/error or calibrated estimate of learning quality.', 'T25-mediated comparisons may erase translation errors; not accepted as a teacher.', 'License/training provenance unresolved, no production activation.', 'ASCII QA tokenizer only; no RN/iOS physical/Android/energy evidence.'] };
await writeFile(path.join(directory, 'nli-report.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report));
