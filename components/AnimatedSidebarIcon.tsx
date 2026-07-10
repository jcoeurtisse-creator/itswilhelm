import React from 'react';
import { View, StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, withTiming, Easing } from 'react-native-reanimated';

export const AnimatedSidebarIcon = ({ isOpen }: { isOpen: boolean }) => {
  const lineStyle = useAnimatedStyle(() => {
    return {
      transform: [
        {
          // Crisp, direct sliding animation like a switch
          translateX: withTiming(isOpen ? 3.5 : 7.75, {
            duration: 200,
            easing: Easing.out(Easing.quad),
          }),
        },
      ],
    };
  });

  return (
    <View style={styles.sidebarIconBox}>
      <Animated.View style={[styles.sidebarIconLine, lineStyle]} />
    </View>
  );
};

const styles = StyleSheet.create({
  sidebarIconBox: {
    width: 20,
    height: 20,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    borderRadius: 5,
    overflow: 'hidden',
  },
  sidebarIconLine: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 1.5,
    backgroundColor: '#FFFFFF',
  },
});
