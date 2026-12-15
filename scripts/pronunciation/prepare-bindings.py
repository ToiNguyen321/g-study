#!/usr/bin/env python3
"""Copy repository-owned bindings/podspec into the generated vendor tree.

Run after both approved source transforms. This is authoring/preparation only;
it performs no dependency fetch, codegen, compiler, tests or inference.
"""
import argparse
import hashlib
import json
from pathlib import Path
import shutil

root = Path(__file__).resolve().parents[2]
native = root / 'native/pronunciation'
vendor = root / 'vendor/pronunciation'
if not (vendor / 'upstream/source-lock.json').is_file() or not (vendor / 'dependencies/dependency-lock.json').is_file():
    raise ValueError('Prepare the approved source and native dependencies first')
files = ['acoustic-engine.h', 'acoustic-engine.cc', 'resample.h', 'resample.cc',
         'gstudy-private-log.h', 'ios/recording-decoder.h', 'ios/recording-decoder.mm']
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--check', action='store_true', help='Verify iOS copies without modifying them')
parser.add_argument('--source-only', action='store_true', help='Check shared sources for Android')
args = parser.parse_args()

expected = json.loads((root / 'src/assets/pronunciation/engine-lock.json').read_text())
upstream = vendor / 'upstream'
lock = json.loads((upstream / 'source-lock.json').read_text())
if lock['revision'] != expected['revision'] or lock['archiveSha256'] != expected['sha256']:
    raise SystemExit('Stale pronunciation source. Follow scripts/pronunciation/README.md')
for entry in lock['files']:
    path = upstream / entry['path']
    if path.is_symlink() or hashlib.sha256(path.read_bytes()).hexdigest() != entry['sha256']:
        raise SystemExit('Changed pronunciation source. Follow scripts/pronunciation/README.md')
if args.source_only:
    raise SystemExit(0)


def sync(source, destination):
    if args.check:
        if not destination.is_file() or source.read_bytes() != destination.read_bytes():
            raise SystemExit('Stale iOS bindings. Run python3 scripts/pronunciation/prepare-bindings.py')
    else:
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, destination)


records = []
for name in files:
    source, destination = native / name, vendor / 'bindings' / name
    sync(source, destination)
    records.append({'name': name, 'sha256': hashlib.sha256(source.read_bytes()).hexdigest()})
sync(native / 'GStudyPronunciationCore.podspec', vendor / 'GStudyPronunciationCore.podspec')
if not args.check:
    (vendor / 'bindings/bindings-lock.json').write_text(json.dumps(records, indent=2) + '\n')
