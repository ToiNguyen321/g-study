"""Check offline/public parity and safe rendering of third-party notice text."""
import hashlib
import importlib.util
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location('legal_documents', ROOT / 'scripts/legal-documents.py')
legal = importlib.util.module_from_spec(spec)
spec.loader.exec_module(legal)
CONTENT = ROOT / 'src/presentation/screens/settings/components/app-information'


class LegalDocumentsTest(unittest.TestCase):
    def setUp(self):
        self.documents = json.loads((CONTENT / 'documents.json').read_text())
        self.publisher = json.loads((CONTENT / 'publisher.json').read_text())
        self.index = json.loads((ROOT / 'src/assets/legal/index.json').read_text())
        self.texts = json.loads((ROOT / 'src/assets/legal/texts.json').read_text())

    def test_public_pages_match_bundled_documents_and_original_notices(self):
        notices = [dict(row, text=self.texts[row['id']]) for row in self.index]
        for kind in ('privacy', 'terms', 'copyright'):
            self.assertEqual(
                (ROOT / f'app-docs/store/{kind}.html').read_text(),
                legal.render_page(kind, self.documents, self.publisher, notices),
            )

    def test_external_notice_markup_is_displayed_as_text(self):
        notice = dict(title='<script>alert(1)</script>', source='"<img src=x>"', text='<iframe src="remote">')
        page = legal.render_page('copyright', self.documents, self.publisher, [notice])
        self.assertNotIn('<script>', page)
        self.assertNotIn('<iframe', page)
        self.assertIn('&lt;iframe', page)

    def test_notice_inventory_has_no_missing_or_modified_payload(self):
        self.assertEqual(len({row['id'] for row in self.index}), len(self.index))
        self.assertEqual(set(self.texts), {row['id'] for row in self.index})
        for row in self.index:
            self.assertEqual(hashlib.sha256(self.texts[row['id']].encode()).hexdigest(), row['sha256'])
        original = json.loads((CONTENT / 'notices.json').read_text())['cmudict']
        self.assertIn(original, self.texts['resource:cmudict'])

    def test_translations_keep_the_same_sections_and_availability_conditions(self):
        for kind in ('privacy', 'terms'):
            vi, en = self.documents[kind]['vi'], self.documents[kind]['en']
            self.assertEqual(len(vi), len(en))
            self.assertEqual([row.get('requiresOfflineTranslation', False) for row in vi],
                             [row.get('requiresOfflineTranslation', False) for row in en])


if __name__ == '__main__':
    unittest.main()
