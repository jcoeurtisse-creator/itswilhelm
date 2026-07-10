import React, { useEffect } from 'react';
import { StyleSheet, View, Animated, Easing } from 'react-native';

interface CircleLoadingIndicatorProps {
  dotSpacing?: number;
  dotColor?: string;
  duration?: number;
  style?: any;
}

export function CircleLoadingIndicator({ 
  dotSpacing = 8, 
  dotColor = '#000', 
  duration = 600,
  style 
}: CircleLoadingIndicatorProps) {
  const animations = [
    new Animated.Value(0),
    new Animated.Value(0),
    new Animated.Value(0),
  ];

  useEffect(() => {
    const createAnimation = (anim: Animated.Value, delay: number) => {
      return Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(anim, {
            toValue: 1,
            duration: duration,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(anim, {
            toValue: 0,
            duration: duration,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ])
      );
    };

    const anims = animations.map((anim, i) => createAnimation(anim, i * 200));
    anims.forEach(anim => anim.start());

    return () => anims.forEach(anim => anim.stop());
  }, []);

  return (
    <View style={[styles.container, style]}>
      {animations.map((anim, i) => (
        <Animated.View
          key={i}
          style={[
            styles.dot,
            {
              backgroundColor: dotColor,
              marginHorizontal: dotSpacing / 2,
              transform: [
                {
                  translateY: anim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, -10],
                  }),
                },
              ],
              opacity: anim.interpolate({
                inputRange: [0, 1],
                outputRange: [0.3, 1],
              }),
            },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    height: 40,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
});
