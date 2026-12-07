import { StyleSheet } from 'react-native';
import { act } from 'react-test-renderer';

import { SentenceText } from '../components/sentence-text';
import { findNative, render } from '../../../../../test-utils/render';

test('long glosses sit over the words and stop at the next gloss on the same row', async () => {
  const root = await render(
    <SentenceText
      text="a glass of water"
      annotations={[]}
      marks={[
        {
          start: 0,
          end: 7,
          text: 'a glass',
          status: 'new',
          meaning: 'Một chiếc ly đựng nước',
        },
        {
          start: 11,
          end: 16,
          text: 'water',
          status: 'new',
          meaning: 'Nước',
        },
      ]}
      fontSize={18}
      lineSpacing="standard"
    />,
  );

  function layOut(id: string, x: number, y: number, width: number) {
    const [node] = findNative(root, id);
    node.props.onLayout({
      nativeEvent: { layout: { x, y, width, height: 40 } },
    });
  }
  function noteStyle(start: number) {
    return StyleSheet.flatten(
      findNative(root, `reader.annotation.inline.${start}`)[0].props.style,
    );
  }

  const [firstWord] = findNative(root, 'reader.annotation.anchor.0');
  expect(findNative(firstWord, 'reader.annotation.inline.0')).toHaveLength(0);
  expect(findNative(root, 'reader.annotation.inline.0')[0].props.children).toBe(
    'Một chiếc ly đựng nước',
  );

  await act(async () => {
    layOut('reader.annotation.line.0', 0, 0, 140);
    layOut('reader.annotation.anchor.0', 0, 0, 16);
    layOut('reader.annotation.anchor.11', 80, 0, 45);
  });
  expect(noteStyle(0)).toMatchObject({
    position: 'absolute',
    left: 0,
    top: 0,
    width: 80,
  });
  expect(noteStyle(11)).toMatchObject({
    position: 'absolute',
    left: 80,
    top: 0,
    width: 60,
  });

  await act(async () => {
    layOut('reader.annotation.line.0', 0, 0, 100);
    layOut('reader.annotation.anchor.11', 0, 40, 45);
  });
  expect(noteStyle(0)).toMatchObject({ width: 100 });
  expect(noteStyle(11)).toMatchObject({ left: 0, top: 40, width: 100 });
});
