#!/usr/bin/env python3
"""Create missing React Native source directories only. Dry-run by default."""
import argparse
from pathlib import Path

BASE = (
    'src/app', 'src/core', 'src/domain/entities', 'src/domain/repositories',
    'src/domain/services', 'src/domain/use-cases', 'src/data/models',
    'src/data/mappers', 'src/data/repositories', 'src/data/datasources',
    'src/infrastructure', 'src/di', 'src/presentation/components',
    'src/presentation/screens', 'src/presentation/hooks',
    'src/presentation/navigation', 'src/presentation/store', 'src/styles',
    'src/locales', 'src/utils', 'src/assets',
)
P0 = ('block', 'text', 'sized-box', 'icon', 'button', 'icon-button', 'input',
      'screen-wrapper', 'header', 'card', 'divider', 'loading', 'empty-state',
      'error-state', 'feedback')


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--root', type=Path, default=Path('.'))
    p.add_argument('--apply', action='store_true', help='Create missing directories')
    p.add_argument('--p0', action='store_true', help='Also scaffold P0 component folders')
    p.add_argument('--sqlite', action='store_true')
    p.add_argument('--remote', action='store_true')
    p.add_argument('--e2e', action='store_true')
    args = p.parse_args()
    root = args.root.resolve(strict=True)
    if not root.is_dir():
        p.error('--root must be an existing directory')
    paths = list(BASE)
    if args.p0:
        paths.extend('src/presentation/components/' + n + '/__test__' for n in P0)
    if args.sqlite:
        paths.append('src/data/datasources/local/sqlite/migrations')
    if args.remote:
        paths.append('src/data/datasources/remote')
    if args.e2e:
        paths.append('e2e')
    # Preflight all ancestors; refuse symlinks and non-directory collisions.
    for rel in paths:
        cursor = root
        for part in Path(rel).parts:
            cursor = cursor / part
            if cursor.is_symlink() or (cursor.exists() and not cursor.is_dir()):
                p.error(f'Unsafe path or non-directory collision: {cursor}')
    for rel in paths:
        target = root / rel
        if target.is_dir():
            print(f'EXISTS  {rel}')
        elif args.apply:
            target.mkdir(parents=True, exist_ok=True)
            print(f'CREATED {rel}')
        else:
            print(f'WOULD CREATE {rel}')
    print('No source files, dependencies, native projects or git changes were generated.')
    print('Empty directories are not tracked by Git; add real implementation files when ready.')


if __name__ == '__main__':
    main()
