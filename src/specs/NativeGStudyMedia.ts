import type { CodegenTypes, TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

export interface Spec extends TurboModule {
  readonly onLearningConnectivity: CodegenTypes.EventEmitter<{
    online: boolean;
  }>;
  observeLearningConnectivity(enabled: boolean): Promise<void>;
  getLearningConnectivity(): Promise<boolean>;
  downloadVoiceModelFile(
    url: string,
    destination: string,
    maxBytes: number,
  ): Promise<void>;
  downloadLearningText(
    requestId: string,
    url: string,
    maxBytes: number,
  ): Promise<string>;
  downloadLearningPack(
    requestId: string,
    url: string,
    byteLength: number,
    sha256: string,
    uncompressedByteLength: number,
  ): Promise<string>;
  learningTransferBytes(requestId: string): Promise<number>;
  cancelLearningTransfer(requestId: string): Promise<void>;
  clearUserMedia(): Promise<void>;
  put(base64: string): Promise<string>;
  matches(fileId: string, length: number, checksum: string): Promise<boolean>;
  remove(fileId: string): Promise<void>;
  load(session: string, fileId: string): Promise<string>;
  control(session: string, action: string, value: number): Promise<string>;
  stop(session: string): Promise<void>;
  queueCapabilities(): Promise<string>;
  queueStart(session: string, payloadJson: string): Promise<string>;
  queueControl(session: string, action: string, value: number): Promise<string>;
  queueAppend(session: string, itemsJson: string): Promise<string>;
  queueStop(session: string): Promise<void>;
  widgetReadPrivacy(): Promise<string>;
  reviewActivitySync(payloadJson: string): Promise<string>;
  widgetSetLiveActivity(enabled: number): Promise<string>;
  widgetSetLockContent(enabled: number, reconfirmOnly: number): Promise<string>;
  widgetHandleRestore(outcome: string): Promise<string>;
  widgetPublishSnapshot(snapshotJson: string): Promise<string>;
  widgetUpdateQueueMetadata(metadataJson: string): Promise<void>;
  /** Read-only capability check for suggestions; never presents a permission dialog. */
  microphonePermission(): Promise<string>;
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
  readRecording(
    fileId: string,
    length: number,
    checksum: string,
  ): Promise<string>;
  loadRecording(session: string, fileId: string): Promise<string>;
  readAudio(
    kind: string,
    fileId: string,
    length: number,
    checksum: string,
  ): Promise<string>;
  writeAudio(kind: string, fileId: string, base64: string): Promise<void>;
  exportBackupFile(filename: string, base64: string): Promise<boolean>;
  pickBackupFile(): Promise<string | null>;
  pickVocabularyFile(): Promise<string | null>;
  downloadDictionary(
    url: string,
    destination: string,
    maxBytes: number,
  ): Promise<void>;
  extractDictionaryGzip(
    source: string,
    destination: string,
    maxBytes: number,
  ): Promise<void>;
  cancelDictionaryDownload(): Promise<void>;
  isManagedDictionaryPath(path: string): Promise<boolean>;
  offlineModelRoot(): Promise<string>;
  createOfflineModelStage(id: string): Promise<string>;
  removeOfflineModelDirectory(name: string): Promise<void>;
  downloadOfflineModelFile(
    url: string,
    stage: string,
    file: string,
    hosts: ReadonlyArray<string>,
    maxBytes: number,
    wifiOnly: boolean,
  ): Promise<void>;
  cancelOfflineModelDownload(): Promise<void>;
  promoteOfflineModelDirectory(
    stage: string,
    generation: string,
  ): Promise<void>;
  readOfflineModelGeneration(id: string): Promise<string | null>;
  commitOfflineModelGeneration(id: string, generation: string): Promise<void>;
  clearOfflineModelGeneration(id: string, generation: string): Promise<void>;
}

export default TurboModuleRegistry.get<Spec>('GStudyMedia');
