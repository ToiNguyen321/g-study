import { useState } from 'react';
import { Input } from '@/presentation/components/input';
import { Button } from '@/presentation/components/button';
import { Block } from '@/presentation/components/block';
/** Direct page navigation for large catalogs. Reject out-of-range input before calling the owner. */
export function CatalogPagePicker({
  page,
  pages,
  onSelect,
}: {
  page: number;
  pages: number;
  onSelect: (page: number) => void;
}) {
  const [value, setValue] = useState(String(page)),
    number = Number(value);
  const valid =
    /^[0-9]+$/.test(value) &&
    Number.isSafeInteger(number) &&
    number >= 1 &&
    number <= pages;
  return (
    <Block gap="md">
      <Input
        labelKey="catalog.pageNumber"
        value={value}
        onChangeText={setValue}
        keyboardType="number-pad"
        maxLength={5}
        errorKey={value && !valid ? 'catalog.invalidPage' : undefined}
        testID="catalog.page.input"
      />
      <Button
        t18n="catalog.goToPage"
        disabled={!valid}
        onPress={() => onSelect(number)}
        testID="catalog.page.go"
      />
    </Block>
  );
}
