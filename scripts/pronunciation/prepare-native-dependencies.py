#!/usr/bin/env python3
"""Extract approved Fbank-only dependencies. No CMake fetch/build/test is run.

Removes unused explicit instantiations (MFCC/Whisper/raw frames), disables private
diagnostics and retains the Fbank arithmetic unchanged. Eigen is not required by
this subset. Symbol prefixing is supplied by the checked-in native CMake/podspec.
"""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import tarfile
import tempfile
import zipfile

FBANK_SHA = '1f14b426da8701b6e14acf6c72e7517f42710d7239dc2868e6610b8fc46ae4b0'
KISS_SHA = '497103e664168ebe39580b757adbe616f6cf85a16572af581ca7bc42d0ab13fd'
FBANK_SOURCES = {'feature-fbank.cc', 'feature-functions.cc', 'feature-window.cc', 'kaldi-math.cc',
                 'mel-computations.cc', 'online-feature.cc', 'rfft.cc'}
KISS_FILES = {'kiss_fft.c', 'kiss_fftr.c', 'kiss_fft.h', 'kiss_fftr.h', '_kiss_fft_guts.h',
              'kiss_fft_log.h', 'COPYING', 'LICENSES/BSD-3-Clause'}


def verify(path, checksum):
    with path.open('rb') as stream:
        if hashlib.file_digest(stream, 'sha256').hexdigest() != checksum:
            raise ValueError('Unapproved native dependency archive')


def prepare(fbank, kiss, output):
    verify(fbank, FBANK_SHA)
    verify(kiss, KISS_SHA)
    if output.exists():
        raise ValueError('Output must be new; existing source is preserved')
    output.parent.mkdir(parents=True, exist_ok=True)
    stage = Path(tempfile.mkdtemp(prefix='pronunciation-deps-', dir=output.parent))
    try:
        with tarfile.open(fbank, 'r:gz') as archive:
            prefix = 'kaldi-native-fbank-1.23.3/'
            for member in archive:
                if not member.name.startswith(prefix):
                    continue
                name = member.name[len(prefix):]
                selected = name == 'LICENSE' or name.startswith('kaldi-native-fbank/csrc/') and (
                    Path(name).suffix == '.h' and not Path(name).name.startswith('test-') or Path(name).name in FBANK_SOURCES)
                if not selected:
                    continue
                if not member.isfile() or '..' in Path(name).parts or member.size > 1024 * 1024:
                    raise ValueError('Unexpected Fbank source')
                with archive.extractfile(member) as stream:
                    content = stream.read().decode()
                if name.endswith('online-feature.cc'):
                    for computer in ['RawAudioSamplesComputer', 'MfccComputer', 'WhisperFeatureComputer']:
                        needle = f'template class OnlineGenericBaseFeature<{computer}>;'
                        if content.count(needle) != 1:
                            raise ValueError('Upstream template patch requires review')
                        content = content.replace(needle, '// GStudy: unused explicit instantiation omitted.')
                if name.endswith('/macros.h'):
                    content = '// Copyright 2026 Xiaomi Corporation. Apache-2.0; see LICENSE.\n// GStudy privacy patch: no waveform diagnostics.\n#pragma once\n#define KNF_LOGE(...) ((void)0)\n'
                target = stage / 'fbank' / name
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_text(content)
        with zipfile.ZipFile(kiss) as archive:
            prefix = 'kissfft-febd4caeed32e33ad8b2e0bb5ea77542c40f18ec/'
            for name in KISS_FILES:
                info = archive.getinfo(prefix + name)
                if info.file_size > 1024 * 1024 or info.is_dir():
                    raise ValueError('Unexpected kissfft source')
                target = stage / 'kissfft' / name
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(archive.read(info))
        files = [{'name': str(file.relative_to(stage)), 'bytes': file.stat().st_size,
                  'sha256': hashlib.sha256(file.read_bytes()).hexdigest()} for file in sorted(stage.rglob('*')) if file.is_file()]
        (stage / 'dependency-lock.json').write_text(json.dumps({'fbankVersion': '1.23.3', 'fbankArchiveSha256': FBANK_SHA,
            'kissfftRevision': 'febd4caeed32e33ad8b2e0bb5ea77542c40f18ec', 'kissfftArchiveSha256': KISS_SHA,
            'patches': ['Fbank-only explicit instantiation', 'discard private diagnostics'], 'files': files}, indent=2) + '\n')
        stage.rename(output)
    except BaseException:
        shutil.rmtree(stage)
        raise


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--fbank', type=Path, required=True)
    parser.add_argument('--kissfft', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    prepare(args.fbank, args.kissfft, args.output)
