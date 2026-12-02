import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

export interface Spec extends TurboModule {
  configurationId(): Promise<string | null>;
  saveKey(key: string): Promise<string>;
  removeKey(): Promise<void>;
  digest(input: string): Promise<string>;
  request(
    requestId: string,
    model: string,
    body: string,
    configurationId: string,
    candidateKey: string,
  ): Promise<string>;
  cancel(requestId: string): void;
}

export default TurboModuleRegistry.get<Spec>('GStudyGemini');
