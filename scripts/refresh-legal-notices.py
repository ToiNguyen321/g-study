#!/usr/bin/env python3
"""Snapshot license texts from resolved runtime dependencies, Pods and resources.

Run after dependency or model changes, with yarn install and pod install already
complete. Reads dependency files only; never modifies generated/native packages.
This inventory preserves notices, but is not a distribution-rights approval.
"""
import argparse
import hashlib
import json
import plistlib
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / 'src/assets/legal'
SOURCES = ROOT / 'app-docs/store/license-sources'
index = []
texts = {}
missing = []


def add(identifier, title, source, text):
    text = text.strip() + '\n'
    texts[identifier] = text
    index.append(dict(id=identifier, title=title, source=source,
                      sha256=hashlib.sha256(text.encode()).hexdigest()))


def resolve_package(name, parent):
    for folder in (parent, *parent.parents):
        path = folder / 'node_modules' / name / 'package.json'
        if path.is_file():
            return path.resolve()
        if folder == ROOT:
            break
    return None


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--bundle-map', type=Path, required=True,
                    help='Metro production iOS source map; excludes build tools from app notices')
args = parser.parse_args()
bundle_map = json.loads(args.bundle_map.read_text())
package_paths = set()


def map_sources(source_map):
    """Metro can emit either a regular or an indexed source map."""
    yield from source_map.get('sources', [])
    for section in source_map.get('sections', []):
        yield from map_sources(section['map'])


for source in map_sources(bundle_map):
    if 'node_modules/' not in source:
        continue
    source_path = Path(source)
    if not source_path.is_absolute():
        source_path = ROOT / source_path
    for parent in source_path.parents:
        package_json = parent / 'package.json'
        if package_json.is_file() and json.loads(package_json.read_text()).get('name'):
            package_paths.add(package_json.resolve())
            break
assert package_paths, 'No runtime packages found in source map'
manifest = json.loads((ROOT / 'package.json').read_text())
# Include direct native/runtime libraries even when their JS wrapper is pruned.
for name in manifest['dependencies']:
    package_path = resolve_package(name, ROOT)
    if package_path is None:
        missing.append(name + ': not installed')
    else:
        package_paths.add(package_path)
queue = sorted(path for path in package_paths if path is not None)
seen = set()
overrides = json.loads((SOURCES / 'package-license-overrides.json').read_text())
while queue:
    path = queue.pop(0)
    if path in seen:
        continue
    seen.add(path)
    package = json.loads(path.read_text())
    name = package['name']
    directory = path.parent
    files = sorted(p for p in directory.iterdir()
                   if p.is_file() and re.match(r'^(licen[cs]e|copying|notice)(\.|$)', p.name, re.I))
    # Meta's split React Native packages reference the monorepo LICENSE rather
    # than ship a duplicate. Preserve that original text, not a fabricated grant.
    if not files and name.startswith('@react-native/') and package.get('license') == 'MIT':
        files = [ROOT / 'node_modules/react-native/LICENSE']
    if not files and name in overrides:
        override = overrides[name]
        assert override['version'] == package['version'], f'Update license source for {name}'
        file = SOURCES / override['file']
        assert hashlib.sha256(file.read_bytes()).hexdigest() == override['sha256'], name
        files = [file]
    if not files:
        missing.append(f'{name}@{package["version"]}: no top-level license text')
    if name in overrides and overrides[name].get('sectionMarker'):
        # These tags publish their license declaration in README, not LICENSE.
        # Preserve that declaration and the standard MIT terms without copying
        # unrelated README images, examples and sponsorship copy into the app.
        marker = overrides[name]['sectionMarker']
        declaration = files[0].read_text().split(marker, 1)[1].strip()
        text = declaration + '\n\n' + (SOURCES / 'MIT-terms.txt').read_text()
    else:
        text = '\n\n'.join(f'{file.name}\n\n{file.read_text()}' for file in files)
    license_id = package.get('license', 'See notices')
    text = f'{package["name"]} {package["version"]}\n{license_id}\n\n{text}'
    identifier = f'npm:{package["name"]}@{package["version"]}'
    repository = package.get('repository', {})
    source = repository.get('url', '') if isinstance(repository, dict) else repository
    add(identifier, f'{package["name"]} {package["version"]}', source or f'https://www.npmjs.com/package/{package["name"]}', text)

ack_path = ROOT / 'ios/Pods/Target Support Files/Pods-GStudy/Pods-GStudy-acknowledgements.plist'
ack = plistlib.loads(ack_path.read_bytes())
for row in ack['PreferenceSpecifiers']:
    if row.get('Title') and row.get('FooterText') and row['Title'] not in ('Acknowledgements', ''):
        add('pod:' + row['Title'], row['Title'] + ' · iOS',
            'CocoaPods acknowledgements · Podfile.lock', row['FooterText'])

for row in json.loads((SOURCES / 'resources.json').read_text()):
    parts = []
    for part in row['parts']:
        data = (SOURCES / part['file']).read_bytes()
        assert hashlib.sha256(data).hexdigest() == part['sha256'], part['file']
        parts.append(part['file'] + '\n\n' + data.decode())
    add('resource:' + row['id'], row['title'], row['source'], '\n\n'.join(parts))

add('resource:cmudict', 'CMUdict · Carnegie Mellon University',
    'https://github.com/cmusphinx/cmudict',
    json.loads((ROOT / 'src/presentation/screens/settings/components/app-information/notices.json').read_text())['cmudict'])
add('resource:google-translate', 'Google Translate · ML Kit',
    'https://developers.google.com/ml-kit/terms',
    'Google Translate and Google ML Kit are provided by Google. Official Google Translate attribution artwork is used without modification.\n'
    'Terms: https://developers.google.com/ml-kit/terms\n'
    'Privacy: https://policies.google.com/privacy\n'
    'Attribution: https://docs.cloud.google.com/translate/attribution\n'
    'No ownership of Google trademarks or artwork is claimed by GStudy.')
ASSETS.mkdir(parents=True, exist_ok=True)
index.sort(key=lambda item: item['title'].casefold())
for name, value in [('index.json', index), ('texts.json', texts)]:
    (ASSETS / name).write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n')
(SOURCES / 'inventory.json').write_text(json.dumps({
    'scope': 'Production iOS Metro source map plus direct runtime dependencies, installed iOS Pod acknowledgements and explicitly listed model/data resources. Inventory is not legal clearance or proof of final native binary contents. Android native inventory needs final release review.',
    'yarnLockSha256': hashlib.sha256((ROOT / 'yarn.lock').read_bytes()).hexdigest(),
    'podLockSha256': hashlib.sha256((ROOT / 'ios/Podfile.lock').read_bytes()).hexdigest(),
    'entries': len(index), 'missingTextsOrPackages': sorted(set(missing)),
}, ensure_ascii=False, indent=2) + '\n')
print(f'Generated {len(index)} notice entries; {len(set(missing))} missing texts/packages require review.')
if missing:
    raise SystemExit('Notice inventory is incomplete; review inventory.json.')
