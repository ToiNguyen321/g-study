import { useState } from 'react';
import type { ImportDelimiter } from '@/domain/use-cases/vocabulary/import-parser';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Input } from '@/presentation/components/input';
import { SegmentedControl } from '@/presentation/components/segmented-control';

export type SourceOptions = {
  delimiter: ImportDelimiter;
  showMapping: boolean;
  termColumn: string;
  meaningColumn: string;
};
/** Temporary format choices stay in the popup until explicitly applied. */
export function ImportSourceOptions({
  initial,
  onApply,
}: {
  initial: SourceOptions;
  onApply: (value: SourceOptions) => void;
}) {
  const [value, setValue] = useState(initial);
  return (
    <Block gap="md">
      <SegmentedControl
        options={
          [
            { value: 'line', labelKey: 'import.lines' },
            { value: 'pipe', labelKey: 'import.pipe' },
            { value: 'tab', labelKey: 'import.tsv' },
            { value: 'comma', labelKey: 'import.csv' },
          ] as const
        }
        value={value.delimiter}
        onChange={delimiter => setValue(current => ({ ...current, delimiter }))}
      />
      {value.delimiter !== 'line' && (
        <Button
          t18n="import.columns"
          variant="outline"
          selected={value.showMapping}
          onPress={() =>
            setValue(current => ({
              ...current,
              showMapping: !current.showMapping,
            }))
          }
        />
      )}
      {value.showMapping && value.delimiter !== 'line' && (
        <>
          <Input
            labelKey="import.termColumn"
            value={value.termColumn}
            onChangeText={termColumn =>
              setValue(current => ({ ...current, termColumn }))
            }
            keyboardType="number-pad"
          />
          <Input
            labelKey="import.meaningColumn"
            value={value.meaningColumn}
            onChangeText={meaningColumn =>
              setValue(current => ({ ...current, meaningColumn }))
            }
            keyboardType="number-pad"
          />
        </>
      )}
      <Button t18n="import.applyOptions" onPress={() => onApply(value)} />
    </Block>
  );
}
