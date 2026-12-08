/** One ordered source for copy, illustrations, pagination and gesture bounds. */
export const onboardingSlides = [
  {
    id: 'read',
    title: 'onboarding.slide.read.title',
    body: 'onboarding.slide.read.body',
  },
  {
    id: 'notes',
    title: 'onboarding.slide.notes.title',
    body: 'onboarding.slide.notes.body',
  },
  {
    id: 'practice',
    title: 'onboarding.slide.practice.title',
    body: 'onboarding.slide.practice.body',
  },
  {
    id: 'review',
    title: 'onboarding.slide.review.title',
    body: 'onboarding.slide.review.body',
  },
] as const;

export const slideCount = onboardingSlides.length;
