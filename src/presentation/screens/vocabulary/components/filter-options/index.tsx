import { useState } from 'react';
import { vocabularyStatuses } from '@/domain/entities/vocabulary/vocabulary';
import type { VocabularyStatus } from '@/domain/entities/vocabulary/vocabulary';
import { translate } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { SegmentedControl } from '@/presentation/components/segmented-control';
import { vocabularyStatusLabels } from '@/presentation/components/vocabulary-editor/labels';

type Filter = {
  archived: boolean;
  status?: VocabularyStatus;
  materialId?: string;
};

/** Filter edits are local until Apply; closing the popup preserves the current list scope. */
export function VocabularyFilterOptions({
  initial,
  materials,
  onApply,
  onClear,
}: {
  initial: Filter;
  materials: readonly { id: string; title: string; totalCount: number }[];
  onApply: (value: Filter) => void;
  onClear: () => void;
}) {
  const [value, setValue] = useState(initial);
  const [section, setSection] = useState<'status' | 'material' | null>(null);
  if (section === 'status')
    return (
      <Block gap="sm">
        <Button
          t18n="common.back"
          variant="outline"
          onPress={() => setSection(null)}
        />
        <Button
          t18n="vocabulary.allStatuses"
          variant="outline"
          selected={!value.status}
          onPress={() => {
            setValue(current => ({ ...current, status: undefined }));
            setSection(null);
          }}
        />
        {vocabularyStatuses.map(status => (
          <Button
            key={status}
            t18n={vocabularyStatusLabels[status]}
            selected={value.status === status}
            variant="outline"
            testID={`vocabulary.filter.${status}`}
            onPress={() => {
              setValue(current => ({ ...current, status }));
              setSection(null);
            }}
          />
        ))}
      </Block>
    );
  if (section === 'material')
    return (
      <Block gap="sm">
        <Button
          t18n="common.back"
          variant="outline"
          onPress={() => setSection(null)}
        />
        <Button
          t18n="vocabulary.allMaterials"
          variant="outline"
          selected={!value.materialId}
          onPress={() => {
            setValue(current => ({ ...current, materialId: undefined }));
            setSection(null);
          }}
        />
        {materials.map(material => (
          <Button
            key={material.id}
            text={`${material.title} (${material.totalCount})`}
            variant="outline"
            selected={value.materialId === material.id}
            onPress={() => {
              setValue(current => ({ ...current, materialId: material.id }));
              setSection(null);
            }}
          />
        ))}
      </Block>
    );
  return (
    <Block gap="md">
      <SegmentedControl
        options={[
          {
            value: false,
            labelKey: 'vocabulary.active',
            testID: 'vocabulary.activeFilter',
          },
          {
            value: true,
            labelKey: 'vocabulary.archived',
            testID: 'vocabulary.archiveFilter',
          },
        ]}
        value={value.archived}
        onChange={archived => setValue(current => ({ ...current, archived }))}
      />
      <Button
        text={
          materials.find(material => material.id === value.materialId)?.title ??
          translate('vocabulary.allMaterials')
        }
        variant="outline"
        onPress={() => setSection('material')}
        testID="vocabulary.materialFilter"
      />
      <Button
        t18n={
          value.status
            ? vocabularyStatusLabels[value.status]
            : 'vocabulary.allStatuses'
        }
        variant="outline"
        onPress={() => setSection('status')}
        testID="vocabulary.statusFilter"
      />
      <Button
        t18n="vocabulary.applyFilters"
        onPress={() => onApply(value)}
        testID="vocabulary.filters.apply"
      />
      <Button
        t18n="vocabulary.clearFilters"
        variant="outline"
        onPress={onClear}
        testID="vocabulary.filters.clear"
      />
    </Block>
  );
}
