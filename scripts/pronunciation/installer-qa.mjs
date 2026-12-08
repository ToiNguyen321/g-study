/** Exercises the existing T24 installer/storage with real pack bytes and C++
 * initialization. Transport copies approved local release assets because the
 * GitHub Release is not published yet; this is not native/network download QA.
 */
import {
  copyFile,
  mkdir,
  readFile,
  readdir,
  rename,
  rm,
  stat,
  statfs,
  writeFile,
} from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { loadQaModule, repositoryRoot } from './qa-modules.mjs';

const [release, binary, fixtures, directory] = process.argv
  .slice(2)
  .map(value => path.resolve(value));
const descriptor = JSON.parse(
  await readFile(path.join(release, 'descriptor.json'), 'utf8'),
);
const pack = descriptor.catalogEntry;
const { createModelPackInstaller } = loadQaModule(
  path.join(repositoryRoot, 'src/infrastructure/offline-ai/model-pack.ts'),
);
const { createModelPackStorage, modelPackMetadata } = loadQaModule(
  path.join(
    repositoryRoot,
    'src/infrastructure/offline-ai/model-pack-storage.ts',
  ),
);
await mkdir(directory); // Refuse to reuse an earlier QA store.
let generation = 0,
  corrupt = false;
const phases = [],
  nativeChecks = [];
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
function privatePath(name) {
  if (!/^(?:stage|model)_pronunciation-en_[a-f0-9]{32}$/.test(name))
    throw Error('Invalid QA generation');
  return path.join(directory, name);
}
const files = {
  async freeBytes() {
    const info = await statfs(directory);
    return info.bavail * info.bsize;
  },
  async createStage() {
    const name = `stage_pronunciation-en_${String(++generation).padStart(
      32,
      '0',
    )}`;
    await mkdir(privatePath(name));
    return name;
  },
  listNames: () => readdir(directory),
  removeDirectory: name =>
    rm(privatePath(name), { force: true, recursive: true }),
  async readActive() {
    try {
      return await readFile(
        path.join(directory, 'active-pronunciation-en'),
        'utf8',
      );
    } catch (error) {
      if (error.code === 'ENOENT') return null;
      throw error;
    }
  },
  writeMetadata: (stage, text) =>
    writeFile(path.join(privatePath(stage), 'pack-info.json'), text),
  renameDirectory: (from, to) => rename(privatePath(from), privatePath(to)),
  async replaceActive(id, name) {
    if (id !== pack.id) throw Error('Invalid QA owner');
    await writeFile(path.join(directory, 'pointer.tmp'), name);
    await rename(
      path.join(directory, 'pointer.tmp'),
      path.join(directory, 'active-pronunciation-en'),
    );
  },
  async measure(stage, file) {
    const bytes = await readFile(path.join(privatePath(stage), file));
    return { bytes: bytes.length, sha256: digest(bytes) };
  },
};
const storage = createModelPackStorage(files, {
  async download(input) {
    const expected = pack.files.find(file => file.name === input.file);
    if (
      !expected ||
      input.url !== expected.url ||
      input.maxBytes !== expected.bytes ||
      !input.wifiOnly
    )
      throw Error('Installer changed pinned request');
    await copyFile(
      path.join(release, 'files', expected.name),
      path.join(privatePath(input.stage), expected.name),
    );
    if (corrupt && expected.name === 'en.lex.tsv')
      await writeFile(
        path.join(privatePath(input.stage), expected.name),
        'QA corrupted bytes',
      );
  },
  async smokeTest(_pack, stage) {
    const result = spawnSync(
      binary,
      [
        path.join(privatePath(stage), 'model.onnx'),
        path.join(privatePath(stage), 'pronunciada-en.bin'),
        path.join(fixtures, 'en-clean.f32'),
        path.join(fixtures, 'en-clean.target.json'),
      ],
      { encoding: 'utf8', timeout: 120000 },
    );
    if (
      result.status !== 0 ||
      !Number.isFinite(JSON.parse(result.stdout).scores.total)
    )
      throw Error('Staged files failed actual C++ inference');
    nativeChecks.push({ stage, success: true });
  },
  inUse: () => false,
});
const install = createModelPackInstaller([pack], storage, 128 * 1024 * 1024);
const selection = {
  id: pack.id,
  version: pack.version,
  confirmedBytes: pack.files.reduce((n, file) => n + file.bytes, 0),
};
const result = await install(selection, phase => phases.push(phase));
if (result !== 'ready')
  throw Error(`T24 rejected prepared descriptor: ${result}`);
const active = await files.readActive();
const metadata = await readFile(
  path.join(privatePath(active), 'pack-info.json'),
  'utf8',
);
if (metadata !== modelPackMetadata(pack))
  throw Error('Committed metadata differs from pinned descriptor');
corrupt = true;
const corruptResult = await install(selection, () => {});
if (
  corruptResult !== 'invalidPack' ||
  (await files.readActive()) !== active ||
  (await readFile(path.join(privatePath(active), 'pack-info.json'), 'utf8')) !==
    metadata
)
  throw Error('Corrupt replacement changed the active generation');
const report = {
  status: 'PASS',
  owner: 'existing T24 createModelPackInstaller + createModelPackStorage',
  transport:
    'local byte copy; HTTP/redirect/native FS QA remains after publication',
  result,
  phases,
  nativeChecks,
  corruptReplacement: corruptResult,
  previousGenerationPreserved: true,
  metadataBytes: (await stat(path.join(privatePath(active), 'pack-info.json')))
    .size,
  manifestSha256: pack.revision,
};
await writeFile(
  path.join(directory, 'installer-report.json'),
  JSON.stringify(report, null, 2) + '\n',
);
console.log(JSON.stringify(report));
