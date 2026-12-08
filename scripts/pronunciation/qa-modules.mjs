/** Runs the app's actual pure frontend/mapper with existing TypeScript. Only
 * trusted repository modules are compiled; downloaded code is never evaluated.
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInThisContext } from 'node:vm';

const require = createRequire(import.meta.url);
const ts = require('typescript');
export const repositoryRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
);
const cache = new Map();
export function loadQaModule(filename) {
  filename = path.resolve(filename);
  if (
    ![
      'src/domain/',
      'src/infrastructure/offline-ai/english-frontend/',
      'src/infrastructure/offline-ai/model-pack.ts',
      'src/infrastructure/offline-ai/model-pack-storage.ts',
      'src/infrastructure/offline-ai/exclusive-job.ts',
      'src/infrastructure/offline-ai/pronunciada-result.ts',
      'src/assets/pronunciation/en-rules.json',
    ].some(prefix => filename.startsWith(path.join(repositoryRoot, prefix)))
  )
    throw Error('Unapproved QA module');
  if (cache.has(filename)) return cache.get(filename).exports;
  const module = { exports: {} };
  cache.set(filename, module);
  const source = readFileSync(filename, 'utf8');
  if (filename.endsWith('.json')) module.exports = JSON.parse(source);
  else {
    const compiled = ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    }).outputText;
    const resolve = name => {
      if (!(name.startsWith('@/') || name.startsWith('.')))
        throw Error('External QA import refused');
      let target = name.startsWith('@/')
        ? path.join(repositoryRoot, 'src', name.slice(2))
        : path.resolve(path.dirname(filename), name);
      if (!target.endsWith('.json')) target += '.ts';
      return loadQaModule(target);
    };
    runInThisContext(`(function(require,module,exports){${compiled}\n})`, {
      filename,
    })(resolve, module, module.exports);
  }
  return module.exports;
}
