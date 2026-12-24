import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';
import { PressableScale } from '@components/common';
import { HUB_MENU_ITEMS } from '@economy/cosmeticsCatalog';
import type { HubItemId, HubMenuItem } from '@economy/types';
import { getEffectiveReducedMotion, useUiStore } from '@stores/useUiStore';
import { useSettingsStore } from '@stores/useSettingsStore';
import { RADII, SPACING, TYPOGRAPHY, useTheme } from '@theme/index';

export interface HubGrid2x4Props {
  hasClaimableReward: boolean;
  onSelectItem: (id: HubItemId) => void;
  testID?: string;
}

const ICON_SIZE = 24;

function HubItemIcon({
  id,
  color,
  accentColor,
}: {
  id: HubItemId;
  color: string;
  accentColor: string;
}) {
  switch (id) {
    case 'rewards':
      return (
        <Svg width={ICON_SIZE} height={ICON_SIZE} viewBox="0 0 24 24" fill="none">
          <Rect x={4} y={9.5} width={16} height={10.5} rx={2} stroke={color} strokeWidth={1.75} />
          <Line x1={3.5} y1={9.5} x2={20.5} y2={9.5} stroke={color} strokeWidth={1.75} />
          <Line x1={12} y1={6} x2={12} y2={20} stroke={accentColor} strokeWidth={1.75} />
          <Path
            d="M12 6C10.5 3.6 7.8 3.6 7.4 5.4C7 7 9.4 7.4 12 6ZM12 6C13.5 3.6 16.2 3.6 16.6 5.4C17 7 14.6 7.4 12 6Z"
            stroke={accentColor}
            strokeWidth={1.6}
            strokeLinejoin="round"
          />
        </Svg>
      );
    case 'wheel':
      return (
        <Svg width={ICON_SIZE} height={ICON_SIZE} viewBox="0 0 24 24" fill="none">
          <Circle cx={12} cy={12} r={8.5} stroke={color} strokeWidth={1.75} />
          <Line x1={12} y1={3.5} x2={12} y2={20.5} stroke={color} strokeWidth={1.4} />
          <Line x1={3.5} y1={12} x2={20.5} y2={12} stroke={color} strokeWidth={1.4} />
          <Line x1={6} y1={6} x2={18} y2={18} stroke={color} strokeWidth={1.2} />
          <Line x1={18} y1={6} x2={6} y2={18} stroke={color} strokeWidth={1.2} />
          <Circle cx={12} cy={12} r={2.2} fill={accentColor} />
        </Svg>
      );
    case 'faces':
      return (
        <Svg width={ICON_SIZE} height={ICON_SIZE} viewBox="0 0 24 24" fill="none">
          <Rect
            x={4}
            y={5}
            width={11}
            height={15}
            rx={2}
            stroke={color}
            strokeWidth={1.6}
            opacity={0.6}
          />
          <Rect x={8.5} y={3.5} width={11.5} height={16} rx={2} stroke={color} strokeWidth={1.75} />
          <Path d="M14.25 8.5L16.5 11.5L14.25 14.5L12 11.5L14.25 8.5Z" fill={accentColor} />
        </Svg>
      );
    case 'backs':
      return (
        <Svg width={ICON_SIZE} height={ICON_SIZE} viewBox="0 0 24 24" fill="none">
          <Rect x={5.5} y={3.5} width={13} height={17} rx={2.2} stroke={color} strokeWidth={1.75} />
          <Line x1={7} y1={9.5} x2={13} y2={3.5} stroke={accentColor} strokeWidth={1.5} />
          <Line
            x1={5.5}
            y1={14.5}
            x2={16.5}
            y2={3.5}
            stroke={color}
            strokeWidth={1.3}
            opacity={0.7}
          />
          <Line x1={6.5} y1={19.5} x2={18.5} y2={7.5} stroke={accentColor} strokeWidth={1.5} />
          <Line
            x1={11.5}
            y1={20.5}
            x2={18.5}
            y2={13.5}
            stroke={color}
            strokeWidth={1.3}
            opacity={0.7}
          />
        </Svg>
      );
    case 'themes':
      return (
        <Svg width={ICON_SIZE} height={ICON_SIZE} viewBox="0 0 24 24" fill="none">
          <Circle cx={9.5} cy={12} r={5.5} stroke={color} strokeWidth={1.75} />
          <Circle cx={14.8} cy={12} r={5.5} stroke={accentColor} strokeWidth={1.75} />
          <Circle cx={12.15} cy={8.4} r={1.4} fill={color} />
        </Svg>
      );
    case 'chips':
      return (
        <Svg width={ICON_SIZE} height={ICON_SIZE} viewBox="0 0 24 24" fill="none">
          <Circle cx={12} cy={12} r={8.5} stroke={color} strokeWidth={1.75} />
          <Circle cx={12} cy={12} r={5} stroke={accentColor} strokeWidth={1.5} />
          <Line x1={12} y1={3.5} x2={12} y2={7} stroke={color} strokeWidth={1.75} />
          <Line x1={12} y1={17} x2={12} y2={20.5} stroke={color} strokeWidth={1.75} />
          <Line x1={3.5} y1={12} x2={7} y2={12} stroke={color} strokeWidth={1.75} />
          <Line x1={17} y1={12} x2={20.5} y2={12} stroke={color} strokeWidth={1.75} />
        </Svg>
      );
    case 'membership':
      return (
        <Svg width={ICON_SIZE} height={ICON_SIZE} viewBox="0 0 24 24" fill="none">
          <Path
            d="M4 17.5L5.5 7.5L10 11.5L12 6.5L14 11.5L18.5 7.5L20 17.5H4Z"
            stroke={color}
            strokeWidth={1.75}
            strokeLinejoin="round"
          />
          <Circle cx={12} cy={14.5} r={1.3} fill={accentColor} />
        </Svg>
      );
    case 'settings':
      return (
        <Svg width={ICON_SIZE} height={ICON_SIZE} viewBox="0 0 24 24" fill="none">
          <Line
            x1={4.5}
            y1={8}
            x2={19.5}
            y2={8}
            stroke={color}
            strokeWidth={1.75}
            strokeLinecap="round"
          />
          <Line
            x1={4.5}
            y1={16}
            x2={19.5}
            y2={16}
            stroke={color}
            strokeWidth={1.75}
            strokeLinecap="round"
          />
          <Circle cx={9} cy={8} r={2.4} fill={accentColor} stroke={color} strokeWidth={1.3} />
          <Circle cx={15} cy={16} r={2.4} fill={accentColor} stroke={color} strokeWidth={1.3} />
        </Svg>
      );
  }
}

export function HubGrid2x4({ hasClaimableReward, onSelectItem, testID }: HubGrid2x4Props) {
  const { theme } = useTheme();
  const systemReduceMotion = useUiStore((s) => s.systemReduceMotion);
  const reducedMotionMode = useSettingsStore((s) => s.reducedMotionMode);
  const reducedMotion = getEffectiveReducedMotion(systemReduceMotion, reducedMotionMode);

  const firstRow = HUB_MENU_ITEMS.slice(0, 4);
  const secondRow = HUB_MENU_ITEMS.slice(4, 8);

  const renderTile = (item: HubMenuItem) => {
    const showBadge = item.id === 'rewards' && hasClaimableReward;
    const isPhase2 = !item.mvpActive;
    const iconColor = isPhase2 ? theme.textSecondary : theme.textPrimary;
    const accentColor = isPhase2 ? theme.textSecondary : theme.accentPrimary;

    return (
      <PressableScale
        key={item.id}
        testID={`hub-tile-${item.id}`}
        accessibilityRole="button"
        accessibilityLabel={`${item.labelEn}${showBadge ? ', reward available' : ''}${isPhase2 ? ', Phase 2 preview' : ''}`}
        reducedMotion={reducedMotion}
        onPress={() => onSelectItem(item.id)}
        style={[
          styles.tile,
          {
            backgroundColor: theme.bgElevated,
            borderColor: theme.borderSubtle,
          },
        ]}
      >
        {showBadge ? (
          <View
            testID="hub-rewards-badge"
            style={[
              styles.badgeDot,
              {
                backgroundColor: theme.accentDanger,
                borderColor: theme.bgElevated,
              },
            ]}
          />
        ) : null}

        {isPhase2 ? (
          <View
            style={[
              styles.phase2Pill,
              {
                backgroundColor: theme.bgSurface,
                borderColor: theme.borderSubtle,
              },
            ]}
          >
            <Text style={[styles.phase2Text, { color: theme.textSecondary }]}>Phase 2</Text>
          </View>
        ) : null}

        <View style={styles.iconWrap}>
          <HubItemIcon id={item.id} color={iconColor} accentColor={accentColor} />
        </View>

        <Text
          numberOfLines={1}
          style={[
            styles.label,
            {
              color: isPhase2 ? theme.textSecondary : theme.textPrimary,
            },
          ]}
        >
          {item.labelEn}
        </Text>
      </PressableScale>
    );
  };

  return (
    <View testID={testID ?? 'hub-grid-2x4'} style={styles.container}>
      <View style={styles.row}>{firstRow.map(renderTile)}</View>
      <View style={styles.row}>{secondRow.map(renderTile)}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: SPACING.md,
  },
  row: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  tile: {
    flex: 1,
    aspectRatio: 0.96,
    borderRadius: RADII.tileRadius,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.xs,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.sm,
    position: 'relative',
  },
  iconWrap: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.xs,
  },
  label: {
    fontSize: TYPOGRAPHY.caption.fontSize,
    lineHeight: TYPOGRAPHY.caption.lineHeight,
    fontWeight: '600',
    letterSpacing: -0.1,
    textAlign: 'center',
  },
  badgeDot: {
    position: 'absolute',
    top: SPACING.sm,
    right: SPACING.sm,
    width: 8,
    height: 8,
    borderRadius: RADII.buttonRadius,
    borderWidth: 1.5,
  },
  phase2Pill: {
    position: 'absolute',
    top: 6,
    right: 6,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: RADII.buttonRadius,
    borderWidth: 1,
  },
  phase2Text: {
    fontSize: 8,
    lineHeight: 11,
    fontWeight: '600',
    letterSpacing: 0.1,
  },
});
