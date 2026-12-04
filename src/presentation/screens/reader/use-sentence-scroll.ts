import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import type { FlatList } from 'react-native';

import type {
  ReaderSegment,
  ReadingFontSize,
  ReadingLineSpacing,
} from '@/domain/entities/reader/reader';

type ScrollRequest = {
  index: number;
  retries: number;
  approximateOffset?: number;
  frame?: number;
  retry?: ReturnType<typeof setTimeout>;
};

/** Schedule a single scroll after the selected sentence and its layout have committed. */
export function useSentenceScroll({
  index,
  version,
  fontSize,
  lineSpacing,
  dockOpen,
}: {
  index: number;
  version?: number;
  fontSize: ReadingFontSize;
  lineSpacing: ReadingLineSpacing;
  dockOpen: boolean;
}) {
  const list = useRef<FlatList<ReaderSegment>>(null);
  const request = useRef<ScrollRequest | null>(null);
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
    if (request.current !== target) return;
    const animated = !reduceMotionRef.current;
    if (target.index === 0) {
      list.current?.scrollToOffset({ offset: 0, animated });
    } else {
      list.current?.scrollToIndex({
        index: target.index,
        animated,
        viewPosition: 0.12,
      });
    }
  }, []);

  useEffect(() => {
    if (index < 0) return;
    const target: ScrollRequest = { index, retries: 0 };
    request.current = target;
    target.frame = requestAnimationFrame(() => scroll(target));
    return () => {
      request.current = null;
      if (target.frame !== undefined) cancelAnimationFrame(target.frame);
      if (target.retry !== undefined) clearTimeout(target.retry);
    };
  }, [index, version, fontSize, lineSpacing, dockOpen, scroll]);

  function onScrollToIndexFailed({
    index: failedIndex,
    averageItemLength,
  }: {
    index: number;
    averageItemLength: number;
  }) {
    const target = request.current;
    if (!target || target.index !== failedIndex || target.retries >= 8) return;
    target.retries += 1;
    const offset = Math.max(0, failedIndex * averageItemLength);
    // Give unmeasured rows a chance to mount without repeatedly jumping to the same estimate.
    if (offset !== target.approximateOffset) {
      target.approximateOffset = offset;
      list.current?.scrollToOffset({ offset, animated: false });
    }
    if (target.retry !== undefined) clearTimeout(target.retry);
    target.retry = setTimeout(() => scroll(target), 80);
  }

  return { list, onScrollToIndexFailed, reduceMotion };
}
