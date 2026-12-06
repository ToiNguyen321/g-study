"""Audit source fidelity, actual field coverage and a fixed project-authored corpus.

No network or source mutation. Structural presence and source fidelity are not
linguistic correctness: editorial findings are reported separately and block release.
"""
import argparse
from collections import Counter
from contextlib import closing
import hashlib
import json
from pathlib import Path
import re
import sqlite3
import time
import unicodedata


def normalize(text):
    return re.sub(r"\s+", " ", unicodedata.normalize("NFC", text).strip()).lower()


def audit(pack, source, corpus, editorial):
    with closing(sqlite3.connect(pack.resolve().as_uri() + "?mode=ro", uri=True)) as db, closing(sqlite3.connect(source.resolve().as_uri() + "?mode=ro", uri=True)) as original:
        for connection in (db, original):
            connection.execute("PRAGMA query_only=ON")
            connection.execute("PRAGMA trusted_schema=OFF")
        form_entries = set(db.execute("SELECT normalized_form,entry_id FROM dictionary_forms"))
        forms = {key for key, _ in form_entries}
        mismatches = []
        fields = Counter()
        rows = db.execute("SELECT id,entry_id,meaning,phonetic,part_of_speech,example FROM dictionary_senses ORDER BY id").fetchall()
        ipa_cache = {}
        for sense_id, entry_id, meaning, phonetic, pos, example in rows:
            link_id = int(re.search(r"(\d+)$", sense_id).group(1))
            word_id = int(re.search(r"(\d+)$", entry_id).group(1))
            source_row = original.execute("SELECT link.word_id,d.definition,d.pos,d.sub_pos,link.example,d.definition_lang,w.lang_code,w.word FROM word_definitions link JOIN definitions d ON d.id=link.definition_id JOIN words w ON w.id=link.word_id WHERE link.id=?", (link_id,)).fetchone()
            if not source_row:
                mismatches.append({"senseId": sense_id, "reason": "missingSource"})
                continue
            expected_pos = " · ".join(value for value in source_row[2:4] if value is not None) or None
            if word_id not in ipa_cache:
                ipa_cache[word_id] = " · ".join(f"{ipa} ({region})" if region else ipa for ipa, region in original.execute("SELECT ipa,region FROM pronunciations WHERE word_id=? ORDER BY id", (word_id,))) or None
            if (source_row[0], source_row[1], expected_pos, source_row[4], source_row[5], source_row[6]) != (word_id, meaning, pos, example, "vi", "en") or phonetic != ipa_cache[word_id] or (normalize(source_row[7]), entry_id) not in form_entries:
                mismatches.append({"senseId": sense_id, "reason": "sourceFieldMismatch"})
            for name, value in (("meaning", meaning), ("ipa", phonetic), ("partOfSpeech", pos), ("example", example)):
                if value is not None and value.strip():
                    fields[name] += 1
        passages = json.loads(corpus.read_text(encoding="utf-8"))
        coverage = []
        missing = Counter()
        for passage in passages["passages"]:
            tokens = re.findall(r"[A-Za-z]+(?:['’][A-Za-z]+)*", passage["text"])[:50]
            if len(tokens) != 50:
                raise ValueError("Each QA passage must contain at least 50 word tokens.")
            absent = [normalize(token) for token in tokens if normalize(token) not in forms]
            missing.update(absent)
            coverage.append({"id": passage["id"], "tokens": 50, "matched": 50 - len(absent), "missing": absent})
        if len(coverage) != 20:
            raise ValueError("The fixed corpus must contain 20 passages.")
        matched = sum(passage["matched"] for passage in coverage)
        review = json.loads(editorial.read_text(encoding="utf-8"))
        findings = []
        for item in review["findings"]:
            sense_id = item["senseId"]
            if not db.execute("SELECT 1 FROM dictionary_senses WHERE id=?", (sense_id,)).fetchone():
                sense_id = "s" + re.search(r"(\d+)$", sense_id).group(1)
            value = db.execute("SELECT meaning,phonetic,part_of_speech,example FROM dictionary_senses WHERE id=?", (sense_id,)).fetchone()
            if not value:
                raise ValueError("Editorial finding refers to a missing sense.")
            findings.append({**item, "packSenseId": sense_id, "observed": dict(zip(("meaning", "ipa", "partOfSpeech", "example"), value))})
        # Host SQLite timing is only a reproducible local check, never a mobile benchmark.
        samples = []
        keys = list(forms)[:1000]
        for key in keys:
            start = time.perf_counter_ns()
            db.execute("SELECT s.id,s.meaning FROM dictionary_forms f JOIN dictionary_senses s ON s.entry_id=f.entry_id WHERE f.normalized_form=? ORDER BY s.id LIMIT 50", (key,)).fetchall()
            samples.append((time.perf_counter_ns() - start) / 1e6)
        samples.sort()
        with pack.open("rb") as stream:
            digest = hashlib.file_digest(stream, "sha256").hexdigest()
        return {
            "packSha256": digest,
            "counts": {"forms": len(forms), "senses": len(rows)},
            "sourceFidelity": {"checkedSenses": len(rows), "mismatches": mismatches},
            "fieldPresence": dict(fields),
            "corpus": {"source": passages["source"], "passages": coverage, "tokens": 1000, "matched": matched, "hitRate": matched / 1000, "threshold": 0.9, "result": "PASS" if matched >= 900 else "FAIL", "frequentMisses": missing.most_common(50), "method": "exact surface form; no stemming, alias invention or excluded misses"},
            "editorialReview": {"reviewer": review["reviewer"], "findings": findings, "result": "FAIL" if findings else "PENDING"},
            "hostTiming": {"queries": len(samples), "p95Ms": samples[int(len(samples) * .95)], "environment": "host Python sqlite3; not iOS/Android/Release"},
            "releaseReady": False,
        }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pack", required=True, type=Path)
    parser.add_argument("--source", required=True, type=Path)
    parser.add_argument("--corpus", required=True, type=Path)
    parser.add_argument("--editorial", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    result = audit(args.pack, args.source, args.corpus, args.editorial)
    args.output.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"fidelityMismatches": len(result["sourceFidelity"]["mismatches"]), "coverage": result["corpus"]["hitRate"], "editorialFindings": len(result["editorialReview"]["findings"]), "releaseReady": False}))
