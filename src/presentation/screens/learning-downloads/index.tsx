import { DownloadFooter } from './components/footer';
import type { StaticScreenProps } from '@react-navigation/native';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Header } from '@/presentation/components/header';
import { Block } from '@/presentation/components/block';
import { Text } from '@/presentation/components/text';
import { Button } from '@/presentation/components/button';
import { DownloadJobStrip } from '@/presentation/features/learning/download-job-strip';
import { DownloadSelection } from './components/selection';
import { useLearningDownloads } from './hook';
import type { DownloadEntry } from './types';
import { useOverlays } from '@/presentation/components/overlay-host/hook';
import { DownloadConfirmation } from './components/confirmation';

export function LearningDownloadsScreen({
  route,
}: StaticScreenProps<DownloadEntry>) {
  const m = useLearningDownloads(route.params);
  const overlays = useOverlays();
  function confirm() {
    const plan = m.plan,
      manifest = m.manifest;
    if (!plan?.items.length || !manifest) return;
    overlays.showPopup(
      ({ dismiss }) => (
        <DownloadConfirmation
          plan={plan}
          onCancel={dismiss}
          onConfirm={() => {
            dismiss();
            m.start(plan, manifest);
          }}
        />
      ),
      { titleKey: 'updates.confirmDownload' },
    );
  }
  async function confirmRemoval() {
    const preview = await m.removalPreview();
    if (!preview?.items.length) return;
    overlays.showPopup(
      ({ dismiss }) => (
        <Block gap="md">
          <Text>{`${
            preview.items.length
          } · ${preview.bytes.toLocaleString()} B`}</Text>
          <Text t18n="downloads.removeDescription" />
          <Button t18n="common.cancel" variant="outline" onPress={dismiss} />
          <Button
            t18n="downloads.remove"
            variant="destructive"
            onPress={() => {
              dismiss();
              m.remove(preview.items);
            }}
            testID="downloads.remove.confirm"
          />
        </Block>
      ),
      { titleKey: 'downloads.remove' },
    );
  }
  const active =
    m.job?.state === 'running' ||
    m.job?.state === 'paused' ||
    m.job?.state === 'partial';
  return (
    <>
      <Header
        titleKey="downloads.title"
        onBack={m.back}
        testID="downloads.header"
      />
      <ScreenWrapper
        scroll
        safeAreaEdges={['left', 'right', 'bottom']}
        footer={
          <DownloadFooter
            job={m.job}
            plan={m.plan}
            hasManifest={!!m.manifest}
            hasSelection={
              !!m.selection.levels.length && !!m.selection.kinds.length
            }
            busy={m.busy}
            online={m.online}
            onStart={confirm}
            onPause={m.pause}
            onResume={m.resume}
            onCancel={m.cancel}
          />
        }
        testID="downloads.screen"
      >
        <Block gap="lg">
          <Text t18n="downloads.intro" tone="secondary" variant="bodySmall" />
          <DownloadJobStrip job={m.job} mode="manager" />
          <DownloadSelection
            selection={m.selection}
            entries={m.entries}
            onChange={m.setSelection}
          />
          <Text
            t18n="downloads.cacheOnly"
            tone="secondary"
            variant="bodySmall"
          />
          {m.online === false && (
            <Text t18n="downloads.offline" tone="secondary" />
          )}
          <Button
            t18n="downloads.remove"
            variant="ghost"
            disabled={active || m.busy}
            onPress={confirmRemoval}
            testID="downloads.remove"
          />
          {(m.failed || m.error) && (
            <Text
              t18n="updates.cachedError"
              tone="error"
              testID="downloads.error"
            />
          )}
          {!m.manifest && (
            <Button
              t18n="updates.checkNow"
              onPress={() => m.checker.refresh(true)}
              loading={m.refreshing}
            />
          )}
        </Block>
      </ScreenWrapper>
    </>
  );
}
