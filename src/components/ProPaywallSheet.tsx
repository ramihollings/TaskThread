/**
 * ProPaywallSheet — the "Go Pro" paywall.
 *
 * One shared sheet, reachable from two places:
 * - PatternsScreen's PatternDetailSheet (tapping a pro pattern while free)
 * - SettingsScreen's Task Thread Pro card
 *
 * Graceful degradation: when Play Billing is unavailable (dev/sideloaded
 * builds, devices without Play Store) the sheet shows an explanatory
 * message instead of a buy button — it never crashes and never attempts
 * a purchase. Entitlement state comes from PatternStore (isPro); billing
 * lifecycle lives in BillingStore.
 */
import React, {useContext} from 'react';
import {StyleSheet, TouchableOpacity, View} from 'react-native';
import {Text, Button, HelperText, RadioButton} from 'react-native-paper';
import {observer} from 'mobx-react-lite';

import {useTheme} from '../hooks';
import {L10nContext} from '../utils';
import {t} from '../locales';
import {Sheet} from './Sheet';
import {AccessibleActivityIndicator} from './AccessibleActivityIndicator';
import {offerPresentation} from '../services/billing/billingAdapter';
import {patternStore, billingStore} from '../store';
import {
  PRO_SUBSCRIPTION_SKU,
  PRO_YEARLY_SUBSCRIPTION_SKU,
} from '../services/billing/products';

interface ProPaywallSheetProps {
  isVisible: boolean;
  onClose: () => void;
}

export const ProPaywallSheet: React.FC<ProPaywallSheetProps> = observer(
  ({isVisible, onClose}) => {
    const theme = useTheme();
    const styles = createStyles();
    const l10n = useContext(L10nContext);
    const pw = l10n.proPaywall;

    const isPro = patternStore.isPro;
    const billingConnecting = billingStore.status === 'unknown';
    const billingUnavailable = billingStore.status === 'unavailable';

    const products = billingStore.proProducts;
    const monthlyProduct = products.find(p => p.id === PRO_SUBSCRIPTION_SKU);
    const yearlyProduct = products.find(
      p => p.id === PRO_YEARLY_SUBSCRIPTION_SKU,
    );
    // Show the plan picker only when both plans are published; otherwise
    // fall back to the single-product display.
    const showPlanPicker = Boolean(monthlyProduct && yearlyProduct);
    const selectedSku = showPlanPicker
      ? billingStore.selectedPlanSku
      : (monthlyProduct?.id ?? yearlyProduct?.id ?? PRO_SUBSCRIPTION_SKU);
    const selectedProduct = products.find(p => p.id === selectedSku);
    const {price, hasTrial, terms} = offerPresentation(
      selectedProduct,
      pw.billingPeriods,
    );

    const handleSelectPlan = (sku: string) => {
      billingStore.selectPlan(sku);
    };

    const handleSubscribe = () => {
      // purchase() swallows its own errors into lastError; catch to satisfy
      // no-floating-promises.
      billingStore.purchase(selectedSku).catch(() => {});
    };

    const handleRestore = () => {
      // restore() swallows its own errors into lastError; catch to satisfy
      // no-floating-promises.
      billingStore.restore().catch(() => {});
    };

    return (
      <Sheet isVisible={isVisible} onClose={onClose} title={pw.title}>
        <Sheet.ScrollView contentContainerStyle={styles.content}>
          {isPro ? (
            <>
              <Text variant="titleLarge" style={styles.title}>
                {pw.alreadyProTitle}
              </Text>
              <Text variant="bodyMedium" style={styles.body}>
                {pw.alreadyProMessage}
              </Text>
            </>
          ) : billingConnecting ? (
            <AccessibleActivityIndicator
              accessibilityLabel={l10n.accessibility.loadingSubscription}
              announceOnMount
              style={styles.connectingSpinner}
              testID="paywall-connecting-spinner"
            />
          ) : billingUnavailable ? (
            <>
              <Text variant="titleLarge" style={styles.title}>
                {pw.unavailableTitle}
              </Text>
              <Text variant="bodyMedium" style={styles.body}>
                {pw.unavailableMessage}
              </Text>
            </>
          ) : (
            <>
              <Text variant="bodyMedium" style={styles.body}>
                {pw.subtitle}
              </Text>
              {showPlanPicker && monthlyProduct && yearlyProduct ? (
                <View style={styles.planPicker}>
                  <PlanOption
                    label={pw.planMonthly}
                    price={
                      offerPresentation(monthlyProduct, pw.billingPeriods).price
                    }
                    badge={null}
                    selected={selectedSku === PRO_SUBSCRIPTION_SKU}
                    onSelect={() => handleSelectPlan(PRO_SUBSCRIPTION_SKU)}
                    testID="paywall-plan-monthly"
                  />
                  <PlanOption
                    label={pw.planYearly}
                    price={
                      offerPresentation(yearlyProduct, pw.billingPeriods).price
                    }
                    badge={pw.yearlyBadge}
                    selected={selectedSku === PRO_YEARLY_SUBSCRIPTION_SKU}
                    onSelect={() =>
                      handleSelectPlan(PRO_YEARLY_SUBSCRIPTION_SKU)
                    }
                    testID="paywall-plan-yearly"
                  />
                </View>
              ) : (
                <Text variant="titleLarge" style={styles.price}>
                  {price ?? '…'}
                </Text>
              )}
              <Text variant="bodySmall" style={styles.body}>
                {price ? terms || price : pw.priceUnavailable}
              </Text>
              {billingStore.lastError ? (
                <HelperText type="error" visible>
                  {t(pw.errorPrefix, {message: billingStore.lastError})}
                </HelperText>
              ) : null}
            </>
          )}
        </Sheet.ScrollView>

        <Sheet.Actions>
          {isPro || billingUnavailable || billingConnecting ? (
            <Button
              mode="contained"
              onPress={onClose}
              style={styles.actionButton}
              testID="paywall-close-button">
              {pw.close}
            </Button>
          ) : (
            <>
              <Button
                mode="text"
                onPress={handleRestore}
                disabled={billingStore.isPurchasing}
                testID="paywall-restore-button">
                {pw.restore}
              </Button>
              <Button
                mode="contained"
                onPress={handleSubscribe}
                disabled={billingStore.isPurchasing || !price}
                style={styles.actionButton}
                testID="paywall-subscribe-button"
                icon={
                  billingStore.isPurchasing
                    ? () => (
                        <AccessibleActivityIndicator
                          size="small"
                          color={theme.colors.onPrimary}
                          accessibilityLabel={l10n.proPaywall.subscribing}
                        />
                      )
                    : undefined
                }>
                {billingStore.isPurchasing
                  ? pw.subscribing
                  : hasTrial
                    ? pw.subscribe
                    : pw.subscribePaid}
              </Button>
            </>
          )}
        </Sheet.Actions>
      </Sheet>
    );
  },
);

interface PlanOptionProps {
  label: string;
  price?: string;
  badge: string | null;
  selected: boolean;
  onSelect: () => void;
  testID: string;
}

const PlanOption: React.FC<PlanOptionProps> = ({
  label,
  price,
  badge,
  selected,
  onSelect,
  testID,
}) => {
  const theme = useTheme();
  const styles = createStyles();
  return (
    <TouchableOpacity
      onPress={onSelect}
      testID={testID}
      accessibilityRole="radio"
      accessibilityState={{selected}}
      style={[
        styles.planOption,
        selected && {
          borderColor: theme.colors.activeBorder,
          backgroundColor: theme.colors.surface,
        },
      ]}>
      <RadioButton
        value={label}
        status={selected ? 'checked' : 'unchecked'}
        onPress={onSelect}
      />
      <View style={styles.planLabelRow}>
        <Text variant="titleMedium">{label}</Text>
        {badge ? (
          <Text
            variant="labelSmall"
            style={[
              styles.planBadge,
              {
                backgroundColor: theme.colors.champagne,
                borderColor: theme.colors.activeBorder,
              },
            ]}>
            {badge}
          </Text>
        ) : null}
      </View>
      <Text variant="titleMedium" style={styles.planPrice}>
        {price ?? '…'}
      </Text>
    </TouchableOpacity>
  );
};

const createStyles = () =>
  StyleSheet.create({
    content: {
      paddingHorizontal: 4,
      gap: 12,
    },
    title: {
      marginBottom: 4,
    },
    body: {
      opacity: 0.85,
    },
    price: {
      marginTop: 4,
    },
    connectingSpinner: {
      marginVertical: 24,
    },
    actionButton: {
      minWidth: 140,
    },
    planPicker: {
      gap: 8,
      marginTop: 4,
    },
    planOption: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 8,
      paddingHorizontal: 4,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: 'transparent',
    },
    planLabelRow: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    planBadge: {
      borderWidth: 1,
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: 10,
      overflow: 'hidden',
      // Dark text on champagne reads in both modes (the light
      // `background` token is white, which would not).
      color: '#0A0C10',
    },
    planPrice: {
      marginLeft: 8,
    },
  });

export default ProPaywallSheet;
