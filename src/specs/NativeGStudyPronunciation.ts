import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

/** Optional on older binaries. The native worker receives verified-generation
 * and recording IDs plus bounded target JSON; never PCM/base64 or caller paths.
 */
export interface Spec extends TurboModule {
  status(): Promise<string>;
  readFrontend(generation: string): Promise<string>;
  createJobId(): Promise<string>;
  validatePack(directory: string): Promise<void>;
  score(requestJson: string): Promise<string>;
  close(): Promise<void>;
}

export default TurboModuleRegistry.get<Spec>('GStudyPronunciation');
