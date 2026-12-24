import React from 'react';

const makeSvg = (name: string) => {
  const Comp = (props: Record<string, unknown>) =>
    React.createElement(name, props, props.children as React.ReactNode);
  Comp.displayName = name;
  return Comp;
};

export const Svg = makeSvg('Svg');
export const Circle = makeSvg('Circle');
export const Rect = makeSvg('Rect');
export const Path = makeSvg('Path');
export const Line = makeSvg('Line');
export const G = makeSvg('G');
export const Defs = makeSvg('Defs');
export const LinearGradient = makeSvg('LinearGradient');
export const Stop = makeSvg('Stop');

export default Svg;
