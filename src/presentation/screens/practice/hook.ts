import { useIsFocused, useNavigation } from '@react-navigation/native';
import { useEffect, useRef, useState } from 'react';

import type { MaterialSummary } from '@/domain/entities/material/material';
import type { ReaderDocument } from '@/domain/entities/reader/reader';
import { useLibrary } from '@/presentation/hooks/use-library';
import { useReader } from '@/presentation/hooks/use-reader';

/** Revalidates on focus while retaining the current workspace's visible selection. */
export function usePracticeViewModel() {
  const library = useLibrary();
  const reader = useReader();
  const focused = useIsFocused();
  const navigation = useNavigation();
  const [materialState, setMaterials] = useState<{
    source: typeof library;
    value: MaterialSummary[];
  } | null>(null);
  const materials =
    materialState?.source === library ? materialState.value : null;
  const [selectedMaterialId, setSelectedMaterialId] = useState<string | null>(
    null,
  );
  const [documentState, setDocument] = useState<{
    source: typeof reader;
    value: ReaderDocument;
  } | null>(null);
  const document =
    documentState?.source === reader ? documentState.value : null;
  const [selectedSegmentId, setSelectedSegmentId] = useState<string | null>(
    null,
  );
  const [loadError, setLoadError] = useState(false);
  const [segmentError, setSegmentError] = useState(false);
  const [segmentRequest, setSegmentRequest] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const overlayRef = useRef<{ dismiss(): void } | null>(null);
  const documentSource = useRef<{ source: typeof reader; id: string } | null>(
    null,
  );
  const selectedMaterial =
    materials?.find(item => item.id === selectedMaterialId) ?? null;
  const materialId = selectedMaterial?.id;

  useEffect(() => {
    if (!focused) return;
    let active = true;
    setLoadError(false);
    library.list({ query: '', archived: false }).then(result => {
      if (!active) return;
      if (result.kind === 'left') {
        setLoadError(true);
        return;
      }
      setMaterials({ source: library, value: result.value });
      setSelectedMaterialId(current => {
        if (current && result.value.some(item => item.id === current)) {
          return current;
        }
        return result.value[0]?.id ?? null;
      });
    });
    return () => {
      active = false;
      overlayRef.current?.dismiss();
    };
  }, [focused, library, attempt]);

  useEffect(() => {
    // Blur invalidates in-flight reads through cleanup, but must not collapse the
    // sentence picker. Cached values are fenced by repository and material so a
    // different workspace/reading can never display or launch the old sentence.
    if (!focused) return;
    if (!materialId) {
      documentSource.current = null;
      setDocument(null);
      setSelectedSegmentId(null);
      return;
    }
    let active = true;
    setSegmentError(false);
    reader.read(materialId).then(result => {
      if (!active) return;
      if (result.kind === 'left') {
        documentSource.current = null;
        setSegmentError(true);
        setDocument(null);
        setSelectedSegmentId(null);
        return;
      }
      const sameDocument =
        documentSource.current?.source === reader &&
        documentSource.current.id === result.value.id;
      documentSource.current = { source: reader, id: result.value.id };
      setDocument({ source: reader, value: result.value });
      setSelectedSegmentId(current => {
        if (
          current &&
          sameDocument &&
          result.value.segments.some(segment => segment.id === current)
        ) {
          return current;
        }
        return (
          result.value.currentSegmentId ?? result.value.segments[0]?.id ?? null
        );
      });
    });
    return () => {
      active = false;
    };
  }, [focused, reader, materialId, segmentRequest]);

  const activeDocument = document?.id === selectedMaterialId ? document : null;
  const selectedSegment =
    activeDocument?.segments.find(item => item.id === selectedSegmentId) ??
    null;

  return {
    materials,
    selectedMaterial,
    segments: activeDocument?.segments ?? [],
    segmentError,
    loadingSegments: !!selectedMaterial && !activeDocument && !segmentError,
    retrySegments: () => setSegmentRequest(value => value + 1),
    selectedSegment,
    loadError,
    refresh: () => setAttempt(value => value + 1),
    selectMaterial: (id: string) => {
      if (id === selectedMaterialId) return;
      setSegmentError(false);
      setSelectedMaterialId(id);
      setSelectedSegmentId(null);
    },
    selectSegment: setSelectedSegmentId,
    trackOverlay: (overlay: { dismiss(): void }) => {
      overlayRef.current = overlay;
    },
    openTranslation: () => {
      if (selectedMaterial && selectedSegment) {
        navigation.navigate('Translation', {
          materialId: selectedMaterial.id,
          segmentId: selectedSegment.id,
          direction: 'forward',
        });
      }
    },
    openListening: () => {
      if (selectedMaterial && selectedSegment) {
        navigation.navigate('Listening', {
          materialId: selectedMaterial.id,
          segmentId: selectedSegment.id,
          mode: 'listen',
        });
      }
    },
    openSpeaking: () => {
      if (selectedMaterial && selectedSegment) {
        navigation.navigate('Recording', {
          materialId: selectedMaterial.id,
          segmentId: selectedSegment.id,
        });
      }
    },
    openReview: () => navigation.navigate('Review'),
    openMistakes: () => navigation.navigate('Mistakes'),
    openLibrary: () => navigation.navigate('Tabs', { screen: 'Library' }),
  };
}
