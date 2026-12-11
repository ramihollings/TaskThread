import React, {useContext, useMemo} from 'react';
import {View} from 'react-native';
import {LabeledSwitchRow} from '../ui';
import {observer} from 'mobx-react-lite';
import {useFormContext, Controller} from 'react-hook-form';

import {useTheme} from '../../hooks';
import {L10nContext} from '../../utils';
import {createStyles} from './styles';
import {SectionDivider} from './SectionDivider';
import type {PalFormData} from './types';
import {talentRegistry} from '../../services/talents';

export const TalentSection = observer(() => {
  const {control} = useFormContext<PalFormData>();
  const theme = useTheme();
  const styles = createStyles(theme);
  const l10n = useContext(L10nContext);

  const availableTalents = useMemo(() => {
    return talentRegistry.getAll().filter(t => !t.hiddenFromEditor);
  }, []);

  return (
    <View testID="talent-section">
      <SectionDivider label={l10n.components.palSheet.talents} />
      <Controller
        control={control}
        name="talents"
        render={({field: {onChange, value}}) => (
          <View>
            {availableTalents.map(engine => {
              const isEnabled = (value ?? []).includes(engine.name);
              const names = l10n.components.palSheet.talentNames;
              const descriptions = l10n.components.palSheet.talentDescriptions;
              const title =
                names[engine.name as keyof typeof names] ?? engine.name;
              const description =
                descriptions[engine.name as keyof typeof descriptions] ??
                engine.toToolDefinition().function.description;
              return (
                <LabeledSwitchRow
                  key={engine.name}
                  rowTestID={`talent-item-${engine.name}`}
                  testID={`talent-switch-${engine.name}`}
                  label={title}
                  description={description}
                  value={isEnabled}
                  onValueChange={checked => {
                    const current = value ?? [];
                    onChange(
                      checked
                        ? [...current, engine.name]
                        : current.filter((n: string) => n !== engine.name),
                    );
                  }}
                  style={styles.talentItem}
                  labelVariant="bodyMedium"
                  descriptionVariant="bodySmall"
                  descriptionStyle={styles.talentDescription}
                />
              );
            })}
          </View>
        )}
      />
    </View>
  );
});
