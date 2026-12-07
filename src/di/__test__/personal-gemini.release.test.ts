import { personalGemini } from '../personal-gemini.release';

const mockDigest = jest.fn<Promise<string>, [string]>(async () => 'local-hash');
const mockRequest = jest.fn();
const mockRemoveKey = jest.fn();

jest.mock('@/specs/NativeGStudyGemini', () => ({
  digest: (input: string) => mockDigest(input),
  request: () => mockRequest(),
  removeKey: () => mockRemoveKey(),
}));

test('production composition uses the local audio hash without using Gemini transport or credentials', async () => {
  const signal = new AbortController().signal;
  await expect(
    personalGemini.service('local-owner', 'speech'),
  ).resolves.toBeNull();
  await expect(personalGemini.save('old-key', signal)).resolves.toMatchObject({
    kind: 'left',
    error: { code: 'unavailable' },
  });
  await expect(personalGemini.remove()).resolves.toMatchObject({
    kind: 'left',
  });
  await expect(personalGemini.digest('fixture')).resolves.toBe('local-hash');
  expect(mockDigest).toHaveBeenCalledWith('fixture');
  expect(mockRequest).not.toHaveBeenCalled();
  expect(mockRemoveKey).not.toHaveBeenCalled();
});
