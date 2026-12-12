#!/usr/bin/env python3
"""Assemble the concrete, checksum-bound upload plan. Never publishes or activates.

Run only after inference, Q4 and installer reports pass for this exact manifest.
Keeps QA media and executables out of both the ZIP and upload list.
"""
import argparse
import hashlib
import json
from pathlib import Path
import re
import shutil

HERE = Path(__file__).resolve().parent


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def prepare(release, inference, installer, q4, target_commit, emulator=None):
    # The asset repository cannot resolve a commit from the app repository.
    # Require the reviewed destination commit rather than borrowing local HEAD.
    if not re.fullmatch(r'[a-f0-9]{40}', target_commit):
        raise ValueError('Expected a full commit SHA from the destination asset repository')
    descriptor = json.loads((release / 'descriptor.json').read_text())
    pinned = json.loads((HERE / 'release-v1.json').read_text())
    if descriptor != pinned:
        raise ValueError('Release descriptor changed; review/update the checked-in lock first')
    for path in [release / descriptor['archive']['name'], *[release / 'files' / entry['name']
                                                         for entry in descriptor['catalogEntry']['files']]]:
        expected = descriptor['archive'] if path.suffix == '.zip' else next(
            entry for entry in descriptor['catalogEntry']['files'] if entry['name'] == path.name)
        if path.stat().st_size != expected['bytes'] or sha(path) != expected['sha256']:
            raise ValueError('Reviewed archive/asset bytes changed')
    evidence = {
        'inference-report.json': json.loads(inference.read_text()),
        'installer-report.json': json.loads(installer.read_text()),
        'q4-verification.json': json.loads(q4.read_text()),
    }
    if emulator:
        report = json.loads(emulator.read_text())
        positive = [case for case in report['cases'] if not case.get('rejected')]
        negative = [case for case in report['cases'] if case.get('rejected')]
        if (report['status'] != 'PASS-emulator-artifact-inference'
                or report['archiveSha256'] != descriptor['archive']['sha256']
                or len(positive) != 5 or len(negative) != 2
                or any(case['exitCode'] != 0 for case in positive)
                or any(case['exitCode'] != 6 for case in negative)
                or report['appMapper']['status'] != 'app-mapper-validated'
                or len(report['appMapper']['cases']) != len(positive)):
            raise ValueError('Emulator evidence does not cover this artifact')
        evidence['emulator-inference-report.json'] = report
    if (evidence['inference-report.json']['status'] != 'PASS-artifact-inference-not-held-out-acceptance'
            or any(evidence['inference-report.json']['archive'][key] != descriptor['archive'][key]
                       for key in ['name', 'bytes', 'sha256', 'installedBytes'])
            or evidence['installer-report.json']['status'] != 'PASS'
            or evidence['installer-report.json']['manifestSha256'] != descriptor['catalogEntry']['revision']
            or evidence['q4-verification.json']['status'] != 'PASS'
            or evidence['q4-verification.json']['scoringSha256'] != next(
                entry['sha256'] for entry in descriptor['catalogEntry']['files'] if entry['name'] == 'model.onnx')):
        raise ValueError('Evidence does not cover this artifact')
    for name, report in evidence.items():
        (release / name).write_text(json.dumps(report, indent=2) + '\n')
    shutil.copyfile(HERE / 'license-evidence.json', release / 'license-review.json')
    shutil.copyfile(HERE / 'RELEASE_NOTES.txt', release / 'RELEASE_NOTES.txt')
    sidecar = descriptor['archive']['name'] + '.sha256'
    (release / sidecar).write_text(descriptor['archive']['sha256'] + '  ' + descriptor['archive']['name'] + '\n')
    names = descriptor['uploadAssets'] + ['descriptor.json', 'SHA256SUMS', sidecar, *evidence,
                                         'license-review.json', 'RELEASE_NOTES.txt']
    plan = {
        'status': 'awaiting-owner-publication-approval', 'repository': 'ToiNguyen321/g-study-assets',
        'releaseTag': descriptor['releaseTag'], 'releaseTitle': descriptor['releaseTitle'],
        'targetCommit': target_commit,
        'archive': descriptor['archive'],
        'assets': [{'path': name, 'bytes': (release / name).stat().st_size, 'sha256': sha(release / name)}
                   for name in names if name != 'SHA256SUMS'],
        'checksumAsset': 'SHA256SUMS',
        'afterApproval': [
            'Verify SHA256SUMS and publish exactly the planned assets with RELEASE_NOTES.txt.',
            'Verify real GitHub asset bytes/redirect hosts, then connect descriptor catalog entry.',
            'Run download/install/assessment/device and quality acceptance; artifact publication is not quality approval.',
        ],
    }
    (release / 'publication-plan.json').write_text(json.dumps(plan, indent=2) + '\n')
    assets = sorted(path for path in release.rglob('*') if path.is_file() and path.name != 'SHA256SUMS')
    (release / 'SHA256SUMS').write_text(''.join(sha(path) + '  ' + path.relative_to(release).as_posix() + '\n'
                                             for path in assets))
    print(json.dumps({'status': plan['status'], 'archiveSha256': plan['archive']['sha256'], 'uploadAssets': len(names)}))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ['release', 'inference', 'installer', 'q4']:
        parser.add_argument('--' + name, type=Path, required=True)
    parser.add_argument('--target-commit', required=True,
                        help='Reviewed full commit SHA in ToiNguyen321/g-study-assets')
    parser.add_argument('--emulator', type=Path)
    args = parser.parse_args()
    prepare(*(getattr(args, name).resolve() for name in ['release', 'inference', 'installer', 'q4']),
            target_commit=args.target_commit,
            emulator=args.emulator.resolve() if args.emulator else None)
