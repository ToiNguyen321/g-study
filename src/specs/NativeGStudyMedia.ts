import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

export interface Spec extends TurboModule {
  put(base64: string): Promise<string>;
  matches(fileId: string, length: number, checksum: string): Promise<boolean>;
  remove(fileId: string): Promise<void>;
  load(session: string, fileId: string): Promise<string>;
  control(session: string, action: string, value: number): Promise<string>;
  stop(session: string): Promise<void>;
  requestMicrophone(): Promise<string>;
  recordStart(session: string): Promise<void>;
  recordState(session: string): Promise<string>;
  recordFinish(session: string): Promise<string>;
  recordCancel(session: string): Promise<void>;
  recordingMatches(
    fileId: string,
    length: number,
    checksum: string,
  ): Promise<boolean>;
  removeRecording(fileId: string): Promise<void>;
  loadRecording(session: string, fileId: string): Promise<string>;
}

export default TurboModuleRegistry.get<Spec>('GStudyMedia');
