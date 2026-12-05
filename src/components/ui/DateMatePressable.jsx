import { forwardRef } from 'react';
import { Pressable as NativePressable } from 'react-native';

export const DateMatePressable = forwardRef(function DateMatePressable({ style, ...props }, ref) {
  return <NativePressable
    {...props}
    ref={ref}
    style={(state) => [
      typeof style === 'function' ? style(state) : style,
      state.pressed && !props.disabled ? { opacity: 0.85 } : null,
    ]}
  />;
});
