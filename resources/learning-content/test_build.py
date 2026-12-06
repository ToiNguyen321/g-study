import copy, gzip, hashlib, json, unittest
import build_content as b

class ContentTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.lessons=b.read_lessons();cls.decks=b.read_decks();cls.placement=b.read_placement()

    def test_complete_data(self):
        report=b.validate(self.lessons,self.decks,self.placement)
        self.assertEqual((report['lessons'],report['lessonQuizItems'],report['deckEntries'],report['placementItems']),(30,90,200,25))

    def test_bad_answer_rejected(self):
        with self.assertRaises(ValueError): b.question('x','Question',['a','b','c','d'],'5','reason')

    def test_duplicate_option_rejected(self):
        with self.assertRaises(ValueError): b.question('x','Question',['a','A','c','d'],'1','reason')

    def test_bad_offset_rejected(self):
        lessons=copy.deepcopy(self.lessons);lessons[0]['segments'][0]['endOffset']-=1
        with self.assertRaisesRegex(ValueError,'offset mismatch'):b.validate(lessons,self.decks,self.placement)

    def test_wrong_blueprint_rejected(self):
        p=copy.deepcopy(self.placement);p['items'][0]['kind']='grammar'
        with self.assertRaisesRegex(ValueError,'blueprint'):b.validate(self.lessons,self.decks,p)

    def test_pack_roundtrip_and_draft_status(self):
        r=json.loads((b.ROOT/'QA_REPORT.json').read_text());s=json.loads((b.PACKS/'starter-draft.json').read_text());z=(b.PACKS/'full-draft.json.gz').read_bytes();f=json.loads(gzip.decompress(z));
        self.assertEqual(hashlib.sha256(z).hexdigest(),r['packs']['full']['sha256'])
        self.assertEqual(len(z),r['packs']['full']['downloadBytes'])
        self.assertEqual(gzip.decompress(z),(b.PACKS/'full-draft.json').read_bytes())
        self.assertEqual(len(s['placement']['items']),25);self.assertIsNone(f['placement'])
        self.assertTrue(set(x['lessonId'] for x in s['lessons']).isdisjoint(x['lessonId'] for x in f['lessons']))
        for p in (s,f):
            self.assertFalse(p['releaseEligible']);self.assertEqual(p['provenance']['reviewStatus'],'ai-reviewed')

    def test_pronunciation_coverage(self):
        entries=[w for l in self.lessons for w in l['suggestedWords']]+[w for d in self.decks for w in d['entries']]
        self.assertEqual(len(entries),352)
        for w in entries:
            self.assertTrue(all(w.get(k) for k in ('phonetic','partOfSpeech','example','exampleTranslation')))
            self.assertEqual(w['phoneticLocale'],'en-US')
        present=next(w for l in self.lessons for w in l['suggestedWords'] if w['surfaceForm']=='present')
        self.assertEqual(present['partOfSpeech'],'verb')
        self.assertEqual(present['phonetic'],'/prɪˈzɛnt/')

    def test_missing_pronunciation_rejected(self):
        lessons=copy.deepcopy(self.lessons)
        del lessons[0]['suggestedWords'][0]['phonetic']
        with self.assertRaisesRegex(ValueError,'missing enrichment'):
            b.validate(lessons,self.decks,self.placement)

    def test_original_learning_content_preserved(self):
        packs=[json.loads((b.PACKS/(name+'-draft.json')).read_text()) for name in ('starter','full')]
        lessons=sorted([l for p in packs for l in p['lessons']],key=lambda l:l['lessonId'])
        decks=sorted([d for p in packs for d in p['decks']],key=lambda d:d['deckId'])
        placement=next(p['placement'] for p in packs if p['placement'])
        for l in lessons:
            l.pop('version');l.pop('provenance')
            for w in l['suggestedWords']:
                for k in ('phonetic','partOfSpeech','phoneticLocale'):w.pop(k)
        for d in decks:
            d.pop('version');d.pop('provenance')
            for w in d['entries']:
                for k in ('phonetic','partOfSpeech','phoneticLocale','example','exampleTranslation'):w.pop(k)
        placement.pop('provenance')
        original_hash='49fd45440ca042f2ed8061bed4f15a410f3e7afc83225c5674e2064c3476ae3b'
        self.assertEqual(hashlib.sha256(json.dumps(dict(lessons=lessons,decks=decks,placement=placement),sort_keys=True,ensure_ascii=False,separators=(',',':')).encode()).hexdigest(),original_hash)

if __name__=='__main__':unittest.main()
