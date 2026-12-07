import { useState } from 'react';
import type { ImportDelimiter } from '@/domain/use-cases/vocabulary/import-parser';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Input } from '@/presentation/components/input';
import { SegmentedControl } from '@/presentation/components/segmented-control';
import { Text } from '@/presentation/components/text';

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
  const formatHelp = {
    line: 'import.help.lines',
    pipe: 'import.help.pipe',
    tab: 'import.help.tsv',
    comma: 'import.help.csv',
  } as const;
  return (
    <Block gap="md">
      <SegmentedControl
        options={
          [
            {
              value: 'line',
              labelKey: 'import.lines',
              testID: 'import.format.line',
            },
            {
              value: 'pipe',
              labelKey: 'import.pipe',
              testID: 'import.format.pipe',
            },
            {
              value: 'tab',
              labelKey: 'import.tsv',
              testID: 'import.format.tsv',
            },
            {
              value: 'comma',
              labelKey: 'import.csv',
              testID: 'import.format.csv',
            },
          ] as const
        }
        value={value.delimiter}
        onChange={delimiter => setValue(current => ({ ...current, delimiter }))}
      />
      <Text
        t18n={formatHelp[value.delimiter]}
        variant="bodySmall"
        tone="secondary"
        testID="import.format.help"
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
          <Text
            t18n="import.mappingHelp"
            variant="bodySmall"
            tone="secondary"
            testID="import.mapping.help"
          />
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
