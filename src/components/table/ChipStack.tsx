import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { formatChips } from '../../economy/walletRules';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { CHIP_PALETTE, RADII, SPACING, TYPOGRAPHY, useTheme } from '../../theme';

export type ChipStyleId = 'minimal_flat' | 'ceramic_ring' | 'obsidian_matte' | 'royal_crown';

export interface ChipStackProps {
  readonly amount: number;
  readonly baseUnit?: number;
  readonly label?: string;
  readonly compact?: boolean;
  readonly size?: 'sm' | 'md';
  readonly chipStyleId?: string;
  readonly testID?: string;
}

const ROYAL_GOLD = '#EAB308';
const ROYAL_GOLD_HIGHLIGHT = '#FDE047';

function resolveChipStyleId(raw: string): ChipStyleId {
  if (raw === 'ceramic_ring' || raw === 'obsidian_matte' || raw === 'royal_crown') {
    return raw;
  }
  return 'minimal_flat';
}

function getChipColors(amount: number, baseUnit: number): readonly string[] {
  const safeBase = Math.max(1, baseUnit);
  const ratio = Math.max(0, amount) / safeBase;

  const palette: Array<{ threshold: number; color: string }> = [
    { threshold: 100, color: CHIP_PALETTE.base100x },
    { threshold: 20, color: CHIP_PALETTE.base20x },
    { threshold: 10, color: CHIP_PALETTE.base10x },
    { threshold: 5, color: CHIP_PALETTE.base5x },
    { threshold: 2, color: CHIP_PALETTE.base2x },
    { threshold: 0, color: CHIP_PALETTE.base1x },
  ];

  const matched = palette.filter((entry) => ratio >= entry.threshold).slice(0, 3);
  if (matched.length === 0) {
    return [CHIP_PALETTE.base1x];
  }
  return matched.map((entry) => entry.color).reverse();
}

function renderChipDisc(
  styleId: ChipStyleId,
  color: string,
  radius: number,
  strokeWidth: number,
) {
  if (styleId === 'ceramic_ring') {
    const outerR = Math.max(2, radius - 1.5);
    const innerR = Math.max(1.5, radius - strokeWidth - 1.6);
    const dashLen = Math.max(1.8, outerR * 0.42);
    return (
      <>
        <Circle cx={radius} cy={radius} r={radius - 0.5} fill="#F5F7FA" />
        <Circle
          cx={radius}
          cy={radius}
          r={outerR}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth * 0.85}
          strokeDasharray={`${dashLen} ${dashLen * 0.72}`}
        />
        <Circle
          cx={radius}
          cy={radius}
          r={innerR}
          fill={CHIP_PALETTE.obsidianCore}
          stroke={color}
          strokeWidth={1}
        />
        <Circle cx={radius} cy={radius} r={Math.max(1.8, radius * 0.2)} fill="#F5F7FA" />
      </>
    );
  }

  if (styleId === 'obsidian_matte') {
    const ringR = Math.max(2, radius - 1.9);
    const innerR = Math.max(1.5, radius - 4.1);
    return (
      <>
        <Circle cx={radius} cy={radius} r={radius - 0.5} fill={CHIP_PALETTE.obsidianCore} />
        <Circle
          cx={radius}
          cy={radius}
          r={ringR}
          fill="none"
          stroke={color}
          strokeWidth={1.35}
          strokeOpacity={0.95}
        />
        <Circle
          cx={radius}
          cy={radius}
          r={innerR}
          fill="none"
          stroke={color}
          strokeWidth={0.75}
          strokeOpacity={0.38}
        />
        <Circle cx={radius} cy={radius} r={Math.max(1.6, radius * 0.22)} fill={color} />
      </>
    );
  }

  if (styleId === 'royal_crown') {
    const emblemR = Math.max(2.6, radius * 0.36);
    return (
      <>
        <Circle cx={radius} cy={radius} r={radius - 0.5} fill={CHIP_PALETTE.obsidianCore} />
        <Circle
          cx={radius}
          cy={radius}
          r={radius - 1.4}
          fill="none"
          stroke={ROYAL_GOLD}
          strokeWidth={Math.max(1.8, strokeWidth * 0.82)}
        />
        <Circle
          cx={radius}
          cy={radius}
          r={Math.max(2, radius - strokeWidth - 0.8)}
          fill="none"
          stroke={color}
          strokeWidth={1.1}
        />
        <Path
          d={`M ${radius} ${radius - emblemR} L ${radius + emblemR * 0.82} ${radius} L ${radius} ${radius + emblemR} L ${radius - emblemR * 0.82} ${radius} Z`}
          fill={ROYAL_GOLD_HIGHLIGHT}
          stroke={ROYAL_GOLD}
          strokeWidth={0.7}
        />
      </>
    );
  }

  // minimal_flat (default)
  return (
    <>
      <Circle cx={radius} cy={radius} r={radius - 0.5} fill={CHIP_PALETTE.obsidianCore} />
      <Circle
        cx={radius}
        cy={radius}
        r={radius - strokeWidth / 2 - 0.5}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
      />
      <Circle cx={radius} cy={radius} r={Math.max(2, radius * 0.28)} fill={color} />
    </>
  );
}

export function ChipStack({
  amount,
  baseUnit = 20,
  label,
  compact = false,
  size = 'md',
  chipStyleId,
  testID,
}: ChipStackProps) {
  const { theme } = useTheme();
  const equippedChipId = useSettingsStore((s) => s.equippedChipId);
  const activeChipStyle = resolveChipStyleId(chipStyleId ?? equippedChipId);
  const discColors = getChipColors(amount, baseUnit);
  const discSize = size === 'sm' ? 16 : 20;
  const overlapOffset = size === 'sm' ? 4 : 5;
  const stackHeight = discSize + (discColors.length - 1) * overlapOffset;
  const radius = discSize / 2;
  const strokeWidth = size === 'sm' ? 2.5 : 3;

  return (
    <View testID={testID} style={styles.container}>
      <View style={[styles.discStack, { width: discSize, height: stackHeight }]}>
        {discColors.map((color, index) => (
          <View
            key={`${color}-${index}`}
            style={[
              styles.discLayer,
              {
                bottom: index * overlapOffset,
              },
            ]}
          >
            <Svg width={discSize} height={discSize} viewBox={`0 0 ${discSize} ${discSize}`}>
              {renderChipDisc(activeChipStyle, color, radius, strokeWidth)}
            </Svg>
          </View>
        ))}
      </View>

      <View
        style={[
          styles.badge,
          {
            backgroundColor: theme.bgElevated,
            borderColor: theme.borderSubtle,
            paddingHorizontal: size === 'sm' ? SPACING.xs + 2 : SPACING.sm,
            paddingVertical: size === 'sm' ? 2 : 3,
          },
        ]}
      >
        {label !== undefined && (
          <Text style={[TYPOGRAPHY.caption, styles.labelText, { color: theme.textSecondary }]}>
            {label}
          </Text>
        )}
        <Text
          style={[
            size === 'sm' ? TYPOGRAPHY.caption : TYPOGRAPHY.chipValue,
            styles.amountText,
            { color: theme.textPrimary },
          ]}
        >
          {formatChips(amount, compact)}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs + 2,
  },
  discStack: {
    position: 'relative',
  },
  discLayer: {
    position: 'absolute',
    left: 0,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    borderRadius: RADII.buttonRadius,
    borderWidth: 1,
  },
  labelText: {
    fontVariant: ['tabular-nums'],
  },
  amountText: {
    fontVariant: ['tabular-nums'],
  },
});
