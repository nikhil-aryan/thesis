import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Colors, Radii, Typography } from '../theme/tokens';
import type { FactFlag, FitStatus } from '../types/domain';
import { getFitStatusLabel } from '../utils/pdfValidation';

interface FitBadgeProps {
  status: FitStatus;
}

export const FitStatusBadge: React.FC<FitBadgeProps> = ({ status }) => {
  const palette =
    status === 'matches'
      ? { bg: Colors.matchesBg, border: Colors.matchesBorder, text: Colors.matchesText }
      : status === 'outside_focus'
      ? { bg: Colors.outsideBg, border: Colors.outsideBorder, text: Colors.outsideText }
      : { bg: Colors.unclearBg, border: Colors.unclearBorder, text: Colors.unclearText };

  return (
    <View
      style={[
        styles.badge,
        { backgroundColor: palette.bg, borderColor: palette.border },
      ]}
      accessibilityRole="text"
    >
      <Text style={[styles.badgeText, { color: palette.text }]}>
        {getFitStatusLabel(status)}
      </Text>
    </View>
  );
};

interface JobBadgeProps {
  status: 'processing' | 'ready' | 'failed';
}

export const ReviewStatusBadge: React.FC<JobBadgeProps> = ({ status }) => {
  const config =
    status === 'ready'
      ? {
          label: 'Ready',
          bg: Colors.matchesBg,
          border: Colors.matchesBorder,
          text: Colors.matchesText,
        }
      : status === 'failed'
      ? {
          label: 'Failed',
          bg: Colors.dangerBg,
          border: Colors.dangerBorder,
          text: Colors.dangerText,
        }
      : {
          label: 'Processing',
          bg: Colors.unclearBg,
          border: Colors.unclearBorder,
          text: Colors.unclearText,
        };

  return (
    <View
      style={[
        styles.badge,
        { backgroundColor: config.bg, borderColor: config.border },
      ]}
    >
      <Text style={[styles.badgeText, { color: config.text }]}>{config.label}</Text>
    </View>
  );
};

interface FactFlagBadgeProps {
  flag: FactFlag;
}

export const FactFlagBadge: React.FC<FactFlagBadgeProps> = ({ flag }) => {
  if (flag === 'none') return null;

  const labelMap: Record<Exclude<FactFlag, 'none'>, string> = {
    missing: 'Missing info',
    unreadable: 'Unreadable',
    conflicting: 'Conflicting',
    visual_only: 'Visual-only — verify',
  };

  const isWarning = flag === 'conflicting' || flag === 'unreadable';

  return (
    <View
      style={[
        styles.badge,
        {
          backgroundColor: isWarning ? Colors.outsideBg : Colors.unclearBg,
          borderColor: isWarning ? Colors.outsideBorder : Colors.unclearBorder,
        },
      ]}
    >
      <Text
        style={[
          styles.badgeText,
          { color: isWarning ? Colors.outsideText : Colors.unclearText },
        ]}
      >
        {labelMap[flag]}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  badge: {
    borderRadius: Radii.badge,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
    alignSelf: 'flex-start',
  },
  badgeText: {
    fontFamily: Typography.bodyFont,
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
  },
});
