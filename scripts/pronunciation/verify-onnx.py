#!/usr/bin/env python3
"""Prove the pinned browser graph retains the published Q4 weights and nodes.

Minimal read-only protobuf field traversal; does not execute a graph, install
ONNX/Python dependencies, modify weights or replace native inference testing.
"""
import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path

BASE_SHA = '17156f4e9342140d795fc24f65637a51109a0c5f4958771801f5fbfa4dc042d5'
SCORING_SHA = 'b1daf6225cd93a792c7ea2b7159eb8fed11945a38a0af4deaabea06884228308'


def fields(data):
    position = 0

    def integer():
        nonlocal position
        value = 0
        for shift in range(0, 70, 7):
            byte = data[position]
            position += 1
            value |= (byte & 127) << shift
            if byte < 128:
                return value
        raise ValueError('Oversized protobuf varint')

    while position < len(data):
        tag = integer()
        field, wire = tag >> 3, tag & 7
        if not field:
            raise ValueError('Invalid protobuf field')
        if wire == 0:
            value = integer()
        else:
            count = integer() if wire == 2 else 8 if wire == 1 else 4 if wire == 5 else -1
            if count < 0 or position + count > len(data):
                raise ValueError('Invalid protobuf extent')
            value = data[position:position + count]
            position += count
        yield field, wire, value


def graph(data):
    graphs = [value for field, _, value in fields(data) if field == 7]
    if len(graphs) != 1:
        raise ValueError('Expected one ONNX graph')
    return list(fields(graphs[0]))


def verify(base, scoring):
    base, scoring = base.read_bytes(), scoring.read_bytes()
    if hashlib.sha256(base).hexdigest() != BASE_SHA or hashlib.sha256(scoring).hexdigest() != SCORING_SHA:
        raise ValueError('Graph differs from pinned upstream')
    original, modified = graph(base), graph(scoring)
    for number in [1, 5, 11, 15]:
        if [v for f, _, v in original if f == number] != [v for f, _, v in modified if f == number]:
            raise ValueError('Node/initializer/input/sparse initializer changed')
    for number, _, tensor in modified:
        if number == 5 and any(field == 13 or (field == 14 and value == 1) for field, _, value in fields(tensor)):
            raise ValueError('External tensor data would be missing from pack')
    bits = Counter()
    for number, _, node in modified:
        if number != 1:
            continue
        values = list(fields(node))
        if not any(field == 4 and value == b'MatMulNBits' for field, _, value in values):
            continue
        for field, _, attribute in values:
            if field != 5:
                continue
            attributes = list(fields(attribute))
            if any(key == 1 and value == b'bits' for key, _, value in attributes):
                bits.update([next(value for key, _, value in attributes if key == 3)])
    if not bits[4]:
        raise ValueError('Expected upstream Q4 MatMulNBits graph')
    return {'status': 'PASS', 'baseSha256': BASE_SHA, 'scoringSha256': SCORING_SHA,
            'nodesAndWeightsByteIdentical': True, 'externalTensorFiles': False,
            'matMulNBits': dict(bits), 'baseOutputs': sum(f == 12 for f, _, _ in original),
            'scoringOutputs': sum(f == 12 for f, _, _ in modified)}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--base', type=Path, required=True)
    parser.add_argument('--scoring', type=Path, required=True)
    args = parser.parse_args()
    print(json.dumps(verify(args.base, args.scoring), indent=2))
