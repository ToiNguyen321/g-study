import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const ts = require('typescript');
export const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/** Transpiles only these owned, pure domain modules with the existing TypeScript
 * dev dependency. Never evaluates downloaded code or allows arbitrary module names.
 */
export async function loadQaDomain(name) {
  if (!['wordpiece.ts', 'baseline.ts'].includes(name)) throw Error('Unapproved QA module');
  const output = ts.transpileModule(await readFile(path.join(repositoryRoot, 'src/domain/use-cases/offline-language', name), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports = {};
  runInNewContext(output, { exports });
  return exports;
}
