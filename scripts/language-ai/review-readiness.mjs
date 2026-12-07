/** Checks review completeness only, never approves model quality or release.
 * Missing independent reviewers/corpus coverage must remain NOT RUN.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
const directory = path.resolve(process.argv[2] ?? '/private/tmp/gstudy-t28-corpus-v2');
const corpus = JSON.parse(await readFile(path.join(directory, 'corpus.json'), 'utf8'));
const parse = async file => {
  const lines = (await readFile(path.join(directory, file), 'utf8')).trimEnd().split('\n');
  const headings = lines.shift().split('\t');
  return lines.map(line => Object.fromEntries(line.split('\t').map((value, i) => [headings[i], value])));
};
const [a, b] = await Promise.all(['reviewer-a.tsv', 'reviewer-b.tsv'].map(parse));
const reviewed = (rows, id) => {
  const matches = rows.filter(row => row.id === id);
  return matches.length === 1 && !!matches[0].reviewer?.trim() && /^\d{4}-\d{2}-\d{2}/.test(matches[0].reviewed_at ?? '') && !!matches[0].safety?.trim() && !!matches[0].meaning_or_adequacy?.trim() && !!matches[0].grammar_naturalness?.trim();
};
const complete = corpus.cases.filter(item => reviewed(a, item.id) && reviewed(b, item.id) && a.find(row => row.id === item.id).reviewer !== b.find(row => row.id === item.id).reviewer);
const missing = corpus.cases.length - complete.length;
const report = { status: missing ? 'NOT_RUN' : 'READY_FOR_ADJUDICATION_NOT_APPROVAL', cases: corpus.cases.length, independentlyReviewed: complete.length, missing, qualityMetrics: null, productionEligible: false, limitations: corpus.limitations };
console.log(JSON.stringify(report));
// Expected failure while the corpus is a draft. Never convert missing review to PASS.
process.exitCode = missing ? 2 : 0;
