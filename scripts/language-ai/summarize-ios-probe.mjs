/** Summarize isolated CPU dev diagnostics from an already approved device run.
 * This does not launch apps, approve models or convert logits into learner grades.
 * Fresh process/session loads retain OS file caches; they are not reboot-cold TTI.
 */
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const scripts = path.dirname(fileURLToPath(import.meta.url));
const directory = path.resolve(process.argv[2] ?? '/private/tmp/gstudy-t28-device-qa');
const load = async file => JSON.parse(await readFile(file, 'utf8'));
const lines = async file => (await readFile(file, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
const quantiles = values => {
  const sorted = [...values].sort((a, b) => a - b);
  if (!sorted.length || sorted.some(x => !Number.isFinite(x))) throw Error('Invalid timing sample');
  return { n: sorted.length, p50: sorted[Math.ceil(sorted.length * 0.5) - 1], p95: sorted[Math.ceil(sorted.length * 0.95) - 1], max: sorted.at(-1) };
};
const candidates = await Promise.all(['minilm', 'grammar', 'nli'].map(name => load(path.join(scripts, `${name}-candidate.json`))));
const variants = [candidates[0].model, candidates[1].model, ...candidates[2].models];
const fixtureCases = (await load(path.join(scripts, 'ranking-fixtures.json'))).cases;
const kinds = ['minilm', 'grammar', 'nli-int8', 'nli-q4f16'];
const reports = [];
for (const [index, kind] of kinds.entries()) {
  const model = await readFile(path.join(directory, 'signed/T28Probe.app', `model-${kind}.onnx`));
  const sha256 = createHash('sha256').update(model).digest('hex');
  if (model.length !== variants[index].bytes || sha256 !== variants[index].sha256) throw Error('Unapproved artifact bytes');
  const input = await readFile(path.join(directory, 'signed/T28Probe.app', `input-${kind.startsWith('nli') ? 'nli' : kind}.txt`));
  const inputs = input.toString().trim().split('\n');
  const cycleRoot = path.join(directory, 'cycles', kind);
  const cycleNames = (await readdir(cycleRoot)).filter(name => /^\d+$/.test(name)).sort((a, b) => Number(a) - Number(b));
  const cycles = [];
  const seenSummaries = new Set();
  for (const name of cycleNames) {
    const base = path.join(cycleRoot, name, 'reports');
    const summaryBytes = await readFile(path.join(base, `${kind}-summary.json`), 'utf8');
    if (seenSummaries.has(summaryBytes)) throw Error('Duplicate/stale cycle report');
    seenSummaries.add(summaryBytes);
    const summary = JSON.parse(summaryBytes);
    const metadata = (await lines(path.join(base, `${kind}-metadata.jsonl`)))[0];
    const rows = await lines(path.join(base, `${kind}.jsonl`));
    if (summary.status !== 0 || summary.case !== kind || metadata.runtime !== '1.30.0' || rows.length !== inputs.length) throw Error('Incomplete device cycle');
    rows.forEach((row, i) => {
      const tensor = row.embedding ?? row.tokenLogits ?? row.classLogits;
      const expected = kind === 'minilm' ? 384 : kind === 'grammar' ? inputs[i].split(' ').length : 3;
      if (!tensor || tensor.length !== expected || tensor.some(x => !Number.isFinite(x))) throw Error('Malformed physical output tensor');
      if (kind === 'minilm' && Math.abs(tensor.reduce((sum, x) => sum + x * x, 0) - 1) > 0.001) throw Error('Invalid normalized embedding');
    });
    let diagnostic;
    if (kind === 'minilm') {
      const predictions = fixtureCases.map((fixture, i) => {
        const cosine = n => rows[i * 3].embedding.reduce((sum, x, j) => sum + x * rows[i * 3 + n].embedding[j], 0);
        return cosine(1) > cosine(2) ? 0 : 1;
      });
      diagnostic = { predictions, draftAgreement: predictions.filter((x, i) => x === fixtureCases[i].expected).length, n: 12 };
    } else if (kind === 'grammar') {
      const flagged = row => Math.max(...row.tokenLogits.slice(1, -1).map(x => 1 / (1 + Math.exp(-x)))) >= 0.92;
      diagnostic = { draftDetected: rows.slice(0, 24).filter((row, i) => i % 2 === 1 && flagged(row)).length, draftFalsePositives: rows.slice(0, 24).filter((row, i) => i % 2 === 0 && flagged(row)).length, nPairs: 12, upstreamHypothesisThreshold: 0.92 };
    } else {
      const expected = [0, 0, 0, 0, 0, 0, 2, 2, 2, 2, 2, 2, 1, 1, 1, 1];
      const predictions = rows.slice(0, 16).map(row => row.classLogits.indexOf(Math.max(...row.classLogits)));
      diagnostic = { predictions, draftAgreement: predictions.filter((x, i) => x === expected[i]).length, n: 16 };
    }
    cycles.push({ loadMs: metadata.loadMs, warmMs: rows.slice(-30).map(row => row.ms), maxRssBytes: Math.max(...rows.map(row => row.hostMaxRssBytes)), ...summary, diagnostic });
  }
  const diagnostic = cycles[0]?.diagnostic;
  if (!diagnostic || cycles.some(cycle => JSON.stringify(cycle.diagnostic) !== JSON.stringify(diagnostic))) throw Error('Unstable diagnostic predictions');
  reports.push({ kind, modelBytes: model.length, sha256, inputSha256: createHash('sha256').update(input).digest('hex'), processSessionLoads: cycles.length, loadMs: quantiles(cycles.map(cycle => cycle.loadMs)), repeatedSingleRequestWarmMs: quantiles(cycles.flatMap(cycle => cycle.warmMs)), processMaxRssBytes: quantiles(cycles.map(cycle => cycle.maxRssBytes)), physicalFootprintBeforeBytes: quantiles(cycles.map(cycle => cycle.physicalFootprintBeforeBytes)), physicalFootprintAfterReleaseBytes: quantiles(cycles.map(cycle => cycle.physicalFootprintAfterReleaseBytes)), thermalStates: [...new Set(cycles.flatMap(cycle => [cycle.thermalBefore, cycle.thermalAfter]))], diagnostic });
}
const report = { status: 'physical-development-diagnostics-not-production-acceptance', device: 'iPhone 15 Pro Max', os: 'iOS 26.0', runtime: 'ONNX Runtime C 1.30.0', execution: 'CPU 2 intra-op / 1 inter-op; isolated Release UIKit host', reports, limitations: ['Original exposed English dev fixtures, not bilingual held-out quality.', 'Fresh process/session loads retain OS file caches, not reboot-cold end-to-end startup.', 'Warm sample repeats one short request; does not characterize broad input lengths.', 'RSS is total process high-water mark, not incremental peak physical footprint.', 'After-release footprint is sampled immediately, not settled idle/leak acceptance.', 'No RN bridge/UI, T25 pipeline, cancel/background/core coexistence or low-tier/Android acceptance.', 'USB-connected device; no battery/energy acceptance, thermal endpoint samples only.', 'Model rights, full tokenizer parity and evaluator capability remain independently gated.'], productionEligible: false };
await writeFile(path.join(directory, 'physical-report.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report));
