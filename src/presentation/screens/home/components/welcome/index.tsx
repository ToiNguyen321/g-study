import { translate } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Text } from '@/presentation/components/text';
import { useWelcome } from './hook';

/** Date and greeting stay visible independently of dashboard/network and the optional daily sentence. */
export function HomeWelcome() {
  const { greeting, date } = useWelcome();
  return (
    <Block gap="sm" testID="home.welcome">
      <Text variant="bodySmall" tone="secondary" testID="home.date">
        {date}
      </Text>
      <Text
        variant="sectionTitle"
        accessibilityRole="header"
        testID="home.greeting"
      >{`${translate(greeting)} 👋`}</Text>
    </Block>
  );
}
