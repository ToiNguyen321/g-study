/** Inspect the approved detector's raw token logits, never produce corrections,
 * grades or learner mistakes. Upstream threshold/label semantics are hypotheses
 * until independently reviewed; host diagnostics are not acceptance evidence.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { loadQaDomain, repositoryRoot } from './qa-module.mjs';
const directory = path.resolve(process.argv[2] ?? '/private/tmp/gstudy-t28-grammar');
const executable = path.resolve(process.argv[3] ?? '/private/tmp/gstudy-t28-minilm/spike-ort');
const candidate = JSON.parse(await readFile(path.join(repositoryRoot, 'scripts/language-ai/grammar-candidate.json'), 'utf8'));
const model = await readFile(path.join(directory, 'model.onnx'));
if (model.length !== candidate.model.bytes || createHash('sha256').update(model).digest('hex') !== candidate.model.sha256) throw Error('Grammar model hash/size mismatch');
const { encodeAsciiWordPiece } = await loadQaDomain('wordpiece.ts');
const vocabulary = new Map((await readFile(path.join(directory, 'vocab.txt'), 'utf8')).trimEnd().split('\n').map((token, i) => [token, i]));
const pairs = [
  ['She is at home.', 'She are at home.'],
  ['I have a book.', 'I has a book.'],
  ['They are happy.', 'They is happy.'],
  ['He goes to school.', 'He go to school.'],
  ['We went home yesterday.', 'We goes home yesterday.'],
  ['There are three apples.', 'There is three apples.'],
  ['She does not like coffee.', 'She do not likes coffee.'],
  ['The list of items is long.', 'The list of items are long.'],
  ['I bought a new bicycle.', 'I buyed a new bicycle.'],
  ['He has lived here for years.', 'He has live here for years.'],
  ['This is an interesting book.', 'This is a interesting book.'],
  ['I am a student.', 'I is a student.'],
];
const texts = pairs.flat(); texts.push(...Array(30).fill(pairs[0][0]));
const tokens = texts.map(text => encodeAsciiWordPiece(text, vocabulary));
if (tokens.some(row => row.kind !== 'tokens')) throw Error('Unsupported grammar fixture');
const run = spawnSync(executable, [path.join(directory, 'model.onnx'), 'grammar'], { input: tokens.map(row => row.ids.join(' ')).join('\n') + '\n', encoding: 'utf8', maxBuffer: 1024 * 1024 });
if (run.status !== 0) throw Error(`Grammar native smoke failed ${run.status}: ${run.stderr}`);
const outputs = run.stdout.trim().split('\n').map(line => JSON.parse(line));
if (outputs.length !== texts.length || outputs.some((row, i) => row.tokenLogits.length !== tokens[i].ids.length || row.tokenLogits.some(x => !Number.isFinite(x)))) throw Error('Malformed grammar tensor');
const probability = row => Math.max(...row.tokenLogits.slice(1, -1).map(x => 1 / (1 + Math.exp(-x))));
const threshold = 0.92;
const checks = pairs.map((pair, i) => ({ id: `grammar-dev-${i + 1}`, correctSentenceMaxHypothesizedErrorProbability: probability(outputs[i * 2]), incorrectSentenceMaxHypothesizedErrorProbability: probability(outputs[i * 2 + 1]), draftFalsePositive: probability(outputs[i * 2]) >= threshold, draftDetected: probability(outputs[i * 2 + 1]) >= threshold }));
const times = outputs.slice(-30).map(row => row.ms).sort((a, b) => a - b);
const report = { status: 'development-diagnostics-not-acceptance', modelBytes: model.length, runtime: JSON.parse(run.stderr.trim().split('\n')[0]), proposedThresholdFromUpstream: threshold, nPairs: pairs.length, draftFalsePositives: checks.filter(row => row.draftFalsePositive).length, draftDetected: checks.filter(row => row.draftDetected).length, warmHost: { n: times.length, p50Ms: times[14], p95Ms: times[28], maxMs: times[29], maxRssBytes: Math.max(...outputs.map(row => row.hostMaxRssBytes)) }, checks, limitations: ['One raw logit per token; not correction, explanation or translation assessment.', 'Sigmoid error interpretation/threshold from sparse upstream metadata is not independent GStudy calibration.', 'Training/data provenance, label semantics and bilingual review remain unverified.', 'Only English original development pairs; not held-out precision/recall or safety proof.', 'Host Catalyst CPU only, no physical device/RN bridge/Android/energy acceptance.'] };
await writeFile(path.join(directory, 'grammar-report.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ ...report, checks: undefined }));
