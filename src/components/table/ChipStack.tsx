import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { formatChips } from '../../economy/walletRules';
import { CHIP_PALETTE, RADII, SPACING, TYPOGRAPHY, useTheme } from '../../theme';

export interface ChipStackProps {
  readonly amount: number;
  readonly baseUnit?: number;
  readonly label?: string;
  readonly compact?: boolean;
  readonly size?: 'sm' | 'md';
  readonly testID?: string;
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

export function ChipStack({
  amount,
  baseUnit = 20,
  label,
  compact = false,
  size = 'md',
  testID,
}: ChipStackProps) {
  const { theme } = useTheme();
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
