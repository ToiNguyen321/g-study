"""Build a local, disabled Skypedia pack; never downloads or publishes data.

Inputs are pinned in a reviewed lock file. Place LICENSE and ATTRIBUTION.md
next to that lock; a source-lock template is shipped alongside this script. Source/license files and any selected
term list must match that lock. Output uses the app's schema-1 allowlist. The
descriptor remains disabled even when all structural checks pass: this script
cannot approve distribution rights, linguistic quality or native transport.
"""

import argparse
import gzip
import hashlib
import json
from pathlib import Path
import re
import shutil
import sqlite3
import sys
import unicodedata


def sha256(path):
    """Hash files incrementally so source size does not become peak RAM."""
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def normalized(value):
    return re.sub(r"\s+", " ", unicodedata.normalize("NFC", value).strip()).lower()


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def dump(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def check_file(path, expected):
    if not isinstance(expected, str) or not re.fullmatch(r"[a-f0-9]{64}", expected):
        raise ValueError("Each input needs a pinned SHA-256.")
    if sha256(path) != expected:
        raise ValueError(f"Input hash differs from lock: {path.name}")


def build(source, lock_path, output, terms=None, version=1, release_repository=None, tier="basic"):
    """Return a measured report, retaining source IDs/order and nullable fields.

    All regional pronunciations are retained in the single display field, in
    source order. No alias, IPA, example, meaning or POS is invented. A value
    outside runtime bounds excludes the entire entry, with its ID/reason in the report.
    Existing output directories are rejected; partial artifacts stay local.
    """
    if type(version) is not int or version < 1:
        raise ValueError("Version must be a positive integer.")
    if release_repository and not re.fullmatch(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+", release_repository):
        raise ValueError("Release repository must be owner/repo.")
    if tier not in ("basic", "full") or (tier == "full" and terms is not None):
        raise ValueError("Full uses all eligible source data, without term selection.")
    pack_id = "dictionary-full" if tier == "full" else "dictionary-basic"
    asset_prefix = "dictionary-full" if tier == "full" else "dictionary-en-vi"
    asset = f"{asset_prefix}-v{version}.sqlite"
    lock = read_json(lock_path)
    if lock.get("repository") != "https://github.com/skypediacode/english-vietnamese-dictionary":
        raise ValueError("Unsupported source repository.")
    if not re.fullmatch(r"[a-f0-9]{40}", lock.get("commit", "")):
        raise ValueError("Pin a full source commit.")
    check_file(source, lock.get("sha256"))
    for name in ("LICENSE", "ATTRIBUTION.md"):
        check_file(lock_path.parent / name, lock.get("documents", {}).get(name))
    selected = None
    if terms:
        check_file(terms, lock.get("selection", {}).get("sha256"))
        if not lock.get("selection", {}).get("license"):
            raise ValueError("Selected terms need source/license metadata in the lock.")
        selected = {normalized(term) for term in terms.read_text(encoding="utf-8").splitlines() if term.strip()}
    elif lock.get("selection"):
        raise ValueError("The locked term selection must be supplied.")

    db = sqlite3.connect(source.resolve().as_uri() + "?mode=ro", uri=True)
    try:
        db.execute("PRAGMA trusted_schema=OFF")
        db.execute("PRAGMA query_only=ON")
        db.enable_load_extension(False)
        expected = {
            "words": {"id", "word", "lang_code"},
            "definitions": {"id", "definition", "pos", "sub_pos", "definition_lang"},
            "word_definitions": {"id", "word_id", "definition_id", "example"},
            "pronunciations": {"id", "word_id", "ipa", "region"},
        }
        for table, columns in expected.items():
            if db.execute("SELECT type FROM sqlite_master WHERE name=?", (table,)).fetchone() != ("table",):
                raise ValueError(f"Missing source table: {table}")
            actual = {row[1] for row in db.execute(f"PRAGMA table_xinfo({table})")}
            if actual != columns:
                raise ValueError(f"Unexpected source columns: {table}")
        if db.execute("PRAGMA integrity_check").fetchall() != [("ok",)]:
            raise ValueError("Invalid source integrity.")
        if db.execute("PRAGMA foreign_key_check").fetchall():
            raise ValueError("Invalid source references.")

        output.mkdir(parents=True, exist_ok=False)
        pack = output / asset
        target = sqlite3.connect(pack)
    except BaseException:
        db.close()
        raise
    target.executescript("""
        PRAGMA page_size=4096;
        PRAGMA journal_mode=DELETE;
        PRAGMA foreign_keys=ON;
        PRAGMA application_id=1196639281;
        PRAGMA user_version=1;
        CREATE TABLE dictionary_entries (id TEXT PRIMARY KEY NOT NULL) STRICT;
        CREATE TABLE dictionary_forms (normalized_form TEXT NOT NULL, entry_id TEXT NOT NULL REFERENCES dictionary_entries(id), PRIMARY KEY(normalized_form,entry_id)) STRICT;
        CREATE TABLE dictionary_senses (id TEXT PRIMARY KEY NOT NULL, entry_id TEXT NOT NULL REFERENCES dictionary_entries(id), meaning TEXT NOT NULL, phonetic TEXT, part_of_speech TEXT, example TEXT) STRICT;
        CREATE INDEX dictionary_senses_entry ON dictionary_senses(entry_id);
    """)
    counts = {"entries": 0, "senses": 0, "forms": 0, "pronunciations": 0}
    excluded = []
    try:
        for word_id, surface in db.execute("SELECT id, word FROM words WHERE lang_code='en' ORDER BY id"):
            if not isinstance(word_id, int) or word_id < 0 or not isinstance(surface, str):
                raise ValueError("Invalid source identity.")
            key = normalized(surface)
            if selected is not None and key not in selected:
                continue
            senses = db.execute("""SELECT link.id, definition.definition, definition.pos, definition.sub_pos, link.example
                FROM word_definitions link JOIN definitions definition ON definition.id=link.definition_id
                WHERE link.word_id=? AND definition.definition_lang='vi' ORDER BY link.id""", (word_id,)).fetchall()
            if not senses:
                continue
            if not key or len(key) > 300:
                excluded.append({"wordId": word_id, "reason": "formBounds"})
                continue
            ipa = db.execute("SELECT ipa,region FROM pronunciations WHERE word_id=? ORDER BY id", (word_id,)).fetchall()
            phonetic = " · ".join(f"{value} ({region})" if region else value for value, region in ipa) or None
            if phonetic and len(phonetic) > 300:
                excluded.append({"wordId": word_id, "reason": "pronunciationBounds"})
                continue
            mapped = []
            for sense_id, meaning, pos, sub_pos, example in senses:
                # Retain sub-POS verbatim; unknown source abbreviations remain abbreviations.
                part = " · ".join(value for value in (pos, sub_pos) if value is not None) or None
                if not meaning.strip() or len(meaning) > 2000 or (part and len(part) > 120) or (example and len(example) > 2000):
                    excluded.append({"wordId": word_id, "reason": "senseBounds", "senseId": sense_id})
                    mapped = []
                    break
                mapped.append(((f"s{sense_id:012d}" if tier == "full" else f"skypedia-sense-{sense_id:012d}"), meaning, part, example))
            if not mapped:
                continue
            identity = f"w{word_id}" if tier == "full" else f"skypedia-word-{word_id:012d}"
            target.execute("INSERT INTO dictionary_entries VALUES (?)", (identity,))
            target.execute("INSERT INTO dictionary_forms VALUES (?,?)", (key, identity))
            for sense_id, meaning, part, example in mapped:
                target.execute("INSERT INTO dictionary_senses VALUES (?,?,?,?,?,?)", (sense_id, identity, meaning, phonetic, part, example))
                counts["senses"] += 1
            counts["entries"] += 1
            counts["forms"] += 1
            counts["pronunciations"] += len(ipa)
        if not counts["entries"]:
            raise ValueError("No eligible English-Vietnamese entries.")
        target.commit()
        target.execute("VACUUM")
        if target.execute("PRAGMA integrity_check").fetchall() != [("ok",)] or target.execute("PRAGMA foreign_key_check").fetchall():
            raise ValueError("Output integrity failed.")
    finally:
        target.close()
        db.close()
    compressed = output / (asset + ".gz")
    with pack.open("rb") as src, compressed.open("xb") as dst:
        with gzip.GzipFile(filename="", mode="wb", fileobj=dst, mtime=0, compresslevel=9) as zipped:
            shutil.copyfileobj(src, zipped)
    report = {
        "source": lock,
        "toolchain": {"python": sys.version, "sqlite": sqlite3.sqlite_version, "gzipLevel": 9},
        "counts": counts,
        "excludedEntries": excluded,
        "download": {"compression": "gzip", "sha256": sha256(compressed), "bytes": compressed.stat().st_size},
        "installed": {"sha256": sha256(pack), "bytes": pack.stat().st_size, "entryCount": counts["entries"]},
        "quality": {"licenseReview": "PENDING", "corpus": "NOT RUN", "coverage": "NOT RUN", "nativeTransport": "NOT RUN"},
    }
    for name in ("LICENSE", "ATTRIBUTION.md"):
        shutil.copyfile(lock_path.parent / name, output / name)
    dump(output / "source-lock.json", lock)
    dump(output / "build-report.json", report)
    (output / "CHANGES.txt").write_text("GStudy: map English entries and Vietnamese meanings to schema 1; preserve source IDs and sense order; combine regional IPA and POS/sub-POS for display; normalize lookup keys; no invented aliases; gzip compression. Not approved for distribution.\n", encoding="utf-8")
    descriptor = {
        "packId": pack_id, "version": version, "schemaVersion": 1,
        "targetLanguage": "en", "explanationLanguage": "vi", "enabled": False,
        "source": {"repository": lock["repository"], "commit": lock["commit"], "sha256": lock["sha256"], "license": "CC-BY-SA-4.0 (upstream claim; review pending)", "attributionUrl": None},
        "download": {"url": f"https://github.com/{release_repository}/releases/download/{asset_prefix}-v{version}/{asset}.gz" if release_repository else None, **report["download"]}, "installed": report["installed"],
    }
    dump(output / "dictionary-en-vi.json", descriptor)
    # Supplemental attribution never substitutes for the pinned upstream document.
    attribution = (output / "ATTRIBUTION.md").read_text(encoding="utf-8")
    attribution += "\n\nGStudy derived pack\n-------------------\nEnglish headwords and Vietnamese senses mapped to GStudy schema 1. No new meanings, examples or IPA generated by this pipeline. Regional IPA and POS/sub-POS combined for display. Normalized exact lookup keys; no invented aliases.\n"
    if lock.get("selection"):
        attribution += "\nTerm selection: " + json.dumps(lock["selection"], ensure_ascii=False) + "\n"
    attribution += "\nDistribution is disabled pending upstream rights, term-list provenance and linguistic quality review. Local QA only.\n"
    (output / "ATTRIBUTION.md").write_text(attribution, encoding="utf-8")
    if report["download"]["bytes"] > 20 * 1024 * 1024 or report["installed"]["bytes"] > 50 * 1024 * 1024:
        raise ValueError("Artifact exceeds P0 cap; inspect local report, do not distribute.")
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, required=True)
    parser.add_argument("--lock", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--terms", type=Path)
    parser.add_argument("--tier", choices=("basic", "full"), default="basic")
    parser.add_argument("--version", type=int, default=1)
    parser.add_argument("--release-repository", help="Candidate owner/repo URL; descriptor still stays disabled")
    args = parser.parse_args()
    print(json.dumps(build(args.source, args.lock, args.output, args.terms, args.version, args.release_repository, args.tier), ensure_ascii=False, indent=2))
