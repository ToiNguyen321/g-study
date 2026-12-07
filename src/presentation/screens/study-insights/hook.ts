import { useCallback, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useLocalWorkspace } from '@/app/local-workspace-provider';
import { useAnalytics } from '@/presentation/features/analytics/use-analytics';
import { personalGemini } from '@/di/personal-gemini';
import { buildStudyReportInput } from '@/domain/analytics/study-report';
import type {
  StudyReport,
  StudyReportInput,
} from '@/domain/analytics/study-report';
import type { AiMetadata, AiFailureCode } from '@/domain/entities/ai/ai';
import type { AnalyticsRange } from '@/domain/analytics/analytics';

type Preview = {
  input: StudyReportInput;
  fingerprint: string;
  snapshotAt: number;
};
type Report = {
  report: StudyReport;
  metadata: AiMetadata;
  fingerprint: string;
  snapshotAt: number;
};

/** This screen owns the preview, an ephemeral report, and the only user-triggered request. */
export function useStudyInsights(range: AnalyticsRange) {
  const { languageProfile, settings } = useLocalWorkspace();
  const repository = useAnalytics();
  const reviewGoal = languageProfile.dailyReviewGoal;
  const uiLocale = settings.uiLocale === 'en' ? 'en' : 'vi';
  const [preview, setPreview] = useState<Preview>();
  const [report, setReport] = useState<Report>();
  const [loadedRevision, setLoadedRevision] = useState<number>();
  const [loading, setLoading] = useState(true);
  const [readFailed, setReadFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  const [changed, setChanged] = useState(false);
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<AiFailureCode>();
  const active = useRef<AbortController | null>(null);

  const read = useCallback(async (): Promise<Preview> => {
    const summary = await repository.summary(range);
    const input = buildStudyReportInput(summary, reviewGoal, uiLocale);
    return {
      input,
      fingerprint: JSON.stringify(input),
      snapshotAt: Date.now(),
    };
  }, [repository, range, reviewGoal, uiLocale]);

  useFocusEffect(
    useCallback(() => {
      let focused = true;
      setLoading(true);
      setReadFailed(false);
      read().then(
        next => {
          if (!focused) return;
          setPreview(next);
          setLoadedRevision(revision);
          setLoading(false);
        },
        () => {
          if (!focused) return;
          setReadFailed(true);
          setLoading(false);
        },
      );
      const sub = AppState.addEventListener('change', state => {
        if (state !== 'active') active.current?.abort();
      });
      return () => {
        focused = false;
        active.current?.abort();
        active.current = null;
        sub.remove();
        setSending(false);
      };
    }, [read, revision]),
  );

  function refresh() {
    setRevision(revision + 1);
  }

  async function analyze() {
    if (
      !preview ||
      loading ||
      loadedRevision !== revision ||
      readFailed ||
      active.current
    )
      return;
    const controller = new AbortController();
    active.current = controller;
    setSending(true);
    setFailure(undefined);
    setChanged(false);

    let timeout: ReturnType<typeof setTimeout> | undefined;
    let timedOut = false;
    // Re-read before sending: any change requires a new preview and consent.
    try {
      const checked = await read();
      if (controller.signal.aborted) return;
      if (checked.fingerprint !== preview.fingerprint) {
        setPreview(checked);
        setChanged(true);
        return;
      }
      timeout = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, 20000);
      const reply = await personalGemini.studyReport(
        checked.input,
        controller.signal,
      );
      clearTimeout(timeout);
      if (controller.signal.aborted) return;
      if (reply.kind === 'left') {
        setFailure(reply.error.code);
        return;
      }
      setReport({
        ...reply.value,
        fingerprint: checked.fingerprint,
        snapshotAt: checked.snapshotAt,
      });

      // A local mutation during the request invalidates the report without resending anything.
      const latest = await read();
      if (!controller.signal.aborted) setPreview(latest);
    } catch {
      if (!controller.signal.aborted) setReadFailed(true);
    } finally {
      clearTimeout(timeout);
      if (active.current === controller) {
        if (timedOut) setFailure('timeout');
        active.current = null;
        setSending(false);
      }
    }
  }

  return {
    preview,
    report,
    loading,
    readFailed,
    changed,
    sending,
    failure,
    stale:
      !!report && (readFailed || report.fingerprint !== preview?.fingerprint),
    analyze,
    refresh,
    cancel: () => active.current?.abort(),
  };
}
