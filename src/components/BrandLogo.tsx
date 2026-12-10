import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Colors, Radii } from '../theme/tokens';

interface BrandLogoProps {
  size?: number;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ size = 32 }) => {
  if (Platform.OS === 'web') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        style={{ display: 'block', flexShrink: 0 }}
      >
        <rect x="2" y="2" width="60" height="60" rx="14" fill="#10231A" />
        <rect x="4" y="4" width="56" height="56" rx="12" stroke="#244233" strokeWidth="1.5" />
        <path
          d="M16 14 H48 V23 H44.5 V19.5 H35.5 V41.5 H40 V45.5 H24 V41.5 H28.5 V19.5 H19.5 V23 H16 Z"
          fill="#F4F2E9"
        />
        <rect x="24" y="48.5" width="16" height="2.5" rx="1.25" fill="#A9CBB6" />
      </svg>
    );
  }

  return (
    <View
      style={[
        styles.nativeFallback,
        { width: size, height: size, borderRadius: Math.round(size * 0.22) || Radii.control },
      ]}
    />
  );
};

const styles = StyleSheet.create({
  nativeFallback: {
    backgroundColor: Colors.primary,
    borderWidth: 1,
    borderColor: Colors.primaryHover,
  },
});
