import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, AppState } from 'react-native';
import type { FlatList, LayoutChangeEvent } from 'react-native';
import { useIsFocused } from '@react-navigation/native';

import type {
  ReaderSegment,
  ReadingFontSize,
  ReadingLineSpacing,
} from '@/domain/entities/reader/reader';

type ScrollRequest = {
  index: number;
  retries: number;
  pending: boolean;
  approximateOffset?: number;
  estimatedAtHeight?: number;
  frame?: number;
  retry?: ReturnType<typeof setTimeout>;
};

/**
 * Aligns the selected sentence after native layout, including audio dock resizing and foreground return.
 * Failed virtualization measurements stay pending until layout advances; newer requests cancel old retries.
 */
export function useSentenceScroll({
  index,
  version,
  fontSize,
  lineSpacing,
  dockOpen,
  followPlayback = false,
}: {
  index: number;
  version?: number;
  fontSize: ReadingFontSize;
  lineSpacing: ReadingLineSpacing;
  dockOpen: boolean;
  followPlayback?: boolean;
}) {
  const list = useRef<FlatList<ReaderSegment>>(null);
  const request = useRef<ScrollRequest | null>(null);
  const contentHeight = useRef(0);
  const rowLayouts = useRef(
    new Map<number, { width: number; height: number }>(),
  );
  const viewport = useRef({ width: 0, height: 0 });
  const focused = useIsFocused();
  const [reduceMotion, setReduceMotion] = useState(true);
  const reduceMotionRef = useRef(true);

  useEffect(() => {
    let active = true;
    let receivedChange = false;
    const update = (reduced: boolean) => {
      if (!active) return;
      reduceMotionRef.current = reduced;
      setReduceMotion(reduced);
    };
    const subscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      reduced => {
        receivedChange = true;
        update(reduced);
      },
    );
    AccessibilityInfo.isReduceMotionEnabled().then(
      reduced => {
        if (!receivedChange) update(reduced);
      },
      () => {},
    );
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  const scroll = useCallback((target: ScrollRequest) => {
    if (request.current !== target || !target.pending || !list.current) return;
    // onScrollToIndexFailed synchronously marks this request pending again when rows are unmeasured.
    target.pending = false;
    const animated = !reduceMotionRef.current;
    if (target.index === 0)
      list.current.scrollToOffset({ offset: 0, animated });
    else
      list.current.scrollToIndex({
        index: target.index,
        animated,
        viewPosition: 0.12,
      });
  }, []);
  const schedule = useCallback(
    (target: ScrollRequest) => {
      if (target.frame !== undefined) cancelAnimationFrame(target.frame);
      if (target.retry !== undefined) clearTimeout(target.retry);
      target.frame = requestAnimationFrame(() => {
        // VirtualizedList records cell sizes after the row's onLayout callback.
        // Wait for that measurement before starting a single native scroll;
        // otherwise old/new control heights restart the animation mid-flight.
        target.frame = requestAnimationFrame(() => {
          target.frame = undefined;
          scroll(target);
        });
      });
    },
    [scroll],
  );

  useEffect(() => {
    if (index < 0 || !focused) return;
    const target: ScrollRequest = { index, retries: 0, pending: true };
    request.current = target;
    schedule(target);
    return () => {
      request.current = null;
      if (target.frame !== undefined) cancelAnimationFrame(target.frame);
      if (target.retry !== undefined) clearTimeout(target.retry);
    };
  }, [index, version, fontSize, lineSpacing, dockOpen, focused, schedule]);

  useEffect(() => {
    if (!focused || !followPlayback) return;
    const subscription = AppState.addEventListener('change', state => {
      const target = request.current;
      if (state === 'active' && target) {
        target.pending = true;
        target.retries = 0;
        schedule(target);
      }
    });
    return () => subscription.remove();
  }, [focused, followPlayback, schedule]);

  const onListLayout = useCallback(
    ({ nativeEvent }: LayoutChangeEvent) => {
      const { width, height } = nativeEvent.layout;
      if (
        width === viewport.current.width &&
        height === viewport.current.height
      )
        return;
      viewport.current = { width, height };
      const target = request.current;
      if (height > 0 && target) {
        target.pending = true;
        target.retries = 0;
        schedule(target);
      }
    },
    [schedule],
  );
  const onContentSizeChange = useCallback(
    (_width: number, height: number) => {
      const changed = contentHeight.current !== height;
      contentHeight.current = height;
      const target = request.current;
      if (height > 0 && target?.pending) {
        if (changed) target.retries = 0;
        schedule(target);
      }
    },
    [schedule],
  );
  const onSentenceLayout = useCallback(
    (sentenceIndex: number, { nativeEvent }: LayoutChangeEvent) => {
      const { width, height } = nativeEvent.layout;
      const previous = rowLayouts.current.get(sentenceIndex);
      if (previous?.width === width && previous.height === height) return;
      rowLayouts.current.set(sentenceIndex, { width, height });
      const target = request.current;
      if (!target || sentenceIndex > target.index) return;
      // A previous row shrinking also shifts the selected row's destination.
      target.pending = true;
      target.retries = 0;
      schedule(target);
    },
    [schedule],
  );

  function onScrollToIndexFailed({
    index: failedIndex,
    averageItemLength,
  }: {
    index: number;
    averageItemLength: number;
  }) {
    const target = request.current;
    if (!target || target.index !== failedIndex) return;
    target.pending = true;
    if (target.retries >= 12) return; // Further content/layout notifications can still recover this request.
    target.retries++;
    const offset = Math.max(0, failedIndex * averageItemLength);
    // Reapply an estimate after content grows: an earlier native offset may have been clamped to the old end.
    if (
      offset !== target.approximateOffset ||
      target.estimatedAtHeight !== contentHeight.current
    ) {
      target.approximateOffset = offset;
      target.estimatedAtHeight = contentHeight.current;
      list.current?.scrollToOffset({ offset, animated: false });
    }
    if (target.retry !== undefined) clearTimeout(target.retry);
    target.retry = setTimeout(() => schedule(target), 80);
  }
  return {
    list,
    onListLayout,
    onContentSizeChange,
    onSentenceLayout,
    onScrollToIndexFailed,
    reduceMotion,
  };
}
