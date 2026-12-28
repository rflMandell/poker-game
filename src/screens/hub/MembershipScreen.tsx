import React, { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { PressableScale } from '@components/common';
import {
  MEMBERSHIP_PERKS,
  MEMBERSHIP_PLANS,
  type MembershipPlanId,
} from '@services/membershipService';
import { usePlayerStore } from '@stores/usePlayerStore';
import { useSettingsStore } from '@stores/useSettingsStore';
import { getEffectiveReducedMotion, useUiStore } from '@stores/useUiStore';
import { RADII, SPACING, TYPOGRAPHY, useTheme } from '@theme/index';
import { HubScreenHeader } from './HubScreenHeader';

export interface MembershipScreenProps {
  onBack?: () => void;
  testID?: string;
}

function formatRenewalDate(epochMs: number | null): string {
  if (epochMs === null) {
    return 'Active';
  }
  const date = new Date(epochMs);
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function CrownBadge({ color }: { color: string }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
      <Path
        d="M4 17.5L5.5 7.5L10 11.5L12 6.5L14 11.5L18.5 7.5L20 17.5H4Z"
        stroke={color}
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function MembershipScreen({ onBack, testID }: MembershipScreenProps) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const goBack = useUiStore((s) => s.goBack);
  const showToast = useUiStore((s) => s.showToast);
  const systemReduceMotion = useUiStore((s) => s.systemReduceMotion);
  const reducedMotionMode = useSettingsStore((s) => s.reducedMotionMode);
  const reducedMotion = getEffectiveReducedMotion(systemReduceMotion, reducedMotionMode);

  const profile = usePlayerStore((s) => s.profile);
  const activateMembership = usePlayerStore((s) => s.activateMembership);
  const restoreMembership = usePlayerStore((s) => s.restoreMembership);

  const [selectedPlanId, setSelectedPlanId] = useState<MembershipPlanId>('annual');
  const [busyAction, setBusyAction] = useState<'activate' | 'restore' | null>(null);

  const isActive = Boolean(profile?.membershipActive);
  const expiresAt = profile?.membershipExpiresAt ?? null;

  const handleBack = useCallback(() => {
    if (onBack) {
      onBack();
      return;
    }
    goBack();
  }, [onBack, goBack]);

  const handleActivate = useCallback(async () => {
    if (busyAction !== null) {
      return;
    }
    setBusyAction('activate');
    const result = await activateMembership(selectedPlanId);
    setBusyAction(null);

    if (result.success && result.active) {
      showToast('Suited Plus activated!');
    } else {
      showToast(result.error ?? 'Could not activate Suited Plus.');
    }
  }, [activateMembership, busyAction, selectedPlanId, showToast]);

  const handleRestore = useCallback(async () => {
    if (busyAction !== null) {
      return;
    }
    setBusyAction('restore');
    const result = await restoreMembership();
    setBusyAction(null);

    if (result.success && result.active) {
      showToast('Suited Plus membership restored!');
    } else if (result.success) {
      showToast('No active membership found to restore.');
    } else {
      showToast(result.error ?? 'Restore purchases unavailable.');
    }
  }, [busyAction, restoreMembership, showToast]);

  return (
    <View
      testID={testID ?? 'membership-screen'}
      style={[
        styles.container,
        {
          backgroundColor: theme.bgPrimary,
          paddingTop: insets.top,
        },
      ]}
    >
      <HubScreenHeader title="Suited Plus" onBack={handleBack} />

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, SPACING.xl) + SPACING.lg },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Hero & Compliance Badge */}
        <View
          style={[
            styles.heroCard,
            {
              backgroundColor: theme.bgSurface,
              borderColor: isActive ? theme.accentSuccess : theme.borderSubtle,
            },
          ]}
        >
          <View
            style={[
              styles.complianceBadge,
              {
                backgroundColor: theme.bgElevated,
                borderColor: theme.borderSubtle,
              },
            ]}
          >
            <Text style={[styles.complianceText, { color: theme.accentSuccess }]}>
              Zero Chip Sales • Pure Cosmetics & QoL
            </Text>
          </View>

          <View style={styles.heroHeaderRow}>
            <CrownBadge color={theme.accentPrimary} />
            <Text style={[styles.heroTitle, { color: theme.textPrimary }]}>Suited Plus</Text>
          </View>

          <Text style={[styles.heroSubtitle, { color: theme.textSecondary }]}>
            Support offline poker development with ad-free rewards, faster season progression, and
            curated dark-mode cosmetics.
          </Text>
        </View>

        {/* 3 Perk Cards */}
        <View style={styles.section}>
          <Text style={[styles.sectionHeader, { color: theme.textSecondary }]}>PERKS INCLUDED</Text>
          <View style={styles.perksList}>
            {MEMBERSHIP_PERKS.map((perk) => (
              <View
                key={perk.id}
                testID={`membership-perk-${perk.id}`}
                style={[
                  styles.perkCard,
                  {
                    backgroundColor: theme.bgSurface,
                    borderColor: theme.borderSubtle,
                  },
                ]}
              >
                <View
                  style={[
                    styles.perkDot,
                    {
                      backgroundColor: theme.accentPrimary,
                    },
                  ]}
                />
                <View style={styles.perkTextGroup}>
                  <Text style={[styles.perkTitle, { color: theme.textPrimary }]}>{perk.title}</Text>
                  <Text style={[styles.perkDesc, { color: theme.textSecondary }]}>
                    {perk.description}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        </View>

        {/* Plan Selector or Active Status */}
        {isActive ? (
          <View
            testID="membership-active-card"
            style={[
              styles.activeCard,
              {
                backgroundColor: theme.bgSurface,
                borderColor: theme.accentSuccess,
              },
            ]}
          >
            <View
              style={[
                styles.activePill,
                {
                  backgroundColor: theme.bgElevated,
                  borderColor: theme.accentSuccess,
                },
              ]}
            >
              <Text style={[styles.activePillText, { color: theme.accentSuccess }]}>
                Active Membership
              </Text>
            </View>
            <Text style={[styles.activeHeading, { color: theme.textPrimary }]}>
              Suited Plus is Enabled
            </Text>
            <Text style={[styles.activeRenewal, { color: theme.textSecondary }]}>
              Renews on {formatRenewalDate(expiresAt)}
            </Text>
          </View>
        ) : (
          <View style={styles.section}>
            <Text style={[styles.sectionHeader, { color: theme.textSecondary }]}>CHOOSE A PLAN</Text>
            <View style={styles.plansRow}>
              {MEMBERSHIP_PLANS.map((plan) => {
                const isSelected = plan.id === selectedPlanId;
                return (
                  <PressableScale
                    key={plan.id}
                    testID={`membership-plan-${plan.id}`}
                    accessibilityRole="button"
                    accessibilityLabel={`${plan.name}, ${plan.priceLabel}${plan.badge ? `, ${plan.badge}` : ''}`}
                    reducedMotion={reducedMotion}
                    onPress={() => setSelectedPlanId(plan.id)}
                    style={[
                      styles.planCard,
                      {
                        backgroundColor: theme.bgSurface,
                        borderColor: isSelected ? theme.accentPrimary : theme.borderSubtle,
                        borderWidth: isSelected ? 2 : 1,
                      },
                    ]}
                  >
                    {plan.badge ? (
                      <View
                        style={[
                          styles.planBadge,
                          {
                            backgroundColor: theme.accentPrimary,
                          },
                        ]}
                      >
                        <Text style={[styles.planBadgeText, { color: theme.bgPrimary }]}>
                          {plan.badge}
                        </Text>
                      </View>
                    ) : (
                      <View style={styles.planBadgeSpacer} />
                    )}

                    <Text style={[styles.planName, { color: theme.textPrimary }]}>{plan.name}</Text>
                    <Text style={[styles.planPrice, { color: theme.textPrimary }]}>
                      {plan.priceLabel}
                    </Text>
                    <Text style={[styles.planPeriod, { color: theme.textSecondary }]}>
                      {plan.billingPeriodLabel}
                    </Text>
                  </PressableScale>
                );
              })}
            </View>

            <PressableScale
              testID="membership-activate"
              accessibilityRole="button"
              accessibilityLabel="Activate Suited Plus"
              disabled={busyAction !== null}
              reducedMotion={reducedMotion}
              onPress={() => void handleActivate()}
              style={[
                styles.activateButton,
                {
                  backgroundColor: theme.accentPrimary,
                  borderColor: theme.accentPrimary,
                  opacity: busyAction !== null ? 0.7 : 1,
                },
              ]}
            >
              <Text style={[styles.activateButtonText, { color: theme.bgPrimary }]}>
                {busyAction === 'activate' ? 'Activating...' : 'Activate Suited Plus'}
              </Text>
            </PressableScale>
          </View>
        )}

        {/* Restore Purchases */}
        <PressableScale
          testID="membership-restore"
          accessibilityRole="button"
          accessibilityLabel="Restore Purchases"
          disabled={busyAction !== null}
          reducedMotion={reducedMotion}
          onPress={() => void handleRestore()}
          style={[
            styles.restoreButton,
            {
              backgroundColor: theme.bgSurface,
              borderColor: theme.borderSubtle,
              opacity: busyAction !== null ? 0.7 : 1,
            },
          ]}
        >
          <Text style={[styles.restoreButtonText, { color: theme.textSecondary }]}>
            {busyAction === 'restore' ? 'Restoring...' : 'Restore Purchases'}
          </Text>
        </PressableScale>

        <Text style={[styles.footnote, { color: theme.textSecondary }]}>
          Suited Plus never sells chips or alters card odds. 100% Play Money compliant.
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: SPACING.lg,
    gap: SPACING.xl,
  },
  heroCard: {
    borderRadius: RADII.modalRadius,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.sm + 2,
    alignItems: 'flex-start',
  },
  complianceBadge: {
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: 5,
    borderRadius: RADII.buttonRadius,
    borderWidth: 1,
  },
  complianceText: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  heroHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  heroTitle: {
    fontSize: TYPOGRAPHY.h1.fontSize,
    lineHeight: TYPOGRAPHY.h1.lineHeight,
    fontWeight: '800',
  },
  heroSubtitle: {
    fontSize: TYPOGRAPHY.body.fontSize - 1,
    lineHeight: 20,
    fontWeight: '500',
  },
  section: {
    gap: SPACING.sm + 2,
  },
  sectionHeader: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
    letterSpacing: 0.9,
    paddingHorizontal: SPACING.xs,
  },
  perksList: {
    gap: SPACING.sm,
  },
  perkCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.md,
    borderRadius: RADII.cardRadius,
    borderWidth: 1,
    padding: SPACING.md + 2,
  },
  perkDot: {
    width: 8,
    height: 8,
    borderRadius: RADII.buttonRadius,
    marginTop: 6,
  },
  perkTextGroup: {
    flex: 1,
    gap: 2,
  },
  perkTitle: {
    fontSize: TYPOGRAPHY.body.fontSize,
    lineHeight: 20,
    fontWeight: '700',
  },
  perkDesc: {
    fontSize: TYPOGRAPHY.caption.fontSize,
    lineHeight: 17,
    fontWeight: '500',
  },
  plansRow: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  planCard: {
    flex: 1,
    borderRadius: RADII.tileRadius,
    padding: SPACING.md,
    gap: 4,
    alignItems: 'flex-start',
  },
  planBadge: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: 2,
    borderRadius: RADII.buttonRadius,
    marginBottom: 4,
  },
  planBadgeSpacer: {
    height: 20,
    marginBottom: 4,
  },
  planBadgeText: {
    fontSize: 10,
    lineHeight: 14,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  planName: {
    fontSize: TYPOGRAPHY.body.fontSize,
    lineHeight: 19,
    fontWeight: '700',
  },
  planPrice: {
    fontSize: TYPOGRAPHY.h2.fontSize,
    lineHeight: 22,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  planPeriod: {
    fontSize: TYPOGRAPHY.caption.fontSize,
    lineHeight: 15,
    fontWeight: '500',
  },
  activateButton: {
    marginTop: SPACING.xs,
    borderRadius: RADII.buttonRadius,
    borderWidth: 1,
    paddingVertical: SPACING.md + 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activateButtonText: {
    fontSize: TYPOGRAPHY.body.fontSize,
    lineHeight: 20,
    fontWeight: '700',
  },
  activeCard: {
    borderRadius: RADII.cardRadius,
    borderWidth: 1.5,
    padding: SPACING.lg,
    alignItems: 'center',
    gap: SPACING.xs + 2,
  },
  activePill: {
    paddingHorizontal: SPACING.md,
    paddingVertical: 4,
    borderRadius: RADII.buttonRadius,
    borderWidth: 1,
  },
  activePillText: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
  },
  activeHeading: {
    fontSize: TYPOGRAPHY.h2.fontSize,
    lineHeight: TYPOGRAPHY.h2.lineHeight,
    fontWeight: '800',
  },
  activeRenewal: {
    fontSize: TYPOGRAPHY.caption.fontSize,
    lineHeight: 16,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  restoreButton: {
    borderRadius: RADII.buttonRadius,
    borderWidth: 1,
    paddingVertical: SPACING.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  restoreButtonText: {
    fontSize: TYPOGRAPHY.body.fontSize - 1,
    lineHeight: 19,
    fontWeight: '600',
  },
  footnote: {
    fontSize: TYPOGRAPHY.caption.fontSize,
    lineHeight: 17,
    fontWeight: '500',
    textAlign: 'center',
  },
});
