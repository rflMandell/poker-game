import React from 'react';

export interface EdgeInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

const DEFAULT_INSETS: EdgeInsets = { top: 44, right: 0, bottom: 34, left: 0 };

export const SafeAreaProvider = ({ children }: { children?: React.ReactNode }) =>
  React.createElement(React.Fragment, null, children);

export const SafeAreaView = ({
  children,
  style,
}: {
  children?: React.ReactNode;
  style?: unknown;
}) => React.createElement('SafeAreaView', { style }, children);

export function useSafeAreaInsets(): EdgeInsets {
  return DEFAULT_INSETS;
}

export default { SafeAreaProvider, SafeAreaView, useSafeAreaInsets };
