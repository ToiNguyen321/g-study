#!/usr/bin/env python3
"""Build the real app C++ worker for isolated host artifact QA using existing ORT.

No SDK install, FetchContent or changes to Pods/vendor. The arm64 Mac Catalyst
slice is diagnostic host evidence, not iOS-device/Android acceptance.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[2]


def build(output):
    output.mkdir(parents=True, exist_ok=True)
    vendor = ROOT / 'vendor/pronunciation'
    upstream, deps = vendor / 'upstream', vendor / 'dependencies'
    for directory, name in [(upstream, 'source-lock.json'), (deps, 'dependency-lock.json')]:
        lock = json.loads((directory / name).read_text())
        for entry in lock['files']:
            path = directory / entry.get('path', entry.get('name', ''))
            if path.is_symlink() or hashlib.sha256(path.read_bytes()).hexdigest() != entry['sha256']:
                raise ValueError('Prepared dependency does not match its source lock')
    framework = ROOT / 'ios/Pods/onnxruntime-c/onnxruntime.xcframework/ios-arm64_x86_64-maccatalyst'
    headers = ROOT / 'ios/Pods/onnxruntime-c/Headers'
    sdk = subprocess.check_output(['xcrun', '--show-sdk-path'], text=True).strip()
    common = ['-O2', '-target', 'arm64-apple-ios15.5-macabi', '-isysroot', sdk,
              '-I' + str(ROOT / 'native/pronunciation'), '-I' + str(upstream / 'cpp'),
              '-I' + str(deps / 'fbank'), '-I' + str(deps / 'kissfft'), '-I' + str(headers),
              '-Dknf=gstudy_pronunciation_knf', '-DPRONUNCIADA_USE_ACCELERATE=1', '-DACCELERATE_NEW_LAPACK']
    for symbol in ['kiss_fft', 'kiss_fft_alloc', 'kiss_fft_cleanup', 'kiss_fft_next_fast_size',
                   'kiss_fft_stride', 'kiss_fftr', 'kiss_fftr_alloc', 'kiss_fftri']:
        common.append('-D' + symbol + '=gstudy_pronunciation_' + symbol)
    sources = sorted((upstream / 'cpp/pronunciada/csrc').glob('*.cc'))
    sources += [upstream / 'cpp/pronunciada/c-api/c-api.cc',
                ROOT / 'native/pronunciation/acoustic-engine.cc',
                ROOT / 'scripts/pronunciation/smoke-main.cc']
    sources += [deps / ('fbank/kaldi-native-fbank/csrc/' + name + '.cc') for name in
                ['feature-fbank', 'feature-functions', 'feature-window', 'kaldi-math', 'mel-computations', 'online-feature', 'rfft']]
    sources += [deps / 'kissfft/kiss_fft.c', deps / 'kissfft/kiss_fftr.c']

    def compile_one(item):
        index, source = item
        obj = output / (str(index) + '.o')
        command = ['xcrun', 'clang' if source.suffix == '.c' else 'clang++', *common]
        if source.suffix != '.c':
            command += ['-std=c++17', '-ffp-contract=off']
        subprocess.run([*command, '-c', str(source), '-o', str(obj)], check=True,
                       stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        return str(obj)

    with ThreadPoolExecutor(max_workers=4) as pool:
        objects = list(pool.map(compile_one, enumerate(sources)))
    binary = output / 'pronunciation-smoke'
    subprocess.run(['xcrun', 'clang++', *common, *objects, '-F' + str(framework),
                    '-framework', 'onnxruntime', '-framework', 'Accelerate',
                    '-framework', 'Foundation', '-framework', 'CoreML',
                    '-Wl,-rpath,' + str(framework), '-o', str(binary)], check=True)
    print(json.dumps({'binary': str(binary), 'compileUnits': len(sources), 'platform': 'Mac-Catalyst-arm64'}))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, required=True)
    try:
        build(parser.parse_args().output.resolve())
    except subprocess.CalledProcessError as error:
        if error.stderr:
            print(error.stderr.decode() if isinstance(error.stderr, bytes) else error.stderr)
        raise
