/** Build-time switches. Keep Gemini disabled for the general-audience release. */
export const hideGemini = true;

/** Gemini can be enabled only in development builds that include native transport. */
export function isGeminiAvailable(): boolean {
  return __DEV__ && !hideGemini;
}
