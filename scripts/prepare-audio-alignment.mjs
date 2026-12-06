#!/usr/bin/env node
/** Pinned build-time artifacts. No runtime downloads; rerun after a clean checkout. */
import { createHash } from 'node:crypto';
import {
  mkdir,
  readFile,
  writeFile,
  copyFile,
  readdir,
  stat,
} from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const vendor = path.join(root, 'vendor/audio-alignment');
const downloads = path.join(vendor, 'downloads');
const cached = process.argv[2]; // Optional existing verified downloads, e.g. the approved spike folder.
const artifacts = [
  [
    'sherpa-ios-2.0.3.zip',
    'xcframework/sherpa-onnx-v2.0.3-ios-shared-onnxruntime-static.xcframework.zip',
    33234132,
    '6e35088e42c7ccbacea6377d198cca5e0e05262b11f17c9225af445a5bbb5c5e',
  ],
  [
    'sherpa-android-2.0.3.aar',
    'v2.0.3/sherpa-onnx-2.0.3.aar',
    52411426,
    '4c766e2e74c9d33d595338c21fe3b305c73ba45d47e96a235675c33142a2ec50',
  ],
  [
    'sherpa-android-static-2.0.3.tar.bz2',
    'v2.0.3/sherpa-onnx-v2.0.3-android-static-link-onnxruntime.tar.bz2',
    36158867,
    'fe4ccf7b36a0cb479724df2f1ba0b8fcf896c12118151ee7a25569565e2fbebb',
  ],
  [
    'english-mfa-v3.0.0.tar.bz2',
    'fa-models/english-mfa-v3.0.0.tar.bz2',
    48529641,
    '5c9b19a3011306f58838186eae97fdb73b7af562c1a83dae403bffe9aa789a99',
  ],
];
artifacts.push([
  'sherpa-LICENSE.txt',
  'https://raw.githubusercontent.com/k2-fsa/sherpa-onnx/v2.0.3/LICENSE',
  11358,
  'cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30',
]);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
await mkdir(downloads, { recursive: true });
for (const [filename, source, size, digest] of artifacts) {
  const destination = path.join(downloads, filename);
  let data = await readFile(destination).catch(() => null);
  if (!data && cached)
    data = await readFile(path.resolve(cached, filename)).catch(() => null);
  if (!data) {
    const response = await fetch(
      source.startsWith('https://')
        ? source
        : `https://github.com/k2-fsa/sherpa-onnx/releases/download/${source}`,
      { signal: AbortSignal.timeout(180000) },
    );
    if (!response.ok) throw Error(`Download failed: ${filename}`);
    const chunks = [];
    let received = 0;
    for await (const chunk of response.body) {
      received += chunk.length;
      if (received > size) throw Error(`Oversized artifact: ${filename}`);
      chunks.push(chunk);
    }
    data = Buffer.concat(chunks);
  }
  if (data.length !== size || sha(data) !== digest)
    throw Error(`Untrusted artifact: ${filename}`);
  await writeFile(destination, data);
}
function execute(command, args) {
  const result = spawnSync(command, args, { stdio: 'inherit' });
  if (result.status !== 0) throw Error(`${command} failed`);
}
// Archive bytes are pinned above. Extract only into generated vendor directories.
await mkdir(path.join(vendor, 'ios'), { recursive: true });
await mkdir(path.join(vendor, 'android'), { recursive: true });
execute('unzip', [
  '-q',
  '-o',
  path.join(downloads, artifacts[0][0]),
  '-d',
  path.join(vendor, 'ios'),
]);
const classes = spawnSync(
  'unzip',
  ['-p', path.join(downloads, artifacts[1][0]), 'classes.jar'],
  { maxBuffer: 1024 * 1024 },
);
if (classes.status !== 0) throw Error('Missing Android classes');
await writeFile(
  path.join(vendor, 'android/sherpa-onnx-2.0.3.jar'),
  classes.stdout,
);
execute('tar', [
  '-xjf',
  path.join(downloads, artifacts[2][0]),
  '-C',
  path.join(vendor, 'android'),
]);
execute('tar', ['-xjf', path.join(downloads, artifacts[3][0]), '-C', vendor]);
const model = path.join(vendor, 'assets/gstudy-alignment');
await mkdir(path.join(vendor, 'bridge'), { recursive: true });
for (const filename of ['GStudyAudioAlignment.h', 'GStudyAudioAlignment.mm']) {
  await copyFile(
    path.join(root, 'ios/alignment', filename),
    path.join(vendor, 'bridge', filename),
  );
}
await copyFile(
  path.join(root, 'ios/alignment/GStudyAlignment.podspec'),
  path.join(vendor, 'GStudyAlignment.podspec'),
);
await mkdir(model, { recursive: true });
const files = {};
for (const filename of [
  'meta.json',
  'final.alimdl',
  'tree',
  'lda.mat',
  'phones.txt',
  'lexicon.txt',
  'README.md',
]) {
  const source = path.join(vendor, 'english-mfa-v3.0.0', filename);
  const bytes = await readFile(source);
  files[filename] = { bytes: bytes.length, sha256: sha(bytes) };
  await copyFile(source, path.join(model, filename));
}
await writeFile(
  path.join(model, 'manifest.json'),
  JSON.stringify({ version: 'sherpa-203-mfa-300-v1', files }),
);
await writeFile(
  path.join(model, 'NOTICE.txt'),
  'sherpa-onnx 2.0.3: Apache-2.0, https://github.com/k2-fsa/sherpa-onnx/tree/v2.0.3; see sherpa-LICENSE.txt.\nEnglish MFA v3.0.0 acoustic model and lexicon: CC BY 4.0, https://creativecommons.org/licenses/by/4.0/; https://github.com/MontrealCorpusTools/mfa-models\nPackaged by k2-fsa/sherpa-onnx/scripts/mfa. See README.md for upstream attribution.\n',
);
await copyFile(
  path.join(downloads, 'sherpa-LICENSE.txt'),
  path.join(model, 'sherpa-LICENSE.txt'),
);
// ARM builds statically contain their own ORT. Do not replace the app's existing ORT .so.
// x86 is not selected by the app, but the upstream archive carries a dynamic ORT for it.
const jni = path.join(vendor, 'android/jniLibs');
for (const abi of await readdir(jni)) {
  for (const filename of await readdir(path.join(jni, abi))) {
    if (filename === 'libonnxruntime.so') {
      const { unlink } = await import('node:fs/promises');
      await unlink(path.join(jni, abi, filename));
    }
  }
}
console.log(
  `Prepared verified alignment artifacts in ${path.relative(
    root,
    vendor,
  )}; model ${await stat(path.join(model, 'final.alimdl')).then(
    s => s.size,
  )} bytes`,
);
