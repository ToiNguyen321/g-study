import { useRef, useState } from 'react';

import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Input } from '@/presentation/components/input';
import { Text } from '@/presentation/components/text';

/** Keeps the name draft and save response in the dialog that owns the form. */
export function RenameDeck({
  name,
  onSave,
}: {
  name: string;
  onSave: (name: string) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState(name);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const pending = useRef(false);

  async function save() {
    if (pending.current) return;
    pending.current = true;
    setSaving(true);
    const success = await onSave(draft.trim());
    if (!success) {
      pending.current = false;
      setSaving(false);
      setError(true);
    }
  }

  return (
    <Block gap="sm">
      <Input
        labelKey="import.deckName"
        value={draft}
        onChangeText={setDraft}
        maxLength={120}
      />
      {error && (
        <Text t18n="deck.error" tone="error" accessibilityRole="alert" />
      )}
      <Button
        t18n="deck.saveName"
        disabled={!draft.trim() || draft.trim() === name}
        loading={saving}
        onPress={() => {
          save();
        }}
      />
    </Block>
  );
}
