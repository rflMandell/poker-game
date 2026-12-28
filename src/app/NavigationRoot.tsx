import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  BacksScreen,
  ChipsScreen,
  FacesScreen,
  HouseRulesScreen,
  JourneyScreen,
  MembershipScreen,
  MenuHubModal,
  OutOfChipsModal,
  Phase2PreviewScreen,
  ProfileModal,
  RebuyTopUpModal,
  RewardsScreen,
  SettingsScreen,
  SplashScreen,
  SyncConflictModal,
  TableScreen,
  TableSetupModal,
  ThemesScreen,
  TournamentPodiumModal,
  WheelScreen,
} from '@screens/index';
import { useUiStore } from '@stores/index';
import { RADII, SPACING, TYPOGRAPHY, useTheme } from '@theme/index';

export function NavigationRoot() {
  const { theme } = useTheme();
  const screen = useUiStore((s) => s.screen);
  const modal = useUiStore((s) => s.modal);
  const toastMessage = useUiStore((s) => s.toastMessage);
  const clearToast = useUiStore((s) => s.clearToast);

  useEffect(() => {
    if (!toastMessage) return;
    const handle = setTimeout(() => {
      clearToast();
    }, 2400);
    return () => clearTimeout(handle);
  }, [toastMessage, clearToast]);

  const renderScreen = () => {
    switch (screen) {
      case 'splash':
        return <SplashScreen />;
      case 'table':
        return <TableScreen />;
      case 'journey':
        return <JourneyScreen />;
      case 'settings':
        return <SettingsScreen />;
      case 'themes':
        return <ThemesScreen />;
      case 'rewards':
        return <RewardsScreen />;
      case 'wheel':
        return <WheelScreen />;
      case 'faces':
        return <FacesScreen />;
      case 'backs':
        return <BacksScreen />;
      case 'chips':
        return <ChipsScreen />;
      case 'membership':
        return <MembershipScreen />;
      case 'houseRules':
        return <HouseRulesScreen mode="rules" />;
      case 'handRankings':
        return <HouseRulesScreen mode="rankings" />;
      case 'phase2Preview':
        return <Phase2PreviewScreen />;
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.bgPrimary }]}>
      {renderScreen()}

      {modal === 'menuHub' ? <MenuHubModal /> : null}
      {modal === 'tableSetup' ? <TableSetupModal /> : null}
      {modal === 'profile' ? <ProfileModal /> : null}
      {modal === 'outOfChips' ? <OutOfChipsModal /> : null}
      {modal === 'rebuy' ? <RebuyTopUpModal /> : null}
      {modal === 'tournamentPodium' ? <TournamentPodiumModal /> : null}
      {modal === 'syncConflict' ? <SyncConflictModal /> : null}

      {toastMessage ? (
        <View
          pointerEvents="none"
          style={[
            styles.toast,
            {
              backgroundColor: theme.bgElevated,
              borderColor: theme.borderSubtle,
            },
          ]}
        >
          <Text style={[TYPOGRAPHY.caption, { color: theme.textPrimary }]}>{toastMessage}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  toast: {
    position: 'absolute',
    bottom: 96,
    alignSelf: 'center',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    borderRadius: RADII.buttonRadius,
    borderWidth: 1,
  },
});
