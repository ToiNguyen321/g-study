#!/usr/bin/env python3
"""Verify/extract the final ZIP, run real app worker and compare with pinned EN.

Fixtures must already be licensed local QA WAVs; never fetch or ship user audio.
Uses only Python stdlib, existing Node/TypeScript and the compiled native worker.
"""
import argparse
import array
import hashlib
import json
import math
from pathlib import Path
import stat
import struct
import subprocess
import wave
import zipfile

ROOT = Path(__file__).resolve().parents[2]


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def verify_extract(release, output):
    descriptor = json.loads((release / 'descriptor.json').read_text())
    archive = release / descriptor['archive']['name']
    if digest(archive) != descriptor['archive']['sha256'] or archive.stat().st_size != descriptor['archive']['bytes']:
        raise ValueError('ZIP does not match release descriptor')
    output.mkdir()
    entries = {entry['name']: entry for entry in descriptor['catalogEntry']['files']}
    with zipfile.ZipFile(archive) as package:
        names = [entry.filename for entry in package.infolist()]
        if len(set(names)) != len(names) or set(names) != set(entries):
            raise ValueError('Unexpected ZIP members')
        for entry in package.infolist():
            if '/' in entry.filename or '\\' in entry.filename or stat.S_ISLNK(entry.external_attr >> 16):
                raise ValueError('Unsafe ZIP member')
            if entry.file_size != entries[entry.filename]['bytes']:
                raise ValueError('Unexpected ZIP entry size')
            data = package.read(entry)
            if hashlib.sha256(data).hexdigest() != entries[entry.filename]['sha256']:
                raise ValueError('ZIP file hash mismatch')
            if data != (release / 'files' / entry.filename).read_bytes():
                raise ValueError('Loose release asset differs from ZIP')
            (output / entry.filename).write_bytes(data)
    installed = sum(path.stat().st_size for path in output.iterdir())
    if installed != descriptor['archive']['installedBytes'] or installed > 100 * 1024 * 1024:
        raise ValueError('Installed pack size mismatch')
    return descriptor


def run(binary, pack, audio, target, result):
    process = subprocess.run([str(binary), str(pack / 'model.onnx'), str(pack / 'pronunciada-en.bin'),
                              str(audio), str(target)], capture_output=True, text=True, timeout=120)
    if process.returncode:
        raise ValueError(f'Native scorer failed ({process.returncode}): {process.stderr[:200]}')
    value = json.loads(process.stdout)
    result.write_text(process.stdout)
    return value


def compare(left, right):
    # Nativeness is intentionally excluded from the v1 app contract and removed.
    # Wall-clock stage timings cannot be equal between two actual native runs.
    left, right = dict(left), dict(right)
    for key in ['nativeness', 'timing_ms']:
        left.pop(key, None)
        right.pop(key, None)
    return left == right


def smoke(release, candidate, binary, fixtures, work):
    # Reject stale workers before unpacking the model or touching fixtures.
    expected = json.loads((ROOT / 'src/assets/pronunciation/engine-lock.json').read_text())['revision']
    revision = subprocess.check_output([str(binary), '--version'], text=True, timeout=10).strip()
    if revision != expected:
        raise ValueError('Unexpected pronunciation worker revision')
    work.mkdir()
    extracted = work / 'from-final-zip'
    descriptor = verify_extract(release, extracted)
    print('Final ZIP integrity and exact loose-asset parity: PASS', flush=True)
    subprocess.run(['node', str(ROOT / 'scripts/pronunciation/artifact-qa.mjs'),
                    'targets', str(extracted), str(work)], check=True)
    cases = json.loads((work / 'cases.json').read_text())
    cases.append({'id': 'en-demo', 'target': str(fixtures / 'en.target.json')})
    mapped, comparisons = [], []
    for case in cases:
        name = case['id']
        wav = fixtures / ('en.wav' if name == 'en-demo' else
                          'en-clean.wav' if name == 'en-mismatch' else name + '.wav')
        with wave.open(str(wav)) as audio:
            if (audio.getnchannels(), audio.getsampwidth(), audio.getframerate()) != (1, 2, 16000):
                raise ValueError('Expected local mono16k PCM16 fixture')
            frames = audio.getnframes()
            pcm = array.array('h', audio.readframes(frames))
        raw = work / (name + '.f32')
        raw.write_bytes(array.array('f', (sample / 32768 for sample in pcm)).tobytes())
        target = Path(case['target']) if 'target' in case else work / (name + '.target.json')
        reference = run(binary, candidate, raw, target, work / (name + '.upstream.json'))
        result_path = work / (name + '.packed.json')
        actual = run(binary, extracted, raw, target, result_path)
        if not compare(reference, actual):
            raise ValueError('Pack transformation changed scoring output: ' + name)
        if not all(math.isfinite(actual['scores'][key]) and 0 <= actual['scores'][key] <= 1 for key in ['total', 'accuracy']):
            raise ValueError('Missing or invalid required scores')
        comparisons.append({'id': name, 'exactScoringParity': True, 'durationMs': round(frames / 16),
                            'fixtureWavSha256': digest(wav), 'targetSha256': digest(target),
                            'overall': actual['scores']['total'], 'accuracy': actual['scores']['accuracy']})
        mapped.append({'id': name, 'target': str(target), 'result': str(result_path), 'durationMs': round(frames / 16)})
        print(name + ': real inference and exact EN bundle parity PASS', flush=True)
    (work / 'mapper-input.json').write_text(json.dumps(mapped))
    mapping = subprocess.run(['node', str(ROOT / 'scripts/pronunciation/artifact-qa.mjs'),
                              'validate', str(work / 'mapper-input.json')], capture_output=True, text=True, check=True)
    mapper = json.loads(mapping.stdout)
    negative = []
    for name, data, expected in [('silence', bytes(16000 * 4), 6),
                                 ('nonfinite', struct.pack('<f', float('nan')) * 16000, 6),
                                 ('overlong', bytes((30 * 16000 + 1) * 4), 3)]:
        audio = work / (name + '.f32')
        audio.write_bytes(data)
        process = subprocess.run([str(binary), str(extracted / 'model.onnx'), str(extracted / 'pronunciada-en.bin'),
                                  str(audio), str(work / 'en-clean.target.json')], capture_output=True, text=True, timeout=120)
        if process.returncode != expected or process.stdout.strip():
            raise ValueError('Invalid audio produced an assessment: ' + name)
        negative.append({'id': name, 'exitCode': process.returncode, 'noAssessment': True})
    report = {'status': 'PASS-artifact-inference-not-held-out-acceptance', 'archive': descriptor['archive'],
              'engineRevision': revision,
              'runtime': 'ONNX Runtime C 1.30.0, existing iOS Mac Catalyst arm64 slice, CPU, one thread',
              'extraction': 'strict member/byte/hash verification, fresh directory, exact loose-assets parity',
              'comparisons': comparisons, 'appMapper': mapper, 'negativeAudio': negative,
              'limits': ['Five exposed smoke cases, not independent held-out quality or accent calibration.',
                         'Host Mac Catalyst, not iPhone/Android/RN decoder/lifecycle/performance acceptance.',
                         'No native runtime, QA media, training data or source development files in ZIP.',
                         'Publication and production quality activation remain separate approvals.']}
    (work / 'inference-report.json').write_text(json.dumps(report, indent=2) + '\n')
    print(json.dumps({'status': report['status'], 'cases': len(cases), 'negative': len(negative)}), flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ['release', 'candidate', 'binary', 'fixtures', 'work']:
        parser.add_argument('--' + name, type=Path, required=True)
    args = parser.parse_args()
    smoke(*(getattr(args, name).resolve() for name in ['release', 'candidate', 'binary', 'fixtures', 'work']))
