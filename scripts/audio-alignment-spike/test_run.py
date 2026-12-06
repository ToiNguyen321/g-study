"""Structural regressions; actual acoustic behavior is measured by run.py."""

import math
from pathlib import Path
import tempfile
import unittest

from run import paragraph_lexicon, read_words, sentence_cues, tokens


class AlignmentMappingTest(unittest.TestCase):
    def setUp(self):
        self.sentences = [{"id": "one", "text": "I read."}, {"id": "two", "text": "I read!"}]
        self.words = [
            {"text": "i", "start": 0.1, "end": 0.2},
            {"text": "read", "start": 0.2, "end": 0.7},
            {"text": "i", "start": 1.2, "end": 1.3},
            {"text": "read", "start": 1.3, "end": 2.0},
        ]

    def test_repeated_words_map_to_their_own_sentence_and_keep_real_gaps(self):
        cues = sentence_cues(self.sentences, self.words, 2.2)
        self.assertEqual([cue["id"] for cue in cues], ["one", "two"])
        self.assertEqual([(c["startMs"], c["endMs"]) for c in cues], [(100, 700), (1200, 2000)])

    def test_same_word_count_but_wrong_sequence_is_rejected(self):
        self.words[1]["text"] = "write"
        with self.assertRaisesRegex(ValueError, "Word sequence"):
            sentence_cues(self.sentences, self.words, 2.2)

    def test_missing_alignment_is_rejected(self):
        with self.assertRaisesRegex(ValueError, "Word sequence"):
            sentence_cues(self.sentences, self.words[:-1], 2.2)

    def test_invalid_native_times_are_rejected(self):
        for start, end in [(0.1, 0.3), (math.nan, 2.0), (1.3, math.inf), (1.3, 3.0), (1.3, 1.3)]:
            with self.subTest(start=start, end=end):
                words = [dict(word) for word in self.words]
                words[-1].update(start=start, end=end)
                with self.assertRaisesRegex(ValueError, "timeline"):
                    sentence_cues(self.sentences, words, 2.2)

    def test_empty_alignment_and_invalid_duration_are_rejected(self):
        for duration, words in [(0, self.words), (math.nan, self.words), (2, [])]:
            with self.subTest(duration=duration):
                with self.assertRaises(ValueError):
                    sentence_cues(self.sentences, words, duration)

    def test_english_apostrophe_normalization(self):
        self.assertEqual(tokens("I’m ready; don't stop!"), ["i'm", "ready", "don't", "stop"])

    def test_textgrid_uses_word_tier_and_ignores_silence(self):
        text = '''File type = "ooTextFile"
item [1]:
    name = "phones"
    intervals [1]:
        xmin = 0
        xmax = 0.1
        text = "x"
item [2]:
    name = "words"
    intervals [1]:
        xmin = 0
        xmax = 0.2
        text = ""
    intervals [2]:
        xmin = 0.2
        xmax = 0.8
        text = "read"
'''
        self.assertEqual(read_words(text), [{"text": "read", "start": 0.2, "end": 0.8}])

    def test_missing_word_tier_is_rejected(self):
        with self.assertRaises(ValueError):
            read_words('name = "phones"')

    def test_scoping_preserves_all_pronunciations_and_matching_phrases(self):
        with tempfile.TemporaryDirectory() as folder:
            lexicon = Path(folder) / "lexicon.txt"
            lexicon.write_text("i a\nread b\nread c\ni read || a || b\nother d\n")
            self.assertEqual(paragraph_lexicon(lexicon, "I read."), "i a\nread b\nread c\ni read || a || b\n")

    def test_oov_is_rejected_instead_of_using_unknown_phone(self):
        with tempfile.TemporaryDirectory() as folder:
            lexicon = Path(folder) / "lexicon.txt"
            lexicon.write_text("i a\nread b\n<unk> spn\n")
            with self.assertRaisesRegex(ValueError, "Unsupported words"):
                paragraph_lexicon(lexicon, "I gstudyunknown.")


if __name__ == "__main__":
    unittest.main()
