import React, {
  useContext,
  useRef,
  useEffect,
  useCallback,
  useMemo,
  useState,
} from 'react';
import {View, TextInput as RNTextInput} from 'react-native';

import {z} from 'zod';
import {observer} from 'mobx-react-lite';
import {Button, Text, HelperText} from 'react-native-paper';
import {zodResolver} from '@hookform/resolvers/zod';
import {useForm, FormProvider, Controller} from 'react-hook-form';

import {useTheme} from '../../hooks';

import {createStyles} from './styles';
import {FormField} from './FormField';
import type {PalFormData} from './types';
import {TalentSection} from './TalentSection';
import {ModelSelector} from './ModelSelector';
import {GreetingSection} from './GreetingSection';
import {SectionDivider} from './SectionDivider';
import {ThreadSection} from '../ThreadScaffold';
import {
  ThreadAvatar,
  ThreadCustomizationSheet,
  useResolvedThreadAvatarConfig,
  type ThreadAvatarConfig,
} from '../ThreadAvatar';
import {ModelNotAvailable} from './ModelNotAvailable';
import {SystemPromptSection} from './SystemPromptSection';
import {DynamicParameterForm} from '../DynamicParameters';
import {PalGenerationSettingsSheet} from '../PalGenerationSettingsSheet';

import {palStore} from '../../store';

import type {Pal, TalentRef} from '../../types/pal';

import {L10nContext} from '../../utils';

import {Sheet} from '..';

interface PalSheetProps {
  isVisible: boolean;
  onClose: () => void;
  pal: Partial<Pal>; // Single prop for both create and edit scenarios
}

const INITIAL_STATE: PalFormData = {
  name: '',
  description: '',
  defaultModel: undefined,
  useAIPrompt: false,
  systemPrompt: '',
  originalSystemPrompt: '',
  isSystemPromptChanged: false,
  color: undefined,
  promptGenerationModel: undefined,
  generatingPrompt: '',
  completionSettings: undefined,
  talents: [],
  greetingText: '',
  suggestedPrompts: [],
};

export const PalSheet: React.FC<PalSheetProps> = observer(
  ({isVisible, onClose, pal}) => {
    const theme = useTheme();
    const styles = createStyles(theme);
    const [draftAvatarConfig, setDraftAvatarConfig] = useState<
      Partial<ThreadAvatarConfig> | undefined
    >(pal.avatarConfig);
    const [showAvatarStudio, setShowAvatarStudio] = useState(false);
    const {config: resolvedAvatarConfig, hasCustomConfig} =
      useResolvedThreadAvatarConfig(draftAvatarConfig);
    const [saveError, setSaveError] = useState<string | null>(null);
    const l10n = useContext(L10nContext);

    const handleOpenAvatarStudio = useCallback(() => {
      setShowAvatarStudio(true);
    }, []);

    const handleCloseAvatarStudio = useCallback(() => {
      setShowAvatarStudio(false);
    }, []);

    const handleResetAvatarConfig = useCallback(() => {
      setDraftAvatarConfig(undefined);
    }, []);

    // Internal state for generation settings sheet
    const [showGenerationSettings, setShowGenerationSettings] = useState(false);
    const [currentCompletionSettings, setCurrentCompletionSettings] = useState<
      Record<string, any> | undefined
    >(pal.completionSettings);

    // Handlers for generation settings
    const handleOpenGenerationSettings = useCallback(() => {
      setShowGenerationSettings(true);
    }, []);

    const handleCloseGenerationSettings = useCallback(() => {
      setShowGenerationSettings(false);
    }, []);

    // Determine if we're editing an existing pal or creating a new one
    const isEditing = !!pal.id;

    // Use the parameter schema from the pal object
    const activeSchema = useMemo(() => {
      return pal.parameterSchema || [];
    }, [pal.parameterSchema]);

    // Create dynamic validation schema
    const validationSchema = useMemo(() => {
      const baseSchema = z.object({
        name: z
          .string()
          .min(1, l10n.components.palSheet.validation.nameRequired),
        description: z.string().nullable().optional(),
        defaultModel: z.any().optional(),
        useAIPrompt: z.boolean(),
        systemPrompt: z.string(),
        originalSystemPrompt: z.string().nullable().optional(),
        isSystemPromptChanged: z.boolean(),
        color: z.tuple([z.string(), z.string()]).optional(),
        promptGenerationModel: z.any().optional(),
        generatingPrompt: z.string().nullable().optional(),
        completionSettings: z.record(z.string(), z.any()).optional(),
        talents: z.array(z.string()).optional(),
        greetingText: z.string().optional(),
        suggestedPrompts: z.array(z.string()).optional(),
      });

      // Add dynamic parameter validation
      const dynamicFields: Record<string, z.ZodTypeAny> = {};
      activeSchema.forEach(param => {
        if (param.required) {
          dynamicFields[param.key] = z
            .string()
            .min(1, `${param.label} is required`);
        } else {
          dynamicFields[param.key] = z.string().optional();
        }
      });

      return baseSchema.extend(dynamicFields);
    }, [activeSchema, l10n]);

    // This is used for "Enter" on an text field to focus the next one
    const inputRefs = useRef<{[key: string]: RNTextInput | null}>({});
    const [isSaving, setIsSaving] = useState(false);

    // Manages values, errors, touches & makes Zod the source of truth for validation.
    const methods = useForm<PalFormData>({
      resolver: zodResolver(validationSchema) as any,
      defaultValues: INITIAL_STATE,
    });

    // Watch the current defaultModel and name values for live UI updates
    const currentDefaultModel = methods.watch('defaultModel');
    const currentName = methods.watch('name');

    // Handler for updating completion settings
    const handleUpdateCompletionSettings = useCallback(
      (settings: Record<string, any> | undefined) => {
        // Update both the form and our local state
        methods.setValue('completionSettings', settings);
        setCurrentCompletionSettings(settings);
      },
      [methods],
    );

    // Initialize form with pal data
    useEffect(() => {
      const formData: PalFormData = {
        name: pal.name || '',
        description: pal.description || '',
        defaultModel: pal.defaultModel,
        useAIPrompt: pal.useAIPrompt || false,
        systemPrompt: pal.systemPrompt || '',
        originalSystemPrompt: pal.originalSystemPrompt || '',
        isSystemPromptChanged: pal.isSystemPromptChanged || false,
        color: pal.color,
        promptGenerationModel: pal.promptGenerationModel,
        generatingPrompt: pal.generatingPrompt || '',
        completionSettings: pal.completionSettings,
        talents: pal.pact?.talents?.map(t => t.name) ?? [],
        greetingText: pal.greeting?.text ?? '',
        suggestedPrompts: pal.greeting?.suggestedPrompts ?? [],
        ...pal.parameters, // Spread dynamic parameters
      };
      setCurrentCompletionSettings(pal.completionSettings);
      setDraftAvatarConfig(pal.avatarConfig);
      methods.reset(formData);
    }, [pal, methods]);

    const resetForm = useCallback(() => {
      setSaveError(null);
      setDraftAvatarConfig(pal.avatarConfig);
      setShowAvatarStudio(false);
      const formData: PalFormData = {
        name: pal.name || '',
        description: pal.description || '',
        defaultModel: pal.defaultModel,
        useAIPrompt: pal.useAIPrompt || false,
        systemPrompt: pal.systemPrompt || '',
        originalSystemPrompt: pal.originalSystemPrompt || '',
        isSystemPromptChanged: pal.isSystemPromptChanged || false,
        color: pal.color,
        promptGenerationModel: pal.promptGenerationModel,
        generatingPrompt: pal.generatingPrompt || '',
        completionSettings: pal.completionSettings,
        talents: pal.pact?.talents?.map(t => t.name) ?? [],
        greetingText: pal.greeting?.text ?? '',
        suggestedPrompts: pal.greeting?.suggestedPrompts ?? [],
        ...pal.parameters, // Spread dynamic parameters
      };
      methods.reset(formData);
    }, [pal, methods]);

    useEffect(() => {
      resetForm();
    }, [resetForm]);

    useEffect(() => {
      if (isVisible) {
        setSaveError(null);
      }
    }, [isVisible]);

    const handleClose = () => {
      resetForm();
      onClose();
    };

    // Validation for dynamic parameters
    const validateDynamicFields = async () => {
      const parameterKeys = activeSchema.map(param => param.key);
      const result = await methods.trigger(parameterKeys);

      const formState = methods.getValues();
      if (formState.useAIPrompt) {
        if (!formState.generatingPrompt) {
          methods.setError('generatingPrompt', {
            message:
              l10n.components.palSheet.validation.generatingPromptRequired,
          });
        }
        if (!formState.promptGenerationModel) {
          methods.setError('promptGenerationModel', {
            message: l10n.components.palSheet.validation.promptModelRequired,
          });
        }
        return Boolean(
          formState.generatingPrompt &&
          formState.promptGenerationModel &&
          result,
        );
      }
      return result;
    };

    const onSubmit = async (data: PalFormData) => {
      if (isSaving) {
        return; // Prevent double submission
      }

      setIsSaving(true);
      setSaveError(null);
      try {
        // Extract dynamic parameters from form data
        const parameters: Record<string, any> = {};
        activeSchema.forEach(param => {
          parameters[param.key] = data[param.key];
        });

        // For templated pals, systemPrompt should always contain the template (with placeholders)
        // The rendered prompt is generated on-demand, not stored
        const systemPrompt = data.systemPrompt;
        const originalSystemPrompt = data.originalSystemPrompt;

        // Build pact from selected talents
        // Always pass pact explicitly — using `undefined` would skip the
        // update in PalRepository (it checks `if (updates.pact !== undefined)`)
        const selectedTalents = data.talents ?? [];
        const pact =
          selectedTalents.length > 0
            ? {
                talents: selectedTalents.map(name => ({
                  name,
                  necessity: 'required' as const,
                })),
              }
            : {talents: [] as TalentRef[]};

        // Empty-object sentinel clears stale greeting via PalRepository's
        // `!== undefined` update gate. Greeting text is not trimmed (raw
        // length matches the wire-side text predicate); prompts are trimmed
        // + de-empted here as an editor-side UX cleanup.
        const greetingText = data.greetingText ?? '';
        const cleanedPrompts = (data.suggestedPrompts ?? [])
          .map(p => p.trim())
          .filter(p => p.length > 0);
        const hasGreeting =
          greetingText.length > 0 || cleanedPrompts.length > 0;
        const greeting: Pal['greeting'] = hasGreeting
          ? cleanedPrompts.length > 0
            ? {text: greetingText, suggestedPrompts: cleanedPrompts}
            : {text: greetingText}
          : {text: '', suggestedPrompts: []};

        // Create pal data
        // For updates, if we don't set values, it will preserve the original pal's values
        const palData: Partial<Pal> = {
          type: pal.type || 'local',
          name: data.name,
          description: data.description,
          defaultModel: data.defaultModel,
          useAIPrompt: data.useAIPrompt,
          systemPrompt,
          originalSystemPrompt,
          isSystemPromptChanged: data.isSystemPromptChanged,
          color: data.color,
          avatarConfig: draftAvatarConfig,
          promptGenerationModel: data.promptGenerationModel,
          generatingPrompt: data.generatingPrompt,
          parameters,
          parameterSchema: activeSchema,
          source: pal.source || 'local',
          capabilities: pal.capabilities || {},
          // Include (local) completion settings if they exist
          completionSettings: data.completionSettings,
          pact,
          greeting,
        };

        if (isEditing) {
          // Update existing pal
          await palStore.updatePal(pal.id!, palData);
        } else {
          // Create new pal
          await palStore.createPal(palData as Omit<Pal, 'id'>);
        }

        handleClose();
      } catch (error) {
        console.error('Error saving pal:', error);
        setSaveError(
          error instanceof Error
            ? error.message
            : 'Unable to save this mode. Please try again.',
        );
      } finally {
        setIsSaving(false);
      }
    };

    // Determine sheet title - simple and clear
    const getSheetTitle = () => {
      if (isEditing) {
        return l10n.components.palSheet.title.edit;
      }

      // For new pals, check capabilities for specific types
      if (pal.capabilities?.video) {
        return l10n.components.palSheet.title.newVideoPal;
      }

      // Default to "New Pal" for all other types (assistant, roleplay, etc.)
      return l10n.components.palSheet.title.newPal;
    };

    // Determine if we should show parameters section
    const showParametersSection = activeSchema.length > 0;
    const displayName = (currentName || pal.name || '').trim();
    const identityTitle = displayName
      ? `${displayName}'s look`
      : "Thread's look";

    return (
      <>
        <Sheet
          title={getSheetTitle()}
          isVisible={isVisible}
          displayFullHeight
          onClose={handleClose}>
          <FormProvider {...methods}>
            <Sheet.ScrollView
              bottomOffset={16}
              contentContainerStyle={styles.scrollviewContainer}>
              <View style={styles.form}>
                <View style={styles.identityPreview}>
                  <View style={styles.identityAvatarFrame}>
                    <ThreadAvatar
                      size={80}
                      config={resolvedAvatarConfig}
                      paused={!isVisible}
                      testID="pal-sheet-avatar"
                    />
                  </View>
                  <View style={styles.identityCopy}>
                    <Text variant="titleMedium">{identityTitle}</Text>
                    <Text style={styles.sublabel}>
                      {hasCustomConfig
                        ? 'Custom look saved with this Thread.'
                        : 'Using your workspace default look.'}
                    </Text>
                    <View style={styles.identityActions}>
                      <Button
                        mode="outlined"
                        style={styles.customizeLookButton}
                        onPress={handleOpenAvatarStudio}
                        testID="pal-customize-look-button">
                        Customize look
                      </Button>
                      {hasCustomConfig && (
                        <Button
                          mode="text"
                          style={styles.resetLookButton}
                          textColor={theme.colors.onSurfaceVariant}
                          onPress={handleResetAvatarConfig}
                          testID="pal-reset-look-button">
                          Reset to default
                        </Button>
                      )}
                    </View>
                  </View>
                </View>
                <ThreadSection title="Name & purpose">
                  <FormField
                    ref={ref => {
                      inputRefs.current.name = ref;
                    }}
                    name="name"
                    label={
                      l10n.components.assistantPalSheet?.palName ||
                      'Thread Name'
                    }
                    placeholder={
                      l10n.components.assistantPalSheet?.palNamePlaceholder ||
                      'Enter thread name'
                    }
                    required
                    onSubmitEditing={() =>
                      inputRefs.current.description?.focus()
                    }
                  />

                  <FormField
                    ref={ref => {
                      inputRefs.current.description = ref;
                    }}
                    name="description"
                    label={l10n.components.palSheet.description}
                    placeholder={
                      l10n.components.palSheet.descriptionPlaceholder
                    }
                    multiline
                    onSubmitEditing={() =>
                      inputRefs.current.defaultModel?.focus()
                    }
                  />
                </ThreadSection>
                <ThreadSection title="Model & context">
                  <Controller
                    name="defaultModel"
                    control={methods.control}
                    render={({
                      field: {onChange, value},
                      fieldState: {error},
                    }) => (
                      <ModelSelector
                        value={value}
                        onChange={onChange}
                        label={
                          l10n.components.assistantPalSheet?.defaultModel ||
                          'Default Model'
                        }
                        placeholder={
                          l10n.components.assistantPalSheet
                            ?.defaultModelPlaceholder || 'Select model'
                        }
                        error={!!error}
                        helperText={error?.message}
                        testID="pal-default-model-selector"
                      />
                    )}
                  />

                  <ModelNotAvailable
                    model={pal.defaultModel}
                    currentlySelectedModel={currentDefaultModel}
                    closeSheet={handleClose}
                  />

                  {showParametersSection && (
                    <>
                      <SectionDivider
                        label={l10n.components.palSheet.parameters}
                      />
                      <DynamicParameterForm schema={activeSchema} />
                    </>
                  )}
                </ThreadSection>
                <ThreadSection title="How this mode works">
                  <SystemPromptSection
                    validateFields={validateDynamicFields}
                    closeSheet={handleClose}
                    parameterSchema={activeSchema}
                  />

                  <GreetingSection />
                </ThreadSection>
                <ThreadSection title="Tools & capabilities">
                  <TalentSection />
                </ThreadSection>

                {/* Generation Settings Section - only for existing local pals */}
                {pal.id && (
                  <>
                    <SectionDivider
                      label={l10n.components.palSheet.generationSettings}
                    />
                    <View style={styles.generationSettingsSection}>
                      <Button
                        mode="outlined"
                        onPress={handleOpenGenerationSettings}
                        style={styles.generationSettingsButton}>
                        {l10n.components.palSheet.configureGenerationSettings}
                      </Button>
                    </View>
                  </>
                )}
                {saveError && (
                  <HelperText type="error" visible>
                    {saveError}
                  </HelperText>
                )}
              </View>
            </Sheet.ScrollView>

            <Sheet.Actions>
              <View style={styles.actions}>
                <Button
                  style={styles.actionBtn}
                  mode="text"
                  onPress={handleClose}>
                  {l10n.common?.cancel || 'Cancel'}
                </Button>
                <Button
                  style={styles.actionBtn}
                  mode="contained"
                  loading={isSaving}
                  disabled={isSaving}
                  onPress={methods.handleSubmit(onSubmit)}
                  testID="submit-button">
                  {isEditing
                    ? l10n.common.save
                    : l10n.components.assistantPalSheet.create}
                </Button>
              </View>
            </Sheet.Actions>
          </FormProvider>
        </Sheet>

        {/* Generation Settings Sheet */}
        <PalGenerationSettingsSheet
          isVisible={showGenerationSettings}
          onClose={handleCloseGenerationSettings}
          palName={pal.name || 'Thread'}
          completionSettings={currentCompletionSettings}
          onUpdateSettings={handleUpdateCompletionSettings}
        />

        {/* Per-Thread Avatar Customization Studio */}
        <ThreadCustomizationSheet
          visible={showAvatarStudio}
          config={resolvedAvatarConfig}
          onChange={setDraftAvatarConfig}
          onReset={handleResetAvatarConfig}
          onClose={handleCloseAvatarStudio}
          title={identityTitle}
          statusText={
            hasCustomConfig
              ? 'Custom look saved with this Thread.'
              : 'Using your workspace default look.'
          }
          resetLabel="Reset to default"
          persistGlobal={false}
        />
      </>
    );
  },
);
