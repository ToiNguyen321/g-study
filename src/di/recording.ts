import type { MaterialScope } from '@/domain/entities/material/material';
import {
  nativeRecording,
  openMicrophoneSettings,
} from '@/infrastructure/media/native-recording';
import { createNativeAudioPlayer } from '@/infrastructure/media/native-sample-audio';
import nativeMedia from '@/specs/NativeGStudyMedia';

import { localApp } from './local-app';

const player = createNativeAudioPlayer(nativeMedia, true);

export function composeRecording(scope: MaterialScope) {
  return {
    recording: localApp.recording(scope, nativeRecording),
    player,
    openSettings: openMicrophoneSettings,
  };
}
