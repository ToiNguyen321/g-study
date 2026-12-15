# Native pronunciation source

The app compiles the GStudy fork at `6e276865024c25e59ea7bd1f4ccf5369aa074fb1`.
The local archive contains the native source and licensing files. It does not contain the acoustic model.
The published English v1 pack keeps its original provenance and checksums, including the
`255fe7a` source identifier used to create its frontend. The runtime version recorded with
each new assessment identifies the engine compiled into the app.

## Prepare a checkout

From the app root, use Python 3.11+ and the existing pinned native dependencies prepared by
`prepare-native-dependencies.py`. Keep a previous generated source tree outside the build
path when changing revisions. Do not move a tree in use by another build.

```sh
set -e
vendor=vendor/pronunciation
test -f "$vendor/dependencies/dependency-lock.json"
if test -d "$vendor/upstream"; then
  backup=$(mktemp -d "$vendor/previous.XXXXXX")
  mv "$vendor/upstream" "$backup/upstream"
  echo "Saved previous source in $backup"
fi
python3 scripts/pronunciation/prepare-source.py --output "$vendor/upstream"
python3 scripts/pronunciation/prepare-bindings.py
```

Run these steps before building Android or installing iOS pods. The extractor checks the
size and SHA-256 before applying the privacy changes. The compiled worker checks the revision
from the prepared header. Rebuild the native app after changing the engine.

## Reproduce the source archive

Run from the GStudy pronunciation fork containing the pinned commit.

```sh
revision=6e276865024c25e59ea7bd1f4ccf5369aa074fb1
git archive --format=tar.gz --prefix="pronunciada-$revision/" -o "pronunciada-$revision.tar.gz" \
  "$revision" LICENSE NOTICE docs/LICENSING.md cpp/pronunciada/csrc cpp/pronunciada/c-api
shasum -a 256 "pronunciada-$revision.tar.gz"
```

The expected checksum is in `prepare-source.py`. Keep the model release scripts, catalog and
signed-off metadata on their original revision when only the runtime changes.
