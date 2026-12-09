import { View } from 'react-native';
import { Button } from '@/presentation/components/button';
import { useOverlays } from '@/presentation/components/overlay-host/hook';
import { translate } from '@/locales/i18n';
import { styles as screenStyles } from '@/presentation/components/screen-wrapper/styles';
import { CatalogPagePicker } from '../page-picker';
import { styles } from './styles';
/** Fixed footer offers previous/next and direct jump; it never fetches full content or owns the page state. */
export function CatalogPagination({
  page,
  pages,
  onChange,
}: {
  page: number;
  pages: number;
  onChange: (page: number) => void;
}) {
  const overlays = useOverlays();
  if (pages <= 1) return null;
  function choose() {
    overlays.showPopup(
      ({ dismiss }) => (
        <CatalogPagePicker
          page={page}
          pages={pages}
          onSelect={value => {
            onChange(value);
            dismiss();
          }}
        />
      ),
      { titleKey: 'catalog.goToPage' },
    );
  }
  return (
    <View style={[screenStyles.column, styles.bar]} testID="catalog.pagination">
      <Button
        t18n="catalog.previous"
        variant="ghost"
        disabled={page <= 1}
        onPress={() => onChange(page - 1)}
        testID="catalog.page.previous"
      />
      <Button
        text={`${translate('catalog.page')} ${page}/${pages}`}
        variant="ghost"
        onPress={choose}
        testID="catalog.page.choose"
      />
      <Button
        t18n="catalog.next"
        variant="ghost"
        disabled={page >= pages}
        onPress={() => onChange(page + 1)}
        testID="catalog.page.next"
      />
    </View>
  );
}
