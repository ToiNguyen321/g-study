import { useIsFocused, useNavigation } from '@react-navigation/native';
import { useEffect, useRef, useState } from 'react';

import type { MaterialSummary } from '@/domain/entities/material/material';
import type { ReaderDocument } from '@/domain/entities/reader/reader';
import { useLibrary } from '@/presentation/hooks/use-library';
import { useReader } from '@/presentation/hooks/use-reader';

export function usePracticeViewModel() {
  const library = useLibrary();
  const reader = useReader();
  const focused = useIsFocused();
  const navigation = useNavigation();
  const [materials, setMaterials] = useState<MaterialSummary[] | null>(null);
  const [selectedMaterialId, setSelectedMaterialId] = useState<string | null>(
    null,
  );
  const [document, setDocument] = useState<ReaderDocument | null>(null);
  const [selectedSegmentId, setSelectedSegmentId] = useState<string | null>(
    null,
  );
  const [loadError, setLoadError] = useState(false);
  const [segmentError, setSegmentError] = useState(false);
  const [segmentRequest, setSegmentRequest] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const overlayRef = useRef<{ dismiss(): void } | null>(null);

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
      setMaterials(result.value);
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
    if (!focused || !selectedMaterialId) {
      setDocument(null);
      setSelectedSegmentId(null);
      return;
    }
    let active = true;
    setSegmentError(false);
    setDocument(null);
    reader.read(selectedMaterialId).then(result => {
      if (!active) return;
      if (result.kind === 'left') {
        setSegmentError(true);
        setDocument(null);
        setSelectedSegmentId(null);
        return;
      }
      setDocument(result.value);
      setSelectedSegmentId(current => {
        if (
          current &&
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
  }, [focused, reader, selectedMaterialId, segmentRequest]);

  const selectedMaterial =
    materials?.find(item => item.id === selectedMaterialId) ?? null;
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
