#!/usr/bin/env python3
"""Build a deterministic EN release from the approved candidate and license evidence.

Never downloads, publishes or activates a catalog. ZIP and loose release assets
contain the same files: the existing T24 installer consumes the hash-pinned loose
assets, avoiding a second archive extractor in the app.
"""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import struct
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent
MAX_INSTALLED = 100 * 1024 * 1024
VERSION = '1.0.0'
NAME = 'pronunciation-en-v' + VERSION
REMOVED_PREFIXES = ('carrier/', 'nativeness/')


def sha(data):
    return hashlib.sha256(data).hexdigest()


def encoded(value):
    return (json.dumps(value, ensure_ascii=False, indent=2) + '\n').encode()


def bundle_entries(data):
    """Validate the pinned flat bundle before copying typed arrays, never executing it."""
    if data[:8] != b'PRNCBNDL':
        raise ValueError('Unexpected scoring bundle')
    version, count = struct.unpack_from('<II', data, 8)
    if version != 1 or not 0 < count <= 4096:
        raise ValueError('Unsupported scoring bundle')
    position, entries, names = 16, [], set()
    for _ in range(count):
        length = struct.unpack_from('<H', data, position)[0]
        position += 2
        name = data[position:position + length].decode('utf-8')
        position += length
        kind, rank = struct.unpack_from('<BB', data, position)
        position += 2
        if not name or name in names or kind > 7 or not 0 < rank <= 8:
            raise ValueError('Invalid bundle table')
        shape = struct.unpack_from('<' + 'I' * rank, data, position)
        position += rank * 4
        offset, size = struct.unpack_from('<QQ', data, position)
        position += 16
        if offset % 8 or size > MAX_INSTALLED or offset + size > len(data):
            raise ValueError('Invalid bundle extent')
        names.add(name)
        entries.append((name, kind, shape, offset, size))
    end = (position + 7) // 8 * 8
    for _, _, _, offset, size in sorted(entries, key=lambda entry: entry[3]):
        if offset < end:
            raise ValueError('Overlapping bundle extent')
        end = (offset + size + 7) // 8 * 8
    return [(name, kind, shape, data[offset:offset + size])
            for name, kind, shape, offset, size in entries]


def trim_bundle(data):
    entries = bundle_entries(data)
    if next(blob for name, _, _, blob in entries if name == 'meta/lang') != b'en':
        raise ValueError('Expected English bundle')
    kept = [entry for entry in entries if not entry[0].startswith(REMOVED_PREFIXES)]
    removed = [{'entry': name, 'bytes': len(blob), 'sha256': sha(blob)}
               for name, _, _, blob in entries if name.startswith(REMOVED_PREFIXES)]
    if not any(entry['entry'] == 'carrier/0' for entry in removed):
        raise ValueError('Source changed: expected optional carrier recordings')
    head = 16 + sum(2 + len(name.encode()) + 2 + 4 * len(shape) + 16
                    for name, _, shape, _ in kept)
    offset, table, blocks = (head + 7) // 8 * 8, [], []
    for name, kind, shape, blob in kept:
        name = name.encode()
        table.append(struct.pack('<H', len(name)) + name + struct.pack('<BB', kind, len(shape))
                     + struct.pack('<' + 'I' * len(shape), *shape) + struct.pack('<QQ', offset, len(blob)))
        blocks.append(blob + b'\0' * (-len(blob) % 8))
        offset += (len(blob) + 7) // 8 * 8
    header = b'PRNCBNDL' + struct.pack('<II', 1, len(kept)) + b''.join(table)
    result = header + b'\0' * (-len(header) % 8) + b''.join(blocks)
    if bundle_entries(result) != kept:
        raise ValueError('Retained bundle arrays changed')
    return result, removed


def build(candidate, source_archive, output):
    lock = json.loads((HERE / 'english-candidate.json').read_text())
    frontend = json.loads((HERE / 'frontend-candidate.json').read_text())
    legal_sources = json.loads((HERE / 'licenses/sources.json').read_text())
    for entry in legal_sources['files']:
        data = (HERE / 'licenses' / entry['name']).read_bytes()
        if len(data) != entry['bytes'] or sha(data) != entry['sha256']:
            raise ValueError('License text differs from reviewed evidence')
    if output.exists():
        raise ValueError('Output must be new; preserve artifacts already reviewed')
    # All inputs are pinned source, not filenames or metadata from the network.
    for entry in lock['files']:
        path = candidate / entry['name']
        if path.is_symlink() or path.stat().st_size != entry['bytes'] or sha(path.read_bytes()) != entry['sha256']:
            raise ValueError('Candidate differs from the approved source transform')
    if sha(source_archive.read_bytes()) != frontend['sourceArchiveSha256']:
        raise ValueError('Unexpected source archive')
    output.parent.mkdir(parents=True, exist_ok=True)
    stage = Path(tempfile.mkdtemp(prefix='pronunciation-release-', dir=output.parent))
    try:
        files = stage / 'files'
        files.mkdir()
        for name in ['model.onnx', 'en.lex.tsv', 'en.lts.tsv']:
            shutil.copyfile(candidate / name, files / name)
        bundle, removed = trim_bundle((candidate / 'pronunciada-en.bin').read_bytes())
        (files / 'pronunciada-en.bin').write_bytes(bundle)
        (files / 'LICENSE').write_bytes(
            b'Pronunciation EN v1.0.0: a collection, not a blanket relicensing.\n'
            b'model.onnx: CC-BY-4.0. Scoring bundle: Apache-2.0 AND CC-BY-SA-4.0\n'
            b'(conservative compliance for shared stress assets; see NOTICE).\n'
            b'en.lex.tsv / en.lts.tsv: CMUdict BSD-2-Clause-style.\n\n'
            + (candidate / 'CODE-LICENSE').read_bytes()
            + b'\n\nCC BY 4.0\n' + (HERE / 'licenses/CC-BY-4.0.txt').read_bytes()
            + b'\n\nCC BY-SA 4.0\n' + (HERE / 'licenses/CC-BY-SA-4.0.txt').read_bytes()
            + b'\n\nCMUdict\n' + (HERE / 'licenses/CMUDICT.txt').read_bytes()
            + b'\n\npanphon MIT\n' + (HERE / 'licenses/PANPHON-MIT.txt').read_bytes())
        notice = f'''Pronunciation EN v{VERSION} — GStudy resource pack

Pronunciada by Moglearn: Apache-2.0, source {lock['engineRevision']}.
https://github.com/moglearn/pronunciada/tree/{lock['engineRevision']}
ZIPA by Zhu et al., “ZIPA: A family of efficient models for multilingual phone
recognition”, ACL 2025: CC BY 4.0. https://github.com/lingjzhu/zipa
https://huggingface.co/anyspeech/zipa-small-crctc-500k
Q4 derivative and browser scoring graph by Pronunciada:
https://huggingface.co/kimitonatsu/pronunciada/tree/{lock['modelRepositoryRevision']}
Changed upstream: mixed 4/8-bit MatMulNBits, float16 storage, merged tables,
additional intermediate graph outputs for scoring. GStudy does not requantize.

GStudy changes: keep only English bundle and frontend lexicon/LTS, remove embedded
carrier recordings and the optional nativeness projection; preserve every other
typed array byte-for-byte. No training/test audio, other language bundle, browser,
WASM, Python, developer code, optimizer or native runtime is distributed here.
ZIPA's multilingual token inventory and the shared stress head remain because
the English scorer reads them. Removing them would change or break EN inference.

CMUdict: Copyright (C) 1993-2015 Carnegie Mellon University, BSD-2-Clause-style.
TSV files are derived pronunciations and letter-to-sound data, not speech audio.
Scoring/calibration data acknowledgments: FLEURS (Conneau et al., 2022, Google,
CC BY 4.0); speechocean762 (Zhang et al., Interspeech 2021, OpenSLR SLR101,
CC BY 4.0); Common Voice (Mozilla, CC0); panphon feature table (MIT).

Shared stress_v3 was trained on EN/DE/ES/IT/PT/RU references. Upstream declares
Apache-2.0 but records a share-alike classification question for lexicon-derived
labels. This distribution preserves the upstream declaration and also complies
with CC BY-SA 4.0 for the scoring bundle; attribution: Wiktionary contributors
(https://en.wiktionary.org), via WikiPron (Lee et al., LREC 2020,
https://github.com/CUNY-CL/wikipron). No claim that upstream resolved this question.
Both full licenses are in LICENSE; no additional restrictions apply to that data.
This does not relicense the separately distributed GStudy app or runtime.

Original upstream NOTICE (retained; lists upstream components, not all shipped here):
------------------------------------------------------------------------
'''
        (files / 'NOTICE').write_bytes(notice.encode() + (candidate / 'NOTICE').read_bytes())
        (files / 'LEXICON-LICENSE.txt').write_bytes((candidate / 'LEXICON-LICENSE.txt').read_bytes())
        import tarfile
        with tarfile.open(source_archive) as source:
            data = json.loads(source.extractfile(
                'pronunciada-' + lock['engineRevision'] + '/pronunciada/data/LICENSES_SHIPPED.json').read())
        provenance = {
            'codeRevision': lock['engineRevision'], 'modelRepositoryRevision': lock['modelRepositoryRevision'],
            'sourceArchiveSha256': frontend['sourceArchiveSha256'], 'browserArchive': lock['source'],
            'licenseTextSources': legal_sources['files'],
            'upstreamEnglishComponents': [entry for entry in data['en'] if not entry['path'].startswith(('carrier/', 'calib/nativeness'))],
            'removedBundleEntries': removed,
            'sharedStressCompliance': 'Retain Apache-2.0 and comply with CC-BY-SA-4.0; upstream classification question remains documented.',
            'bundledAppRulesSha256': sha((ROOT / 'src/assets/pronunciation/en-rules.json').read_bytes()),
            'changes': 'gstudy-en-pack-v1: remove carrier/* and nativeness/* only; remaining bundle values unchanged',
        }
        (files / 'PROVENANCE.json').write_bytes(encoded(provenance))
        entries = [{'name': path.name, 'bytes': path.stat().st_size, 'sha256': sha(path.read_bytes()),
                    'format': path.suffix.lstrip('.') or 'text'} for path in sorted(files.iterdir())]
        manifest = {
            'schemaVersion': 1, 'id': 'pronunciation-en', 'version': VERSION, 'artifactVersion': NAME,
            'language': 'en-US', 'files': entries,
            'engineCompatibility': {
                'engine': 'pronunciada-' + lock['engineRevision'], 'sourceRevision': lock['engineRevision'],
                'modelRepositoryRevision': lock['modelRepositoryRevision'], 'onnxRuntimeMinimum': '1.23.0',
                'appIosOrt': '1.30.0', 'appAndroidOrt': '1.32.0', 'provider': 'cpu',
                'nativeArchitectures': ['ios-arm64-device', 'android-arm64-v8a'],
                'iosMinimum': '15.5', 'androidMinSdk': 24,
                'sampleRate': 16000, 'channels': 1, 'maxAudioSeconds': 30, 'strictness': 0.5,
                'frontend': 'en-frontend-v1 (GStudy bundled TS rules + included lexicon/LTS)',
                'requiredMetrics': ['scores.total', 'scores.accuracy', 'words.prob', 'sounds.prob'],
                'quantization': 'upstream Q4 mixed 4/8-bit weights; float16 storage elsewhere; float32 arithmetic',
                'qualityAcceptance': 'pending independent corpus/device acceptance; smoke is not quality approval',
            },
            'payloadBytes': sum(entry['bytes'] for entry in entries),
            'distributionLicenses': ['Apache-2.0', 'CC-BY-4.0', 'CC-BY-SA-4.0', 'CMUdict-BSD-2-Clause-style', 'MIT'],
        }
        (files / 'manifest.json').write_bytes(encoded(manifest))
        installed = sum(path.stat().st_size for path in files.iterdir())
        if installed > MAX_INSTALLED:
            raise ValueError('Installed pack exceeds 100 MiB')
        archive = stage / (NAME + '.zip')
        with zipfile.ZipFile(archive, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as target:
            for path in sorted(files.iterdir()):
                info = zipfile.ZipInfo(path.name, (1980, 1, 1, 0, 0, 0))
                info.compress_type = zipfile.ZIP_DEFLATED
                info.external_attr = 0o100644 << 16
                target.writestr(info, path.read_bytes(), compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
        revision = sha((files / 'manifest.json').read_bytes())
        release_tag = 'pronunciation-en-v' + VERSION + '-' + revision
        release_base = 'https://github.com/ToiNguyen321/g-study-assets/releases/download/' + release_tag
        runtime_files = [{**entry, 'url': release_base + '/' + entry['name']}
                         for entry in entries] + [{'name': 'manifest.json', 'bytes': (files / 'manifest.json').stat().st_size,
                                                   'sha256': revision, 'format': 'json', 'url': release_base + '/manifest.json'}]
        descriptor = {
            'status': 'prepared-unpublished', 'releaseTag': release_tag, 'releaseTitle': 'Pronunciation EN v' + VERSION,
            'archive': {'name': archive.name, 'bytes': archive.stat().st_size, 'sha256': sha(archive.read_bytes()),
                        'installedBytes': installed, 'url': release_base + '/' + archive.name},
            'catalogEntry': {'id': 'pronunciation-en', 'version': NAME,
                             'engine': 'pronunciada-' + lock['engineRevision'], 'language': 'en-US', 'revision': revision,
                             'license': 'Apache-2.0 AND CC-BY-4.0 AND CC-BY-SA-4.0 AND BSD-2-Clause AND MIT',
                             'notice': 'NOTICE', 'provenance': 'PROVENANCE.json',
                             'hosts': ['github.com', 'release-assets.githubusercontent.com'], 'files': runtime_files},
            'uploadAssets': [archive.name] + ['files/' + item['name'] for item in runtime_files],
            'activation': 'Only connect catalog URLs after approved publication; keep quality gate independent.',
        }
        (stage / 'descriptor.json').write_bytes(encoded(descriptor))
        sums = [f"{sha(path.read_bytes())}  {path.relative_to(stage).as_posix()}" for path in
                [archive, stage / 'descriptor.json', *sorted(files.iterdir())]]
        (stage / 'SHA256SUMS').write_text('\n'.join(sums) + '\n')
        stage.rename(output)
        print(json.dumps({'output': str(output), **descriptor['archive'], 'releaseTag': release_tag}))
    except BaseException:
        shutil.rmtree(stage)
        raise


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--candidate', type=Path, required=True)
    parser.add_argument('--source-archive', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    build(args.candidate.resolve(), args.source_archive.resolve(), args.output.resolve())
