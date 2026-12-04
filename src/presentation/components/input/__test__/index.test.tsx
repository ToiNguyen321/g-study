import { StyleSheet, TextInput } from 'react-native';

import { Input } from '@/presentation/components/input';
import { SearchBar } from '@/presentation/components/search-bar';

import { render } from '../../../../../test-utils/render';

describe('[Shared] Single-line text input vertical alignment', () => {
  it('keeps single-line Input and SearchBar free of body lineHeight so iOS centers text vertically', async () => {
    const inputRoot = await render(
      <Input
        labelKey="vocabulary.term"
        value="character"
        onChangeText={() => {}}
      />,
    );
    const singleStyle = StyleSheet.flatten(
      inputRoot.findByType(TextInput).props.style,
    );
    expect(singleStyle.lineHeight).toBeUndefined();
    expect(singleStyle.textAlignVertical).toBe('center');

    const multilineRoot = await render(
      <Input
        labelKey="vocabulary.term"
        value="line 1\nline 2"
        multiline
        onChangeText={() => {}}
      />,
    );
    const multiStyle = StyleSheet.flatten(
      multilineRoot.findByType(TextInput).props.style,
    );
    expect(multiStyle.lineHeight).toBeGreaterThan(0);
    expect(multiStyle.textAlignVertical).toBe('top');

    const searchRoot = await render(
      <SearchBar
        labelKey="library.search"
        value="test"
        onChangeText={() => {}}
      />,
    );
    const searchStyle = StyleSheet.flatten(
      searchRoot.findByType(TextInput).props.style,
    );
    expect(searchStyle.lineHeight).toBeUndefined();
    expect(searchStyle.textAlignVertical).toBe('center');
  });
});
