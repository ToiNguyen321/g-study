#!/usr/bin/env python3
"""Copy repository-owned bindings/podspec into the generated vendor tree.

Run after both approved source transforms. This is authoring/preparation only;
it performs no dependency fetch, codegen, compiler, tests or inference.
"""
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
records = []
for name in files:
    source, destination = native / name, vendor / 'bindings' / name
    destination.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(source, destination)
    records.append({'name': name, 'sha256': hashlib.sha256(source.read_bytes()).hexdigest()})
shutil.copyfile(native / 'GStudyPronunciationCore.podspec', vendor / 'GStudyPronunciationCore.podspec')
(vendor / 'bindings/bindings-lock.json').write_text(json.dumps(records, indent=2) + '\n')
