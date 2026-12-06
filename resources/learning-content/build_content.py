#!/usr/bin/env python3
"""Build original GStudy T21 review-only data; no network, release or app mutation."""
from collections import Counter
from pathlib import Path
import csv, gzip, hashlib, json, re, unicodedata

ROOT = Path(__file__).resolve().parent
SOURCE = ROOT / 'source'
PACKS = ROOT / 'packs'
LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1']
EXPECTED = dict(zip(LEVELS, (6, 8, 8, 6, 2)))
RANGES = dict(zip(LEVELS, ((60, 100), (100, 160), (160, 250), (250, 400), (350, 550))))
VERSION = '0.1.0-draft.2'
REFERENCE = 'https://www.coe.int/en/web/common-european-framework-reference-languages/cefr-descriptors'


def check(condition, message):
    if not condition:
        raise ValueError(message)


def provenance():
    return {'sourceType': 'original-gstudy-draft', 'authoringMethod': 'AI-assisted original writing',
            'sourceName': 'GStudy original learning content', 'referenceUrl': REFERENCE,
            'attribution': 'GStudy original draft; CEFR referenced for editorial objectives only.',
            'license': None, 'rightsStatus': 'pending-owner-confirmation',
            'reviewStatus': 'ai-reviewed', 'reviewedAt': '2026-12-06', 'reviewer': 'AI-assisted editorial review',
            'humanReview': 'not-performed; owner waived separate human review for this pack',
            'releaseEligible': False}


def utf16len(s):
    return len(s.encode('utf-16-le')) // 2


def norm(s):
    return ' '.join(unicodedata.normalize('NFC', s).casefold().split())


def words(s):
    return len(re.findall(r"[A-Za-z]+(?:['’-][A-Za-z]+)*", s))


def records(name):
    return [line.strip().split('|') for line in (SOURCE / name).read_text(encoding='utf-8').splitlines() if line.strip()]


def question(qid, prompt, choices, answer, rationale, **extra):
    check(len(choices) == 4 and len({norm(x) for x in choices}) == 4 and all(choices), qid + ': choices')
    check(answer in ('1', '2', '3', '4') and prompt and rationale, qid + ': key/prompt/rationale')
    options = [{'optionId': f'{qid}-o{i+1}', 'text': text} for i, text in enumerate(choices)]
    return {'itemId': qid, 'prompt': prompt, 'options': options, 'correctOptionId': options[int(answer)-1]['optionId'],
            'rationaleVi': rationale, **extra}


# Pronunciation is an editorial, broad US-English transcription of the surface form.
# Multiword stress is a citation-form guide, not a connected-speech prescription.
POS = {'noun', 'verb', 'adjective', 'adverb', 'phrasal verb', 'noun phrase',
       'verb phrase', 'adjective phrase', 'adverbial phrase', 'prepositional phrase', 'preposition', 'conjunction'}
IPA_CHARS = set('abcdefghijklmnopqrstuvwxyzɑæʌɔʊɪɛəɜɡŋʃʒθðʒˈˌ ')


def annotation(pos, ipa):
    check(pos in POS, 'invalid POS: ' + pos)
    check(bool(ipa) and all(c in IPA_CHARS for c in ipa), 'invalid IPA: ' + ipa)
    return {'phonetic': '/' + ipa + '/', 'partOfSpeech': pos, 'phoneticLocale': 'en-US'}


def annotate_lessons(lessons):
    lookup = {}
    for row in records('lesson_pronunciation.txt'):
        check(len(row) == 4 and all(row), 'lesson pronunciation row')
        lesson_id, surface, pos, ipa = row
        key = (lesson_id, surface)
        check(key not in lookup, 'duplicate lesson annotation: ' + str(key))
        lookup[key] = annotation(pos, ipa)
    for lesson in lessons:
        for word in lesson['suggestedWords']:
            key = (lesson['lessonId'], word['surfaceForm'])
            check(key in lookup, 'missing lesson annotation: ' + str(key))
            word.update(lookup.pop(key))
    check(not lookup, 'unused lesson annotations')
    return lessons


def annotate_decks(decks):
    lookup = {}
    deck_id = None
    for row in records('deck_pronunciation.txt'):
        if row[0].startswith('@'):
            check(len(row) == 1, 'deck pronunciation header')
            deck_id = row[0][1:]
            continue
        check(deck_id and len(row) == 5 and all(row), 'deck pronunciation row')
        surface, pos, ipa, example, translation = row
        key = (deck_id, surface)
        check(key not in lookup, 'duplicate deck annotation: ' + str(key))
        check(re.search(r'(?<!\w)' + re.escape(surface) + r'(?!\w)', example, re.I), 'example missing term: ' + surface)
        lookup[key] = {**annotation(pos, ipa), 'example': example, 'exampleTranslation': translation}
    for deck in decks:
        for entry in deck['entries']:
            key = (deck['deckId'], entry['surfaceForm'])
            check(key in lookup, 'missing deck annotation: ' + str(key))
            entry.update(lookup.pop(key))
    check(not lookup, 'unused deck annotations')
    return decks


def read_lessons():
    lessons = []
    current = None
    for row in records('lessons.txt'):
        if row[0].startswith('@'):
            check(len(row) == 6, 'lesson header')
            id_, level, title, desc, topic, tier = row
            id_ = id_[1:]
            check(level in LEVELS and tier in ('starter', 'full'), id_ + ': level/tier')
            current = {'lessonId': id_, 'version': 2, 'level': level, 'title': title, 'descriptionVi': desc,
                       'topicIds': [topic], 'tier': tier, 'sourceText': '', 'segments': [],
                       'suggestedWords': [], 'quiz': [], 'provenance': provenance(), 'audio': None}
            lessons.append(current)
            continue
        check(current is not None, 'missing lesson header')
        id_ = current['lessonId']
        if row[0] == 'S':
            check(len(row) == 3 and all(row[1:]), id_ + ': segment')
            en, vi = row[1:]
            if current['sourceText']:
                current['sourceText'] += ' '
            start = utf16len(current['sourceText'])
            current['sourceText'] += en
            current['segments'].append({'segmentId': f'{id_}-s{len(current["segments"])+1:02}',
                'startOffset': start, 'endOffset': start + utf16len(en), 'text': en, 'translationVi': vi})
        elif row[0] == 'W':
            check(len(row) == 3 and all(row[1:]), id_ + ': word')
            surface, meaning = row[1:]
            example = next((s for s in current['segments'] if re.search(r'(?<!\w)' + re.escape(surface) + r'(?!\w)', s['text'], re.I)), None)
            check(example is not None, f'{id_}: word not in source: {surface}')
            current['suggestedWords'].append({'surfaceForm': surface, 'type': 'phrase' if ' ' in surface else 'word',
                'meaning': meaning, 'example': example['text'], 'exampleTranslation': example['translationVi'],
                'sourceSegmentId': example['segmentId']})
        elif row[0] == 'Q':
            check(len(row) == 8, id_ + ': quiz columns')
            current['quiz'].append(question(f'{id_}-q{len(current["quiz"])+1:02}', row[1], row[2:6], row[6], row[7]))
        else:
            raise ValueError('unknown lesson row: ' + str(row))
    return annotate_lessons(lessons)


def read_decks():
    decks = []
    current = None
    for row in records('decks.txt'):
        if row[0].startswith('@'):
            check(len(row) == 5, 'deck header')
            id_, level, title, topic, tier = row
            current = {'deckId': id_[1:], 'version': 2, 'title': title, 'level': level, 'topicIds': [topic], 'tier': tier,
                       'entries': [], 'provenance': provenance()}
            decks.append(current)
        else:
            check(current is not None and len(row) == 3 and all(row), 'deck entry')
            surface, kind, meaning = row
            check(kind in ('word', 'phrase', 'idiom'), 'deck type')
            current['entries'].append({'entryId': f'{current["deckId"]}-{len(current["entries"])+1:02}',
                                       'surfaceForm': surface, 'type': kind, 'meaning': meaning})
    return annotate_decks(decks)


def read_placement():
    items = []
    for i, row in enumerate(records('placement.txt'), 1):
        check(len(row) == 9, f'placement {i}: columns')
        items.append(question(f'placement-v1-{i:02}', row[2], row[3:7], row[7], row[8], band=row[0], kind=row[1]))
    return {'testVersion': 1, 'items': items, 'provenance': provenance(), 'scoring': {'pointsPerCorrect': 1,
        'bandPassMinCorrect': 4, 'rule': 'highest-consecutive-pass-from-A1; A1 minimum recommendation',
        'nonConsecutivePass': 'low-confidence; offer retest or self-selection', 'unansweredPoints': 0,
        'limitations': 'Uncalibrated reading/vocabulary/grammar screening, not an official CEFR result.'}}


def validate(lessons, decks, placement):
    check(len(lessons) == 30 and Counter(x['level'] for x in lessons) == EXPECTED, 'lesson counts')
    check(Counter(x['level'] for x in lessons if x['tier'] == 'starter') == dict.fromkeys(LEVELS, 1), 'starter levels')
    ids = []
    lengths = []
    for lesson in lessons:
        id_ = lesson['lessonId']; ids.append(id_)
        n = words(lesson['sourceText']); lo, hi = RANGES[lesson['level']]
        check(lo <= n <= hi, f'{id_}: word count {n} outside editorial range {lo}-{hi}')
        lesson['wordCount'] = n; lengths.append((id_, n))
        check(len(lesson['quiz']) == 3 and 5 <= len(lesson['suggestedWords']) <= 10, id_ + ': quiz/words counts')
        check(len({norm(x['surfaceForm']) for x in lesson['suggestedWords']}) == len(lesson['suggestedWords']), id_ + ': duplicate word')
        encoded = lesson['sourceText'].encode('utf-16-le')
        for segment in lesson['segments']:
            ids.append(segment['segmentId'])
            check(encoded[segment['startOffset']*2:segment['endOffset']*2].decode('utf-16-le') == segment['text'], id_ + ': offset mismatch')
        for q in lesson['quiz']:
            ids.append(q['itemId']); ids.extend(x['optionId'] for x in q['options'])
    check(len(decks) == 10 and sum(x['tier']=='starter' for x in decks) == 1, 'deck counts')
    keys = set()
    for deck in decks:
        ids.append(deck['deckId'])
        check(deck['level'] in LEVELS and deck['tier'] in ('starter', 'full'), 'deck level/tier')
        check(len(deck['entries']) == 20, deck['deckId'] + ': entries count')
        check(len({(norm(e['surfaceForm']), e['type']) for e in deck['entries']}) == 20, 'duplicate deck entry')
        for e in deck['entries']:
            ids.append(e['entryId']); keys.add((norm(e['surfaceForm']),e['type']))
    p = placement['items']
    check(len(p)==25, 'placement count')
    for band in LEVELS:
        check(Counter(x['kind'] for x in p if x['band']==band) == {'vocabulary':2,'grammar':1,'reading':2}, band + ': blueprint')
    for q in p:
        ids.append(q['itemId']); ids.extend(x['optionId'] for x in q['options'])
    check(len(ids)==len(set(ids)), 'duplicate IDs')
    entries = [w for l in lessons for w in l['suggestedWords']] + [e for d in decks for e in d['entries']]
    for entry in entries:
        check(all(entry.get(f) for f in ('phonetic','partOfSpeech','example','exampleTranslation')), 'missing enrichment: ' + entry['surfaceForm'])
        check(entry['phoneticLocale'] == 'en-US', 'unexpected pronunciation locale')
        check(entry['phonetic'].startswith('/') and entry['phonetic'].endswith('/'), 'IPA delimiters')
        annotation(entry['partOfSpeech'], entry['phonetic'][1:-1])
    return {'lessons': len(lessons), 'lessonCountByLevel': dict(Counter(x['level'] for x in lessons)),
            'lessonQuizItems': sum(len(x['quiz']) for x in lessons), 'segments': sum(len(x['segments']) for x in lessons),
            'suggestedWords': sum(len(x['suggestedWords']) for x in lessons), 'decks':len(decks),
            'deckEntries':sum(len(d['entries']) for d in decks), 'uniqueDeckKeys': len(keys), 'placementItems':len(p),
            'pronunciationEntries':len(entries), 'partOfSpeechEntries':len(entries), 'bilingualExampleEntries':len(entries),
            'audioAssetCount':0, 'wordCounts': dict(lengths), 'placementAnswerPositions': dict(Counter(x['correctOptionId'][-1] for x in p)),
            'checks': ['counts','blueprint','IDs','four distinct options','single keyed answer','nonempty rationale','source vocabulary match','UTF-16 offsets','editorial word ranges','per-deck duplicate keys','pronunciation and POS coverage','bilingual examples']}


def dump_json(path, payload):
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def make_pack(tier, lessons, decks, placement):
    payload = {'packId': f'gstudy-learning-content-en-vi-{tier}', 'catalogVersion': VERSION, 'schemaVersion': 1,
        'targetLanguage':'en', 'explanationLanguage':'vi', 'tier': tier, 'releaseEligible': False,
        'provenance': provenance(), 'lessons':[x for x in lessons if x['tier']==tier],
        'decks':[x for x in decks if x['tier']==tier], 'placement': placement if tier=='starter' else None}
    raw = json.dumps(payload, ensure_ascii=False, separators=(',',':')).encode('utf-8')
    path = PACKS / f'{tier}-draft.json'
    path.write_bytes(raw)
    info = {'file': path.name, 'installedBytes': len(raw), 'uncompressedSha256': hashlib.sha256(raw).hexdigest(),
            'lessonCount':len(payload['lessons']), 'deckCount':len(payload['decks']), 'releaseEligible': False}
    if tier=='full':
        gz = gzip.compress(raw, compresslevel=9, mtime=0)
        file = PACKS / 'full-draft.json.gz'; file.write_bytes(gz)
        check(gzip.decompress(gz)==raw, 'gzip roundtrip')
        info.update({'downloadFile':file.name,'downloadBytes':len(gz),'sha256':hashlib.sha256(gz).hexdigest(),'url':None})
    return info


def answer(q):
    return next(o['text'] for o in q['options'] if o['optionId']==q['correctOptionId'])


def render_review(lessons, decks, placement):
    lines = ['# GStudy T21 — Bản duyệt học liệu', '', '**Bản đã rà soát bằng AI; chưa có chứng nhận giáo viên hoặc kiểm thử tích hợp.**', '',
             'Đọc bản tiếng Anh, đối chiếu từng câu dịch và đáp án. Level là nhãn biên tập, chưa chuẩn hóa. Các bài và câu hỏi là nội dung gốc, không trích VOA/Cambridge/British Council.', '']
    for l in lessons:
        lines += [f'## {l["lessonId"]} · {l["level"]} · {l["title"]}', '', f'{l["tier"]} · {l["wordCount"]} từ · {l["descriptionVi"]}', '', '### Văn bản và bản dịch']
        for s in l['segments']:
            lines += ['', s['text'], '', '*'+s['translationVi']+'*']
        lines += ['', '### Từ vựng', ''] + [f'- **{w["surfaceForm"]}** {w["phonetic"]} · {w["partOfSpeech"]} — {w["meaning"]}' for w in l['suggestedWords']]
        lines += ['', '### Đọc hiểu', '']
        for q in l['quiz']:
            lines += [f'**{q["itemId"]}: {q["prompt"]}**', ''] + [f'- {chr(65+i)}. {o["text"]}' for i,o in enumerate(q['options'])] + ['', f'Đáp án: **{answer(q)}**. {q["rationaleVi"]}', '']
    lines += ['## Placement test — 25 câu', '']
    for q in placement['items']:
        lines += [f'### {q["itemId"]} · {q["band"]} · {q["kind"]}', '', q['prompt'], ''] + [f'- {chr(65+i)}. {o["text"]}' for i,o in enumerate(q['options'])] + ['', f'Đáp án: **{answer(q)}**. {q["rationaleVi"]}', '']
    lines += ['## 10 bộ từ vựng', '']
    for d in decks:
        lines += [f'### {d["deckId"]} · {d["level"]} · {d["title"]}', ''] + [f'- **{e["surfaceForm"]}** {e["phonetic"]} · {e["partOfSpeech"]} — {e["meaning"]}\n  - {e["example"]}\n  - *{e["exampleTranslation"]}*' for e in d['entries']] + ['']
    (ROOT/'REVIEW_CONTENT.md').write_text('\n'.join(lines)+'\n',encoding='utf-8')
    with (ROOT/'REVIEW_LEDGER.tsv').open('w',encoding='utf-8',newline='') as f:
        w=csv.writer(f,delimiter='\t');w.writerow(['id','version','category','level','english_quality','vietnamese_quality','answer_key','level_fit','rights','reviewer','reviewed_at','status','notes'])
        for l in lessons:
            w.writerow([l['lessonId'],l['version'],'lesson',l['level'],'AI-reviewed','AI-reviewed','AI-reviewed','editorial estimate','owner confirmation pending','AI','2026-12-06','AI_REVIEWED','Includes translation, IPA/POS, words and 3 reading questions'])
        for q in placement['items']:
            w.writerow([q['itemId'],1,'placement',q['band'],'AI-reviewed','AI-reviewed','AI-reviewed','editorial estimate','owner confirmation pending','AI','2026-12-06','AI_REVIEWED','Not a calibrated test'])
        for d in decks:
            w.writerow([d['deckId'],d['version'],'deck',d['level'],'AI-reviewed','AI-reviewed','N/A','editorial estimate','owner confirmation pending','AI','2026-12-06','AI_REVIEWED','Includes all 20 entries, IPA/POS and bilingual examples'])


def main():
    PACKS.mkdir(exist_ok=True)
    lessons,decks,placement=read_lessons(),read_decks(),read_placement()
    report=validate(lessons,decks,placement)
    report['packs']={t:make_pack(t,lessons,decks,placement) for t in ('starter','full')}
    report['editorialReview']='AI-assisted; human review waived by owner for this pack';report['humanReview']='NOT RUN';report['calibration']='NOT RUN';report['appIntegration']='NOT RUN';report['productionPublishing']='NOT RUN'
    dump_json(ROOT/'QA_REPORT.json',report)
    render_review(lessons,decks,placement)
    print(json.dumps({k:v for k,v in report.items() if k!='wordCounts'},ensure_ascii=False,indent=2))

if __name__=='__main__': main()
