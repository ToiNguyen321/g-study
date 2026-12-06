"""Local pipeline regression: source fidelity, trust failures and reproducibility."""

import importlib.util
from pathlib import Path
import sqlite3
import tempfile
import unittest
import gzip
from contextlib import closing

spec = importlib.util.spec_from_file_location("build_en_vi", Path(__file__).with_name("build-en-vi.py"))
pipeline = importlib.util.module_from_spec(spec)
spec.loader.exec_module(pipeline)


class BuildDictionaryTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.source = self.root / "source.sqlite"
        with closing(sqlite3.connect(self.source)) as db, db:
            db.executescript("""
                CREATE TABLE words(id INTEGER PRIMARY KEY,word TEXT,lang_code TEXT);
                CREATE TABLE definitions(id INTEGER PRIMARY KEY,definition TEXT,pos TEXT,sub_pos TEXT,definition_lang TEXT);
                CREATE TABLE word_definitions(id INTEGER PRIMARY KEY,word_id INTEGER,definition_id INTEGER,example TEXT);
                CREATE TABLE pronunciations(id INTEGER PRIMARY KEY,word_id INTEGER,ipa TEXT,region TEXT);
                INSERT INTO words VALUES(1,'  Habit  ','en'),(2,'xin chào','vi'),(3,'No pronunciation','en');
                INSERT INTO definitions VALUES(1,'thói quen','N','countable','vi'),(2,'tập quán',NULL,NULL,'vi'),(3,'không có phiên âm',NULL,NULL,'vi');
                INSERT INTO word_definitions VALUES(11,1,1,'A daily habit.'),(12,1,2,NULL),(13,3,3,NULL);
                INSERT INTO pronunciations VALUES(1,1,'/ˈhæbɪt/','US'),(2,1,'/ˈhæbɪt/','UK');
            """)
        for name in ("LICENSE", "ATTRIBUTION.md"):
            (self.root / name).write_text("Project-authored fixture only.\n")
        self.lock = self.root / "lock.json"
        self.write_lock()

    def write_lock(self):
        pipeline.dump(self.lock, {
            "repository": "https://github.com/skypediacode/english-vietnamese-dictionary",
            "commit": "a" * 40,
            "sha256": pipeline.sha256(self.source),
            "documents": {name: pipeline.sha256(self.root / name) for name in ("LICENSE", "ATTRIBUTION.md")},
        })

    def test_preserves_meaning_order_nullable_fields_and_all_regional_ipa(self):
        output = self.root / "pack"
        report = pipeline.build(self.source, self.lock, output)
        self.assertEqual(report["counts"]["entries"], 2)
        with closing(sqlite3.connect(output / "dictionary-en-vi-v1.sqlite")) as db:
            self.assertEqual(db.execute("PRAGMA integrity_check").fetchall(), [("ok",)])
            self.assertEqual(db.execute("PRAGMA foreign_key_check").fetchall(), [])
            self.assertEqual(db.execute("PRAGMA application_id").fetchone()[0], 0x47534431)
            self.assertEqual(db.execute("SELECT normalized_form FROM dictionary_forms ORDER BY normalized_form").fetchall(), [("habit",), ("no pronunciation",)])
            senses = db.execute("SELECT meaning,phonetic,part_of_speech,example FROM dictionary_senses ORDER BY id").fetchall()
            self.assertEqual(senses[0], ("thói quen", "/ˈhæbɪt/ (US) · /ˈhæbɪt/ (UK)", "N · countable", "A daily habit."))
            self.assertEqual(senses[1][0], "tập quán")
            self.assertEqual(senses[2], ("không có phiên âm", None, None, None))
        descriptor = pipeline.read_json(output / "dictionary-en-vi.json")
        self.assertFalse(descriptor["enabled"])
        self.assertIsNone(descriptor["download"]["url"])
        self.assertEqual(descriptor["installed"]["entryCount"], 2)
        self.assertEqual(gzip.decompress((output / "dictionary-en-vi-v1.sqlite.gz").read_bytes()), (output / "dictionary-en-vi-v1.sqlite").read_bytes())

    def test_repeated_build_has_identical_sqlite_and_gzip_hashes(self):
        first = pipeline.build(self.source, self.lock, self.root / "first")
        second = pipeline.build(self.source, self.lock, self.root / "second")
        self.assertEqual(first["download"], second["download"])
        self.assertEqual(first["installed"], second["installed"])
        with self.assertRaises(FileExistsError):
            pipeline.build(self.source, self.lock, self.root / "first")

    def test_changed_source_and_attribution_are_rejected_before_output(self):
        with self.source.open("ab") as file:
            file.write(b"changed")
        with self.assertRaisesRegex(ValueError, "hash differs"):
            pipeline.build(self.source, self.lock, self.root / "changed")
        self.assertFalse((self.root / "changed").exists())
        self.write_lock()
        (self.root / "ATTRIBUTION.md").write_text("changed")
        with self.assertRaisesRegex(ValueError, "hash differs"):
            pipeline.build(self.source, self.lock, self.root / "changed")

    def test_out_of_bounds_entry_is_reported_and_never_truncated(self):
        with closing(sqlite3.connect(self.source)) as db, db:
            db.execute("UPDATE pronunciations SET ipa=? WHERE word_id=1", ("x" * 301,))
        self.write_lock()
        report = pipeline.build(self.source, self.lock, self.root / "filtered")
        self.assertEqual(report["counts"]["entries"], 1)
        self.assertEqual(report["excludedEntries"], [{"wordId": 1, "reason": "pronunciationBounds"}])

    def test_wrong_language_or_missing_schema_cannot_produce_ready_pack(self):
        with closing(sqlite3.connect(self.source)) as db, db:
            db.execute("UPDATE words SET lang_code='vi'")
        self.write_lock()
        with self.assertRaisesRegex(ValueError, "No eligible"):
            pipeline.build(self.source, self.lock, self.root / "no-english")
        self.assertFalse((self.root / "no-english" / "dictionary-en-vi.json").exists())


if __name__ == "__main__":
    unittest.main()
