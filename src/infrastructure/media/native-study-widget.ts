import { defaultWidgetPrivacyState } from '@/domain/entities/widget/study-widget';
import type {
  QueueLiveActivityMetadata,
  StudyWidgetPrivacyState,
  StudyWidgetSnapshot,
} from '@/domain/entities/widget/study-widget';
import nativeMedia from '@/specs/NativeGStudyMedia';
import type { Spec } from '@/specs/NativeGStudyMedia';

function parsePrivacyState(raw: string): StudyWidgetPrivacyState | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const item = parsed as Partial<StudyWidgetPrivacyState>;
    if (
      typeof item.supported !== 'boolean' ||
      typeof item.liveActivityEnabled !== 'boolean' ||
      typeof item.lockContentPersisted !== 'boolean' ||
      typeof item.runtimeGrantActive !== 'boolean' ||
      typeof item.lockContentAllowed !== 'boolean' ||
      typeof item.privacyEpoch !== 'number'
    ) {
      return null;
    }
    return {
      supported: item.supported,
      liveActivityEnabled: item.liveActivityEnabled,
      liveActivitySupported: item.liveActivitySupported === true,
      liveActivityAuthorized: item.liveActivityAuthorized === true,
      lockContentPersisted: item.lockContentPersisted,
      runtimeGrantActive: item.runtimeGrantActive,
      lockContentAllowed: item.lockContentAllowed,
      needsReconfirm: item.needsReconfirm === true,
      privacyEpoch: item.privacyEpoch,
      accessoryLeaseExpiresAtMs:
        typeof item.accessoryLeaseExpiresAtMs === 'number'
          ? item.accessoryLeaseExpiresAtMs
          : undefined,
      appGroupAvailable: item.appGroupAvailable === true,
      pendingError: item.pendingError === true,
    };
  } catch {
    return null;
  }
}

export function createNativeStudyWidgetBridge(
  native: Spec | null | undefined = nativeMedia,
) {
  return {
    async readPrivacy(): Promise<StudyWidgetPrivacyState> {
      if (typeof native?.widgetReadPrivacy !== 'function') {
        return defaultWidgetPrivacyState;
      }
      try {
        return (
          parsePrivacyState(await native.widgetReadPrivacy()) ??
          defaultWidgetPrivacyState
        );
      } catch {
        return defaultWidgetPrivacyState;
      }
    },
    async setLiveActivity(
      enabled: boolean,
    ): Promise<StudyWidgetPrivacyState | null> {
      if (typeof native?.widgetSetLiveActivity !== 'function') {
        return defaultWidgetPrivacyState;
      }
      try {
        return parsePrivacyState(
          await native.widgetSetLiveActivity(enabled ? 1 : 0),
        );
      } catch {
        return null;
      }
    },
    async setLockContent(
      enabled: boolean,
      reconfirmOnly = false,
    ): Promise<StudyWidgetPrivacyState | null> {
      if (typeof native?.widgetSetLockContent !== 'function') {
        return defaultWidgetPrivacyState;
      }
      try {
        return parsePrivacyState(
          await native.widgetSetLockContent(
            enabled ? 1 : 0,
            reconfirmOnly ? 1 : 0,
          ),
        );
      } catch {
        return null;
      }
    },
    async handleRestore(
      outcome: 'success' | 'failure',
    ): Promise<StudyWidgetPrivacyState | null> {
      if (typeof native?.widgetHandleRestore !== 'function') {
        return defaultWidgetPrivacyState;
      }
      try {
        return parsePrivacyState(await native.widgetHandleRestore(outcome));
      } catch {
        return null;
      }
    },
    async publishSnapshot(
      snapshot: StudyWidgetSnapshot,
    ): Promise<{ published: boolean; appGroupAvailable: boolean }> {
      if (typeof native?.widgetPublishSnapshot !== 'function') {
        return { published: false, appGroupAvailable: false };
      }
      try {
        const parsed: unknown = JSON.parse(
          await native.widgetPublishSnapshot(JSON.stringify(snapshot)),
        );
        if (parsed && typeof parsed === 'object') {
          const item = parsed as {
            published?: boolean;
            appGroupAvailable?: boolean;
          };
          return {
            published: item.published === true,
            appGroupAvailable: item.appGroupAvailable === true,
          };
        }
      } catch {
        // Ignore bridge failure; snapshot projection never interrupts core flows.
      }
      return { published: false, appGroupAvailable: false };
    },
    async updateQueueMetadata(metadata: QueueLiveActivityMetadata) {
      if (typeof native?.widgetUpdateQueueMetadata !== 'function') return;
      try {
        await native.widgetUpdateQueueMetadata(JSON.stringify(metadata));
      } catch {
        // Live Activity metadata failures never stop playback.
      }
    },
  };
}
