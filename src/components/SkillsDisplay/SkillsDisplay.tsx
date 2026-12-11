import React from 'react';
import {View, TouchableOpacity} from 'react-native';
import {Icon, Text} from 'react-native-paper';

import {useTheme} from '../../hooks';
import {getModelSkills, SkillItem} from '../../utils';
import {L10nContext} from '../../utils';

import {createStyles} from './styles';

interface SkillsDisplayProps {
  model: {
    capabilities?: string[];
    supportsMultimodal?: boolean;
  };
  onVisionPress?: () => void;
  showLabel?: boolean;
  compact?: boolean;
  hasProjectionModelWarning?: boolean;
  onProjectionWarningPress?: () => void;
  visionEnabled?: boolean; // Whether vision is enabled for this model
  visionAvailable?: boolean; // Whether vision is available (projection model downloaded)
}

export const SkillsDisplay: React.FC<SkillsDisplayProps> = ({
  model,
  onVisionPress,
  showLabel = true,
  compact = false,
  hasProjectionModelWarning = false,
  onProjectionWarningPress,
  visionEnabled = true,
  // TODO: we need to find out if we need this?
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  visionAvailable = true,
}) => {
  const l10n = React.useContext(L10nContext);
  const theme = useTheme();
  const styles = createStyles(theme, compact);

  const skills = getModelSkills(model);

  if (!skills.length) {
    return null;
  }

  const renderSkillItem = (skill: SkillItem) => {
    const isVision = skill.key === 'vision';
    const isClickable = isVision && onVisionPress;

    // Determine vision badge state and color
    let color = theme.colors[skill.color || 'primary'];
    let iconName = skill.icon;

    if (isVision) {
      if (!visionEnabled) {
        // Vision disabled - use muted color and different icon
        color = theme.colors.textSecondary;
        iconName = 'eye-off';
        /* } else if (!visionAvailable) {
       //   // Vision enabled but not available - use warning color
       //   color = theme.colors.error;
         iconName = 'eye-off'; */
      } else {
        // Vision enabled and available - use primary color
        color = color;
        iconName = 'eye';
      }
    }

    const showWarning = isVision && hasProjectionModelWarning;

    // Get localized label
    const label =
      l10n.models.modelCapabilities[
        skill.labelKey as keyof typeof l10n.models.modelCapabilities
      ] || skill.labelKey;

    const skillBadgeContent = (
      <>
        {(skill.icon || iconName) && (
          <View
            style={styles.skillIcon}
            importantForAccessibility="no-hide-descendants"
            accessibilityElementsHidden={true}>
            <Icon
              source={(iconName || skill.icon) as string}
              size={compact ? 10 : 12}
              color={color}
            />
          </View>
        )}
        <Text
          style={[
            styles.skillText,
            skill.isSpecial && styles.specialSkillText,
            {color},
          ]}>
          {label}
        </Text>
      </>
    );

    return (
      <View
        key={skill.key}
        style={[styles.skillItem, skill.isSpecial && styles.specialSkill]}>
        {isClickable ? (
          <TouchableOpacity
            testID="vision-skill-touchable"
            accessibilityRole="button"
            onPress={onVisionPress}
            style={styles.skillTouchable}
            hitSlop={{top: 6, bottom: 6, left: 2, right: 2}}
            activeOpacity={0.7}>
            {skillBadgeContent}
          </TouchableOpacity>
        ) : (
          <View style={styles.skillBadge}>{skillBadgeContent}</View>
        )}
        {/* Show warning badge for vision skill when projection model is missing */}
        {showWarning && (
          <TouchableOpacity
            testID="projection-warning-badge"
            accessibilityRole="button"
            onPress={onProjectionWarningPress}
            style={styles.warningBadge}
            hitSlop={{top: 6, bottom: 6, left: 2, right: 2}}
            activeOpacity={0.7}>
            <View style={styles.warningContent}>
              <View
                style={styles.warningIcon}
                importantForAccessibility="no-hide-descendants"
                accessibilityElementsHidden={true}>
                <Icon
                  source="alert-circle"
                  size={compact ? 12 : 14}
                  color={theme.colors.error}
                />
              </View>
              <Text variant="labelSmall" style={styles.warningText}>
                {l10n.models.multimodal.projectionMissingShort}
              </Text>
            </View>
          </TouchableOpacity>
        )}
      </View>
    );
  };

  const renderSkillsText = () => {
    const textSkills = skills.filter(skill => !skill.isSpecial);
    if (!textSkills.length) {
      return null;
    }

    const hasSpecialSkills = skills.some(skill => skill.isSpecial);
    const prefix = hasSpecialSkills ? '• ' : '';

    return (
      <Text style={styles.skillsText}>
        {prefix}
        {textSkills
          .map(skill => {
            const label =
              l10n.models.modelCapabilities[
                skill.labelKey as keyof typeof l10n.models.modelCapabilities
              ] || skill.labelKey;
            return label;
          })
          .join(', ')}
      </Text>
    );
  };

  return (
    <TouchableOpacity
      accessible={Boolean(model.supportsMultimodal && onVisionPress)}
      accessibilityRole={
        model.supportsMultimodal && onVisionPress ? 'button' : 'none'
      }
      style={styles.container}
      onPress={model.supportsMultimodal ? onVisionPress : undefined}
      activeOpacity={model.supportsMultimodal ? 0.7 : 1}>
      <View style={styles.skillsRow}>
        {showLabel && (
          <Text style={styles.skillsLabel}>
            {l10n.models.modelCard.labels.skills}
          </Text>
        )}

        {/* Render special skills (like vision) with icons */}
        {skills
          .filter(skill => skill.isSpecial)
          .map(skill => renderSkillItem(skill))}

        {/* Render regular skills as text */}
        {renderSkillsText()}
      </View>
    </TouchableOpacity>
  );
};
