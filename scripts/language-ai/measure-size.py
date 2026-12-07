#!/usr/bin/env python3
"""Measure approved spike downloads locally; does not install or execute a model.

Run with the spike directory containing llama-rn.tgz, ios-framework.tar.gz and
Qwen3-0.6B-Q4_K_M.gguf. Output is raw artifact size, never an App Store size delta.
"""
import argparse
import base64
import hashlib
import json
from pathlib import Path
import tarfile


def digest(path, algorithm):
    value = hashlib.new(algorithm)
    with path.open('rb') as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b''):
            value.update(chunk)
    return value.digest()


def measure(directory):
    candidates = json.loads(Path(__file__).with_name('candidates.json').read_text())
    package = directory / 'llama-rn.tgz'
    integrity = 'sha512-' + base64.b64encode(digest(package, 'sha512')).decode()
    if integrity != candidates['runtime']['integrity']:
        raise ValueError('Runtime integrity mismatch')
    with tarfile.open(package) as archive:
        manifest = json.load(archive.extractfile('package/install/native-artifacts.json'))
    ios = next(item for item in manifest['artifacts'] if item['name'] == 'ios-xcframework')
    framework = directory / 'ios-framework.tar.gz'
    if digest(framework, 'sha256').hex() != ios['sha256']:
        raise ValueError('iOS artifact hash mismatch')
    model = candidates['models'][0]
    weights = directory / model['file']
    if weights.stat().st_size != model['bytes'] or digest(weights, 'sha256').hex() != model['sha256']:
        raise ValueError('Model size/hash mismatch')
    with tarfile.open(framework) as archive:
        entries = [entry for entry in archive.getmembers() if entry.isfile()]
        binaries = [
            {'path': item.name, 'bytes': item.size}
            for item in entries
            if item.name.endswith('/rnllama.framework/rnllama')
        ]
        total = sum(item.size for item in entries)
    return {
        'runtimeVersion': candidates['runtime']['version'],
        'verified': ['npm-sha512', 'ios-artifact-sha256', 'model-bytes-sha256'],
        'runtimeTarballBytes': package.stat().st_size,
        'iosArchiveBytes': framework.stat().st_size,
        'iosExpandedFileBytes': total,
        'iosBinaries': binaries,
        'optionalModelBytes': weights.stat().st_size,
        'appBinaryDeltaBytes': None,
        'peakRssBytes': None,
        'limitations': [
            'XCFramework includes device/simulator variants; only the selected slice is linked.',
            'Raw native artifact size is not the stripped app/IPA/App Store download delta.',
            'No production integration, signed archive, device inference or RAM measurement.',
        ],
    }


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory', type=Path)
    args = parser.parse_args()
    print(json.dumps(measure(args.directory), indent=2))
