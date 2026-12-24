export const Audio = {
  setAudioModeAsync: async () => undefined,
  Sound: {
    createAsync: async () => ({
      sound: {
        replayAsync: async () => undefined,
        playAsync: async () => undefined,
        stopAsync: async () => undefined,
        unloadAsync: async () => undefined,
        setVolumeAsync: async () => undefined,
        setPositionAsync: async () => undefined,
        setRateAsync: async () => undefined,
      },
      status: { isLoaded: true },
    }),
  },
};

export default { Audio };
