import React, {useContext} from 'react';
import {View, TouchableOpacity, Alert} from 'react-native';

import {observer} from 'mobx-react-lite';
import {useNavigation} from '@react-navigation/native';
import {Text, Card, Chip, Icon, IconButton, Button} from 'react-native-paper';

import {
  StarIcon,
  ChatIcon,
  CameraIcon,
  TrashIcon,
  ShareIcon,
} from '../../../../assets/icons';

import {useTheme} from '../../../../hooks';
import {
  ThreadAvatar,
  useThreadAvatarConfig,
} from '../../../../components/ThreadAvatar';

import {createStyles} from './styles';

import type {Pal} from '../../../../store/PalStore';
import {palStore} from '../../../../store/PalStore';
import {chatSessionStore, modelStore} from '../../../../store';

import {L10nContext} from '../../../../utils';
import {t} from '../../../../locales';
import {exportPal} from '../../../../utils/exportUtils';
import {ROUTES} from '../../../../utils/navigationConstants';
import {hasVideoCapability} from '../../../../utils/pal-capabilities';

interface SquarePalCardProps {
  pal: Pal;
  onPress: () => void;
  isLocal?: boolean;
}

const generateParameterSummary = (pal: Pal): string => {
  // Safety check for parameters
  if (!pal.parameters || typeof pal.parameters !== 'object') {
    return '';
  }

  // Generate a generic summary from any parameters
  const paramEntries = Object.entries(pal.parameters).filter(
    ([_, value]) => value && typeof value === 'string' && value.trim() !== '',
  );

  if (paramEntries.length === 0) {
    return '';
  }

  // Take the first few meaningful parameters and create a summary
  const meaningfulParams = paramEntries.slice(0, 3);
  return meaningfulParams.map(([_, value]) => value).join(' • ');
};

const cleanSystemPrompt = (systemPrompt: string): string => {
  // Safety check for undefined or null values
  if (!systemPrompt || typeof systemPrompt !== 'string') {
    return '';
  }

  // Remove common prefixes and clean up the prompt for display
  let cleaned = systemPrompt
    .replace(/^You are\s+/i, '')
    .replace(/^You're\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Remove technical instructions at the end
  cleaned = cleaned.replace(
    /\.\s*(Use few words|Be concise|If unsure, say so clearly).*$/i,
    '',
  );

  return cleaned;
};

const getDisplayContent = (pal: Pal): string => {
  // Priority 1: description
  if (pal.description) {
    return pal.description;
  }

  // Priority 2: Parameter-based summary (for pals with meaningful parameters)
  const summary = generateParameterSummary(pal);
  if (summary) {
    return summary;
  }

  // Priority 3: Cleaned system prompt
  if (pal.systemPrompt) {
    return cleanSystemPrompt(pal.systemPrompt);
  }

  // Priority 4: Fallback based on capabilities
  if (hasVideoCapability(pal)) {
    return 'Video AI Assistant';
  }

  if (pal.capabilities && Object.keys(pal.capabilities).length > 0) {
    return 'Advanced AI Assistant';
  }

  return 'AI Assistant';
};

const ModeIdentity: React.FC<{
  pal: Pal;
  onChatPress: () => void;
}> = ({pal, onChatPress}) => {
  const theme = useTheme();
  const styles = createStyles(theme);

  // Stored thumbnails remain compatible with imports/exports; workspace identity is shared.
  const {config} = useThreadAvatarConfig();

  // Get chat navigation icon (combines type + chat functionality)
  const getChatNavigationIcon = () => {
    // Use capability-based detection for video pals
    if (hasVideoCapability(pal)) {
      return (
        <CameraIcon stroke={theme.colors.primary} width={18} height={18} />
      );
    }

    // Default to chat icon for all other pals
    return <ChatIcon stroke={theme.colors.primary} width={18} height={18} />;
  };

  return (
    <View style={styles.thumbnail}>
      <ThreadAvatar
        size={64}
        aiState="IDLE"
        config={config}
        paused
        testID={`thread-avatar-${pal.id}`}
      />

      {/* Chat Navigation Button */}
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={`Start chat with ${pal.name}`}
        style={styles.chatButton}
        onPress={onChatPress}>
        {getChatNavigationIcon()}
      </TouchableOpacity>
    </View>
  );
};

export const SquarePalCard: React.FC<SquarePalCardProps> = observer(
  ({pal, onPress, isLocal = true}) => {
    const theme = useTheme();
    const styles = createStyles(theme);
    const l10n = useContext(L10nContext);
    const navigation = useNavigation();

    // Check if pal needs a model warning
    // Only for local pals that have a default model
    const shouldShowModelWarning =
      isLocal &&
      pal.defaultModel &&
      !modelStore.isModelAvailable(pal.defaultModel.id);

    // Chat handler with 3-step pal activation logic
    const handleStartChat = async () => {
      try {
        await activatePalAndNavigate(pal);
      } catch (error) {
        console.error('Error starting chat:', error);
        Alert.alert('Error', 'Failed to start chat. Please try again.');
      }
    };

    // 3-step pal activation logic from ChatPalModelPickerSheet
    const activatePalAndNavigate = async (localPal: Pal) => {
      // Step 1: Set the pal as active
      await chatSessionStore.setActivePal(localPal.id);

      // Step 2 & 3: Handle model loading logic
      if (localPal.defaultModel) {
        if (!modelStore.activeModel) {
          // Step 2: No model loaded, load the pal's default model
          const palDefaultModel = modelStore.availableModels.find(
            m => m.id === localPal.defaultModel?.id,
          );
          if (palDefaultModel) {
            await modelStore.selectModel(palDefaultModel);
          }
        } else if (localPal.defaultModel.id !== modelStore.activeModelId) {
          // Step 3: Different model loaded, ask user
          const palDefaultModel = modelStore.availableModels.find(
            m => m.id === localPal.defaultModel?.id,
          );
          if (palDefaultModel) {
            Alert.alert(
              'Switch Model?',
              `Switch to "${palDefaultModel.name}" for this thread?`,
              [
                {text: 'Keep Current', style: 'cancel'},
                {
                  text: 'Switch',
                  onPress: () => {
                    modelStore.selectModel(palDefaultModel);
                  },
                },
              ],
            );
          }
        }
      }

      // Navigate to chat
      (navigation as any).navigate(ROUTES.CHAT);
    };

    // Action handlers for local pals only
    const handleDelete = () => {
      Alert.alert(
        l10n.palsScreen.deletePal,
        t(l10n.palsScreen.deletePalConfirmation, {palName: pal.name}),
        [
          {text: l10n.common.cancel, style: 'cancel'},
          {
            text: l10n.common.delete,
            style: 'destructive',
            onPress: () => palStore.deletePal(pal.id),
          },
        ],
      );
    };

    const handleShare = async () => {
      try {
        await exportPal(pal.id);
      } catch (error) {
        console.error('Error sharing pal:', error);
        Alert.alert(
          'Share Error',
          'Failed to share thread. Please try again.',
          [{text: 'OK'}],
        );
      }
    };

    return (
      <View style={styles.cardOuter}>
        <TouchableOpacity
          testID={`local-pal-card-${pal.id}`}
          accessibilityRole="button"
          style={styles.container}
          onPress={onPress}
          activeOpacity={0.7}>
          <Card
            elevation={0}
            style={styles.card}
            contentStyle={styles.cardInner}>
            <View style={styles.cardContent}>
              {/* Thumbnail */}
              <ModeIdentity pal={pal} onChatPress={handleStartChat} />

              {/* Content */}
              <View style={styles.content}>
                {/* Header with name and actions */}
                <View style={styles.header}>
                  <View style={styles.nameSection}>
                    <Text style={styles.palName}>{pal.name}</Text>
                  </View>

                  {/* Action buttons */}
                  <View style={styles.headerActions}>
                    {/* Share button for local pals only */}
                    {isLocal && (
                      <IconButton
                        icon={() => (
                          <ShareIcon
                            stroke={theme.colors.onSurface}
                            width={16}
                            height={16}
                          />
                        )}
                        size={20}
                        accessibilityLabel={`Share ${pal.name}`}
                        style={styles.actionButton}
                        onPress={handleShare}
                      />
                    )}

                    {/* Delete button for local pals only */}
                    {isLocal && (
                      <IconButton
                        icon={() => (
                          <TrashIcon
                            stroke={theme.colors.error}
                            width={16}
                            height={16}
                          />
                        )}
                        size={20}
                        accessibilityLabel={`Delete ${pal.name}`}
                        style={styles.actionButton}
                        onPress={handleDelete}
                      />
                    )}
                  </View>
                </View>

                {/* Middle content */}
                <View style={styles.middleContent}>
                  {/* Description */}
                  {(() => {
                    const displayContent = getDisplayContent(pal);
                    return displayContent ? (
                      <Text style={styles.description} numberOfLines={3}>
                        {displayContent}
                      </Text>
                    ) : null;
                  })()}

                  {/* Model Warning */}
                  {shouldShowModelWarning && (
                    <View style={styles.warningContainer}>
                      <View
                        style={styles.warningIcon}
                        importantForAccessibility="no-hide-descendants"
                        accessibilityElementsHidden={true}>
                        <Icon
                          source="alert-circle-outline"
                          color={theme.colors.error}
                          size={14}
                        />
                      </View>
                      <Text style={styles.warningText}>
                        {
                          l10n.components.modelNotAvailable
                            .modelNotDownloadedShort
                        }
                      </Text>
                    </View>
                  )}
                </View>

                <Text style={styles.modelLabel}>
                  {pal.defaultModel?.name
                    ? `Preferred model · ${pal.defaultModel.name}`
                    : 'Uses your selected model'}
                </Text>
                {/* Footer with rating and tags */}
                <View style={styles.footer}>
                  <View style={styles.leftFooter}>
                    {pal.rating && (
                      <View style={styles.ratingContainer}>
                        <StarIcon
                          stroke={theme.colors.tertiary}
                          fill={theme.colors.tertiary}
                          width={12}
                          height={12}
                        />
                        <Text style={styles.rating}>
                          {pal.rating.toFixed(1)}
                        </Text>
                        {pal.review_count && pal.review_count > 0 && (
                          <Text style={styles.reviewCount}>
                            ({pal.review_count})
                          </Text>
                        )}
                      </View>
                    )}

                    {pal.tags && pal.tags.length > 0 && (
                      <View style={styles.tagsContainer}>
                        <Chip
                          mode="outlined"
                          compact
                          style={styles.tag}
                          textStyle={styles.tagText}>
                          {pal.tags[0]}
                        </Chip>
                        {pal.tags.length > 1 && (
                          <Text style={styles.moreTagsText}>
                            +{pal.tags.length - 1}
                          </Text>
                        )}
                      </View>
                    )}
                  </View>
                </View>
              </View>
            </View>
          </Card>
        </TouchableOpacity>
        <View style={styles.modeActions}>
          <Button mode="text" onPress={onPress}>
            Edit mode
          </Button>
          <Button
            mode="contained-tonal"
            onPress={handleStartChat}
            accessibilityLabel={`Open ${pal.name}`}>
            {hasVideoCapability(pal) ? 'Open video' : 'Start conversation'}
          </Button>
        </View>
      </View>
    );
  },
);
