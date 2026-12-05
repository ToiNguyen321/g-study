import { resolveLearningLanguage } from '@/domain/services/language-capabilities';

test('English region variants use the existing English processor', () => {
  expect(resolveLearningLanguage('en-US')).toEqual({
    language: 'en',
    processor: 'english',
  });
  expect(resolveLearningLanguage('EN-gb')?.language).toBe('en');
});

test('unknown and invalid languages are unavailable instead of falling back', () => {
  expect(resolveLearningLanguage('zh-Hans')).toBeNull();
  expect(resolveLearningLanguage('vi')).toBeNull();
  expect(resolveLearningLanguage('not_a_locale')).toBeNull();
});
