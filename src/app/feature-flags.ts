/** Build-time switches. Keep Gemini disabled for the general-audience release. */
export const hideGemini = true;

export function isGeminiAvailable(): boolean {
  return !hideGemini;
}
