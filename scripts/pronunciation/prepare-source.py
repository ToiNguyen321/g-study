#!/usr/bin/env python3
"""Extract the approved C++ source only. No downloads, build or inference.

The reproducible privacy patch discards upstream fprintf diagnostics, which may
contain recording/target/model paths. Never patch Pods or generated source by hand.
"""
import argparse
import hashlib
import json
from pathlib import Path, PurePosixPath
import shutil
import tarfile
import tempfile

LOCK = json.loads((Path(__file__).resolve().parents[2] / 'src/assets/pronunciation/engine-lock.json').read_text())
REVISION, SHA256, SIZE = LOCK['revision'], LOCK['sha256'], LOCK['size']
PREFIX = f'pronunciada-{REVISION}/'


def prepare(archive, output):
    archive, output = archive.resolve(), output.resolve()
    if output.exists():
        raise ValueError('Output must be new; existing source is preserved')
    with archive.open('rb') as stream:
        checksum = hashlib.file_digest(stream, 'sha256').hexdigest()
    if archive.stat().st_size != SIZE or checksum != SHA256:
        raise ValueError('Source archive does not match the approved commit')
    output.parent.mkdir(parents=True, exist_ok=True)
    stage = Path(tempfile.mkdtemp(prefix='pronunciada-source-', dir=output.parent))
    files = []
    try:
        with tarfile.open(archive, 'r:gz') as source:
            seen = set()
            for member in source:
                if member.name.rstrip('/') == PREFIX.rstrip('/') and member.isdir():
                    continue
                if not member.name.startswith(PREFIX):
                    raise ValueError('Unexpected source prefix')
                relative = member.name[len(PREFIX):]
                path = PurePosixPath(relative)
                if path.is_absolute() or '..' in path.parts or '\\' in relative or relative in seen:
                    raise ValueError('Unsafe source entry')
                seen.add(relative)
                selected = relative in ('LICENSE', 'NOTICE', 'docs/LICENSING.md') or (
                    relative.startswith(('cpp/pronunciada/csrc/', 'cpp/pronunciada/c-api/')) and
                    path.suffix in ('.h', '.cc') and path.name != 'pronunciada-score.cc')
                if not selected:
                    continue
                if not member.isfile() or member.size > 2 * 1024 * 1024:
                    raise ValueError('Unexpected native source member')
                incoming = source.extractfile(member)
                if incoming is None:
                    raise ValueError('Missing source content')
                with incoming:
                    content = incoming.read().decode('utf-8')
                if relative == 'cpp/pronunciada/c-api/c-api.h':
                    content += f'\n#define GSTUDY_PRONUNCIADA_REVISION "{REVISION}"\n'
                # Rename direct C diagnostics only; fail rather than corrupt a qualified C++ call.
                if 'std::fprintf' in content:
                    raise ValueError('Qualified logging requires an explicit patch review')
                replacements = content.count('fprintf(') if path.suffix == '.cc' else 0
                if replacements:
                    content = '#include "gstudy-private-log.h"\n' + content.replace('fprintf(', 'GStudyDiscardPrivateLog(')
                ort_names = {'pronunciation-acoustic-model.cc': 'pronunciada',
                             'pronunciation-prosody.cc': 'pronunciada-prosody',
                             'pronunciation-sentence-head.cc': 'pronunciada-sentence-head'}
                if path.name in ort_names:
                    before = f'env_(ORT_LOGGING_LEVEL_ERROR, "{ort_names[path.name]}")'
                    if content.count(before) != 1:
                        raise ValueError('ORT logging patch requires explicit review')
                    # Custom ORT logging callback also discards SDK messages with
                    # potentially private local paths. Header ABI checked against
                    # the existing app ORT; no scoring arithmetic is changed.
                    after = before[:-1] + ', +[](void *, OrtLoggingLevel, const char *, const char *, const char *, const char *) {}, nullptr)'
                    content = content.replace(before, after)
                target = stage / relative
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_text(content)
                files.append({'path': relative, 'sha256': hashlib.sha256(content.encode()).hexdigest(),
                              'discardedLogCalls': replacements})
        if not (stage / 'cpp/pronunciada/c-api/c-api.cc').is_file():
            raise ValueError('Missing approved C API')
        (stage / 'source-lock.json').write_text(json.dumps({
            'revision': REVISION, 'archiveSha256': SHA256, 'files': files,
            'patch': 'gstudy-private-log-v2: discard fprintf and ORT diagnostics; arithmetic unchanged',
        }, indent=2) + '\n')
        stage.rename(output)
    except BaseException:
        shutil.rmtree(stage)
        raise


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--archive', type=Path,
                        default=Path(__file__).with_name(f'pronunciada-{REVISION}.tar.gz'))
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    prepare(args.archive, args.output)
