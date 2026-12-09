import type { PronunciationGuidance } from '@/domain/entities/pronunciation/guidance';

// Original project draft, 2026-12-07. No commercial illustrations or recordings.
// These entries MUST remain draft until a qualified reviewer and the owner approve
// the wording, IPA coverage and examples. UI falls back to guidanceUnavailable.
const drafts: { ipa: string; steps: string[]; examples: string[] }[] = [
  {
    ipa: 'θ',
    steps: [
      'Đặt đầu lưỡi nhẹ giữa hai hàm răng, thổi luồng hơi liên tục.',
      'Giữ cổ họng không rung; tránh bật thành âm t.',
    ],
    examples: ['think', 'thin / tin'],
  },
  {
    ipa: 'ð',
    steps: [
      'Đặt đầu lưỡi nhẹ giữa hai hàm răng.',
      'Đẩy hơi đều và để cổ họng rung nhẹ; tránh bật thành âm d.',
    ],
    examples: ['this', 'then / den'],
  },
  {
    ipa: 'ɪ',
    steps: [
      'Mở miệng nhẹ, thả lỏng môi và lưỡi.',
      'Giữ âm ngắn; so sánh với âm i trong từ seat.',
    ],
    examples: ['sit / seat', 'ship / sheep'],
  },
  {
    ipa: 'i',
    steps: [
      'Đưa lưỡi lên cao về phía trước, môi thả lỏng hơi mở sang hai bên.',
      'Nghe và so sánh với âm trong sit; không chỉ dựa vào độ dài.',
    ],
    examples: ['seat / sit', 'sheep / ship'],
  },
  {
    ipa: 'æ',
    steps: [
      'Hạ hàm, đưa phần trước lưỡi xuống thấp.',
      'Giữ môi tự nhiên, tránh chuyển thành âm e.',
    ],
    examples: ['cat / cut', 'bad / bed'],
  },
  {
    ipa: 'ə',
    steps: [
      'Thả lỏng miệng và lưỡi ở vị trí giữa.',
      'Phát âm nhẹ trong âm tiết không nhấn; không cố giữ một nguyên âm đầy đủ.',
    ],
    examples: ['about', 'sofa'],
  },
  {
    ipa: 'ŋ',
    steps: [
      'Nâng phần sau lưỡi chạm vùng ngạc mềm để hơi thoát qua mũi.',
      'Giữ rung nhẹ ở cổ họng; trong từ sing không tự thêm âm g ở cuối.',
    ],
    examples: ['sing / sin', 'wing / win'],
  },
  {
    ipa: 'ɹ',
    steps: [
      'Giữ đầu lưỡi không chạm vòm miệng; có thể hơi cuộn hoặc nâng thân lưỡi.',
      'Để cổ họng rung, tránh bật đầu lưỡi như âm r rung.',
    ],
    examples: ['right / light', 'read / lead'],
  },
  {
    ipa: 'v',
    steps: [
      'Đặt răng trên chạm nhẹ môi dưới.',
      'Đẩy hơi liên tục và giữ rung ở cổ họng; so sánh với âm f.',
    ],
    examples: ['van / fan', 'vine / fine'],
  },
  {
    ipa: 'w',
    steps: [
      'Tròn môi nhẹ rồi chuyển nhanh sang nguyên âm tiếp theo.',
      'Không để răng trên chạm môi dưới như khi phát âm v.',
    ],
    examples: ['west / vest', 'wine / vine'],
  },
];
export const pronunciationGuidance: readonly PronunciationGuidance[] =
  drafts.map(entry => ({
    ...entry,
    locale: 'en-US',
    version: 'en-us-guidance-draft-1',
    source: 'GStudy English original project draft',
    license: 'Project-owned original text',
    review: 'draft',
  }));
