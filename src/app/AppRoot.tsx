import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { ThemeProvider, TYPOGRAPHY, useTheme, type ThemeId } from '@theme/index';

export interface AppRootProps {
  readonly initialThemeId?: ThemeId;
  readonly children?: ReactNode;
}

function DefaultShell() {
  const { theme } = useTheme();

  return (
    <View style={[styles.container, { backgroundColor: theme.bgPrimary }]}>
      <Text style={[TYPOGRAPHY.display, { color: theme.textPrimary }]}>Suited Poker</Text>
    </View>
  );
}

export function AppRoot({ initialThemeId, children }: AppRootProps) {
  return (
    <ThemeProvider initialThemeId={initialThemeId}>{children ?? <DefaultShell />}</ThemeProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
