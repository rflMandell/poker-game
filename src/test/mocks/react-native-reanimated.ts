import React from 'react';

const createAnimatedHost = (name: string) => {
  const Comp = React.forwardRef<unknown, Record<string, unknown>>((props, ref) =>
    React.createElement(name, { ...props, ref }, props.children as React.ReactNode),
  );
  Comp.displayName = `Animated.${name}`;
  return Comp;
};

export const Animated = {
  View: createAnimatedHost('View'),
  Text: createAnimatedHost('Text'),
  ScrollView: createAnimatedHost('ScrollView'),
  createAnimatedComponent: <T extends React.ComponentType<Record<string, unknown>>>(comp: T) =>
    comp,
};

export function useSharedValue<T>(initial: T) {
  const ref = React.useRef<{
    value: T;
    get: () => T;
    set: (next: T | ((prev: T) => T)) => void;
  } | null>(null);
  if (!ref.current) {
    let current = initial;
    ref.current = {
      get value() {
        return current;
      },
      set value(v: T) {
        current = v;
      },
      get: () => current,
      set: (next: T | ((prev: T) => T)) => {
        current = typeof next === 'function' ? (next as (prev: T) => T)(current) : next;
      },
    };
  }
  return ref.current;
}

export function useAnimatedStyle(updater: () => Record<string, unknown>) {
  return updater();
}

export function useAnimatedProps<T>(updater: () => T): T {
  return updater();
}

export function useReducedMotion(): boolean {
  return false;
}

export function withTiming<T>(
  toValue: T,
  _config?: unknown,
  callback?: (finished?: boolean) => void,
): T {
  if (callback) callback(true);
  return toValue;
}

export function withSpring<T>(
  toValue: T,
  _config?: unknown,
  callback?: (finished?: boolean) => void,
): T {
  if (callback) callback(true);
  return toValue;
}

export function withDelay<T>(_delayMs: number, animation: T): T {
  return animation;
}

export function withSequence<T>(...animations: T[]): T {
  return animations[animations.length - 1] as T;
}

export function cancelAnimation(_sv: unknown): void {
  // no-op
}

export function runOnJS<T extends (...args: unknown[]) => unknown>(fn: T): T {
  return fn;
}

export function runOnUI<T extends (...args: unknown[]) => unknown>(fn: T): T {
  return fn;
}

export function interpolate(
  value: number,
  input: readonly number[],
  output: readonly number[],
): number {
  const inMin = input[0] ?? 0;
  const inMax = input[input.length - 1] ?? 1;
  const outMin = output[0] ?? 0;
  const outMax = output[output.length - 1] ?? 1;
  if (inMax === inMin) return outMin;
  const t = Math.max(0, Math.min(1, (value - inMin) / (inMax - inMin)));
  return outMin + t * (outMax - outMin);
}

export const Extrapolation = {
  CLAMP: 'clamp',
  EXTEND: 'extend',
  IDENTITY: 'identity',
} as const;

export const ReduceMotion = {
  System: 'system',
  Always: 'always',
  Never: 'never',
} as const;

export const Easing = {
  linear: (t: number) => t,
  out: (fn: (t: number) => number) => fn,
  in: (fn: (t: number) => number) => fn,
  inOut: (fn: (t: number) => number) => fn,
  cubic: (t: number) => t * t * t,
  bezier: () => (t: number) => t,
};

export default Animated;
