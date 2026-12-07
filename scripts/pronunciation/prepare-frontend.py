#!/usr/bin/env python3
"""Prepare approved English frontend data from the pinned source archive.

Only parses Python literal constants using AST; never imports/runs upstream code.
No inference, training data, network, runtime Python or distribution is involved.
"""
import argparse
import ast
import gzip
import hashlib
import json
import math
from pathlib import Path
import shutil
import tarfile
import tempfile

REVISION = '255fe7a5da6903eae9f94d690fcc77e9d1125cb7'
SHA = '7ba93d5e35bcde5939a0cb7d2d4774dda024f60ae1b3931baf1f0ec7dc60d8e1'
PREFIX = f'pronunciada-{REVISION}/'


def literal(node, values):
    if isinstance(node, ast.Constant):
        return node.value
    if isinstance(node, (ast.List, ast.Tuple, ast.Set)):
        return [literal(item, values) for item in node.elts]
    if isinstance(node, ast.Dict):
        return {literal(key, values): literal(value, values) for key, value in zip(node.keys, node.values)}
    if isinstance(node, ast.Name) and node.id in values:
        return values[node.id]
    if isinstance(node, ast.Attribute) and isinstance(node.value, ast.Name) and node.value.id == 'C':
        return {'P_COMMON': math.log(0.5), 'P_MED': math.log(0.25), 'P_LOW': math.log(0.1)}[node.attr]
    if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id == 'set' and len(node.args) == 1:
        return list(literal(node.args[0], values))
    if isinstance(node, ast.BinOp) and isinstance(node.op, ast.BitOr):
        return sorted(set(literal(node.left, values)) | set(literal(node.right, values)))
    raise ValueError('Unexpected nonliteral upstream rule; review required')


def prepare(archive, output):
    archive, output = archive.resolve(), output.resolve()
    if output.exists():
        raise ValueError('Output must be new')
    with archive.open('rb') as stream:
        if archive.stat().st_size != 66944215 or hashlib.file_digest(stream, 'sha256').hexdigest() != SHA:
            raise ValueError('Unapproved source archive')
    output.parent.mkdir(parents=True, exist_ok=True)
    stage = Path(tempfile.mkdtemp(prefix='frontend-en-', dir=output.parent))
    try:
        with tarfile.open(archive, 'r:gz') as source:
            def read(name):
                member = source.getmember(PREFIX + name)
                if not member.isfile() or member.size > 2 * 1024 * 1024:
                    raise ValueError('Unsafe frontend member')
                with source.extractfile(member) as stream:
                    return stream.read()
            for source_name, name in [('en.tsv.gz', 'en.lex.tsv'), ('en_lts.tsv.gz', 'en.lts.tsv')]:
                data = gzip.decompress(read('pronunciada/data/lex/' + source_name))
                if len(data) > 8 * 1024 * 1024:
                    raise ValueError('Oversized frontend data')
                (stage / name).write_bytes(data)
            for upstream, name in [('LICENSE', 'CODE-LICENSE'), ('NOTICE', 'NOTICE'),
                                   ('pronunciada/data/lex/LICENSE.txt', 'LEXICON-LICENSE.txt'),
                                   ('docs/LICENSING.md', 'UPSTREAM-LICENSING.md')]:
                (stage / name).write_bytes(read(upstream))
            values = {}
            selected = {'LETTERS', 'WEAK', 'FUNCTION', 'H_WEAK', 'ELIDED', 'VOICELESS', 'PREFIXES', 'LIGATURES'}
            tree = ast.parse(read('pronunciada/text/en.py').decode())
            for node in tree.body:
                name = node.targets[0].id if isinstance(node, ast.Assign) and isinstance(node.targets[0], ast.Name) else (
                    node.target.id if isinstance(node, ast.AnnAssign) and isinstance(node.target, ast.Name) else '')
                if name in selected:
                    values[name] = literal(node.value, values)
                if isinstance(node, ast.ClassDef) and node.name == 'English':
                    for item in node.body:
                        if isinstance(item, ast.Assign) and isinstance(item.targets[0], ast.Name) and item.targets[0].id in ('symbols', 'abbrev'):
                            values[item.targets[0].id] = literal(item.value, values)
            if set(values) != selected | {'symbols', 'abbrev'}:
                raise ValueError('Incomplete frontend rules')
            tokens = read('pronunciada/data/zipa_tokens.txt').decode()
            values['symbolsInventory'] = [line.split()[0] for line in tokens.splitlines() if line.strip() and line.split()[0] not in ('<blk>', '<sos/eos>', '<unk>', '▁')]
            (stage / 'en.rules.json').write_text(json.dumps(values, ensure_ascii=False, separators=(',', ':')) + '\n')
        files = [{'name': item.name, 'bytes': item.stat().st_size, 'sha256': hashlib.sha256(item.read_bytes()).hexdigest()}
                 for item in sorted(stage.iterdir())]
        (stage / 'frontend-metadata.json').write_text(json.dumps({'version': 'en-frontend-v1', 'sourceRevision': REVISION,
            'sourceArchiveSha256': SHA, 'files': files, 'nativeEquivalence': 'NOT RUN', 'distributionUrl': None}, indent=2) + '\n')
        stage.rename(output)
    except BaseException:
        shutil.rmtree(stage)
        raise


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--archive', required=True, type=Path)
    parser.add_argument('--output', required=True, type=Path)
    args = parser.parse_args()
    prepare(args.archive, args.output)
