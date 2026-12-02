import { englishLanguageProcessor } from '@/domain/services/english-language-processor';

test('giữ đúng khoảng UTF-16 cho câu lặp, emoji và dấu kết hợp', () => {
  const source = '  Go.  Go.\r\n “🙂 Cafe\u0301!”  \n Stop';
  const segments = englishLanguageProcessor.splitSentences(source);
  expect(segments.map(segment => segment.text)).toEqual([
    'Go.',
    'Go.',
    '“🙂 Cafe\u0301!”',
    'Stop',
  ]);
  expect(segments[1].start).toBe(source.lastIndexOf('Go.'));
  for (const [index, { start, end, text }] of segments.entries()) {
    expect(source.slice(start, end)).toBe(text);
    expect(start).toBeGreaterThanOrEqual(segments[index - 1]?.end ?? 0);
  }
});

test('giữ số thập phân, từ viết tắt và tách theo dấu câu hoặc dòng', () => {
  const source =
    'Dr. Smith paid 3.14. E.g. Apples are cheap. Wait?!\nNext line';
  expect(
    englishLanguageProcessor.splitSentences(source).map(({ text }) => text),
  ).toEqual([
    'Dr. Smith paid 3.14.',
    'E.g. Apples are cheap.',
    'Wait?!',
    'Next line',
  ]);
  expect(englishLanguageProcessor.splitSentences(' \r\n\t ')).toEqual([]);
});

test('chuẩn hóa dạng so sánh mà vẫn giữ dấu nháy trong từ', () => {
  expect(englishLanguageProcessor.normalize("  CAFE\u0301\tDON'T\n")).toBe(
    "café don't",
  );
});
