import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

/** Optional on older installed binaries until the app is rebuilt with the native module.
 * status returns { supported, ready, model }; model includes SDK version and unknown revision.
 * The bridge must check readiness again in translate, and never call download there.
 */
export interface Spec extends TurboModule {
  status(): Promise<string>;
  download(allowCellular: boolean): Promise<void>;
  /** Explicit repair of a stalled Android SDK request; never remove a ready model. */
  restartDownload(allowCellular: boolean): Promise<void>;
  remove(): Promise<void>;
  translate(
    text: string,
    sourceLanguage: string,
    targetLanguage: string,
  ): Promise<string>;
  close(): Promise<void>;
}

export default TurboModuleRegistry.get<Spec>('GStudyTranslation');
