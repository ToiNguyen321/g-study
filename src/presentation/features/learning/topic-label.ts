import { translate } from '@/locales/i18n';
import type { TranslationKey } from '@/locales/i18n';
const topicKeys: Record<string, TranslationKey> = {
  'daily-life': 'learning.topics.daily-life',
  shopping: 'learning.topics.shopping',
  people: 'learning.topics.people',
  food: 'learning.topics.food',
  travel: 'learning.topics.travel',
  hobbies: 'learning.topics.hobbies',
  study: 'learning.topics.study',
  work: 'learning.topics.work',
  community: 'learning.topics.community',
  environment: 'learning.topics.environment',
  family: 'learning.topics.family',
  sports: 'learning.topics.sports',
  technology: 'learning.topics.technology',
  culture: 'learning.topics.culture',
  communication: 'learning.topics.communication',
  education: 'learning.topics.education',
  relationships: 'learning.topics.relationships',
  collaboration: 'learning.topics.collaboration',
  literature: 'learning.topics.literature',
  'arts-and-experience': 'learning.topics.arts-and-experience',
  'architecture-and-design': 'learning.topics.architecture-and-design',
  'culture-and-media': 'learning.topics.culture-and-media',
  'design-and-reasoning': 'learning.topics.design-and-reasoning',
  'fairness-and-cooperation': 'learning.topics.fairness-and-cooperation',
  'journalism-and-language': 'learning.topics.journalism-and-language',
  'language-and-experience': 'learning.topics.language-and-experience',
  'language-and-society': 'learning.topics.language-and-society',
  'literary-criticism': 'learning.topics.literary-criticism',
  'literary-interpretation': 'learning.topics.literary-interpretation',
  'literary-translation': 'learning.topics.literary-translation',
  'literature-and-perspective': 'learning.topics.literature-and-perspective',
  'organizational-language': 'learning.topics.organizational-language',
  'personal-reflection': 'learning.topics.personal-reflection',
  pragmatics: 'learning.topics.pragmatics',
  'urban-experience': 'learning.topics.urban-experience',
  'workplace-language': 'learning.topics.workplace-language',
};
/** Display copy for known official topics; IDs remain unchanged in filters and downloads. Unknown topics keep a readable fallback. */
export function learningTopicLabel(id: string): string {
  return Object.prototype.hasOwnProperty.call(topicKeys, id)
    ? translate(topicKeys[id])
    : id.replace(/-/g, ' ');
}
