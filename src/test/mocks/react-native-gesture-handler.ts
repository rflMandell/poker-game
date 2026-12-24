import React from 'react';

export const GestureHandlerRootView = ({
  children,
  style,
}: {
  children?: React.ReactNode;
  style?: unknown;
}) => React.createElement('GestureHandlerRootView', { style }, children);

export const GestureDetector = ({ children }: { gesture?: unknown; children?: React.ReactNode }) =>
  React.createElement(React.Fragment, null, children);

function createChainableGesture() {
  const g: Record<string, unknown> = {};
  const methods = [
    'onBegin',
    'onStart',
    'onUpdate',
    'onChange',
    'onEnd',
    'onFinalize',
    'minDistance',
    'activeOffsetX',
    'activeOffsetY',
    'failOffsetX',
    'failOffsetY',
    'enabled',
    'runOnJS',
    'hitSlop',
    'shouldCancelWhenOutside',
  ];
  for (const m of methods) {
    g[m] = () => g;
  }
  return g;
}

export const Gesture = {
  Pan: () => createChainableGesture(),
  Tap: () => createChainableGesture(),
  Simultaneous: (...gestures: unknown[]) => gestures,
  Race: (...gestures: unknown[]) => gestures,
};

export default { GestureHandlerRootView, GestureDetector, Gesture };
