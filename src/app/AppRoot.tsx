import { useEffect, type ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { clearPendingTimers, useSettingsStore, useUiStore } from '@stores/index';
import { ThemeProvider, type ThemeId } from '@theme/index';

import { NavigationRoot } from './NavigationRoot';
import { bootstrapApp, subscribeReduceMotion } from './SplashOrchestrator';

export interface AppRootProps {
  readonly initialThemeId?: ThemeId;
  readonly children?: ReactNode;
  readonly skipBootstrap?: boolean;
}

const SPLASH_DURATION_MS = 650;

function AppShell({ skipBootstrap }: { readonly skipBootstrap?: boolean }) {
  const activeThemeId = useSettingsStore((s) => s.activeThemeId);

  useEffect(() => {
    if (skipBootstrap) return;

    let cancelled = false;
    let splashTimer: ReturnType<typeof setTimeout> | null = null;
    const unsubscribeReduceMotion = subscribeReduceMotion();

    void bootstrapApp().then(() => {
      if (cancelled) return;
      splashTimer = setTimeout(() => {
        if (!cancelled && useUiStore.getState().screen === 'splash') {
          useUiStore.getState().navigate('table');
        }
      }, SPLASH_DURATION_MS);
    });

    return () => {
      cancelled = true;
      if (splashTimer !== null) {
        clearTimeout(splashTimer);
      }
      unsubscribeReduceMotion();
      clearPendingTimers();
    };
  }, [skipBootstrap]);

  return (
    <ThemeProvider themeId={activeThemeId}>
      <NavigationRoot />
    </ThemeProvider>
  );
}

export function AppRoot({ initialThemeId, children, skipBootstrap }: AppRootProps) {
  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        {children !== undefined ? (
          <ThemeProvider initialThemeId={initialThemeId}>{children}</ThemeProvider>
        ) : (
          <AppShell skipBootstrap={skipBootstrap} />
        )}
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
