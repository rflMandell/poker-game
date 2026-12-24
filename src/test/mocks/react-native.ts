import React from 'react';

export type ViewStyle = Record<string, unknown>;
export type TextStyle = Record<string, unknown>;
export type StyleProp<T> = T | T[] | false | null | undefined;

export interface LayoutChangeEvent {
  nativeEvent: { layout: { x: number; y: number; width: number; height: number } };
}

export interface AccessibilityInfoStatic {
  isReduceMotionEnabled: () => Promise<boolean>;
  addEventListener: (
    eventName: string,
    handler: (enabled: boolean) => void,
  ) => { remove: () => void };
}

const createHost = (name: string) => {
  const Comp = React.forwardRef<unknown, Record<string, unknown>>((props, ref) =>
    React.createElement(name, { ...props, ref }, props.children as React.ReactNode),
  );
  Comp.displayName = name;
  return Comp;
};

export const View = createHost('View');
export const Text = createHost('Text');
export const Pressable = createHost('Pressable');
export const TouchableOpacity = createHost('TouchableOpacity');
export const ScrollView = createHost('ScrollView');
export const TextInput = createHost('TextInput');
export const Switch = createHost('Switch');
export const Modal = createHost('Modal');
export const ActivityIndicator = createHost('ActivityIndicator');
export const KeyboardAvoidingView = createHost('KeyboardAvoidingView');
export const SafeAreaView = createHost('SafeAreaView');

export const StyleSheet = {
  create<T extends Record<string, unknown>>(styles: T): T {
    return styles;
  },
  flatten<T>(style: StyleProp<T>): T {
    if (Array.isArray(style)) {
      return Object.assign({}, ...style.filter(Boolean)) as T;
    }
    return (style ?? {}) as T;
  },
  hairlineWidth: 1,
  absoluteFillObject: {
    position: 'absolute' as const,
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
  },
  absoluteFill: {
    position: 'absolute' as const,
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
  },
};

export const Platform = {
  OS: 'ios' as 'ios' | 'android' | 'web',
  select<T>(specifics: { ios?: T; android?: T; default?: T }): T | undefined {
    return specifics.ios ?? specifics.default;
  },
};

let mockWindow = { width: 390, height: 844, scale: 3, fontScale: 1 };

export function __setMockWindowDimensions(width: number, height: number): void {
  mockWindow = { ...mockWindow, width, height };
}

export function useWindowDimensions() {
  return mockWindow;
}

export const Dimensions = {
  get: () => mockWindow,
  addEventListener: () => ({ remove: () => undefined }),
};

export const AccessibilityInfo: AccessibilityInfoStatic = {
  isReduceMotionEnabled: async () => false,
  addEventListener: () => ({ remove: () => undefined }),
};

export const Alert = {
  alert: () => undefined,
};

export const AppState = {
  currentState: 'active' as const,
  addEventListener: () => ({ remove: () => undefined }),
};

export default {
  View,
  Text,
  Pressable,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Switch,
  Modal,
  StyleSheet,
  Platform,
  Dimensions,
  AccessibilityInfo,
  Alert,
  AppState,
};
