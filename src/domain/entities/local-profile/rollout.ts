/** Debug builds can exercise setup; release activation awaits the T19 Foundation gate. */
export const firstRunSetupEnabled = __DEV__ && process.env.NODE_ENV !== 'test';
