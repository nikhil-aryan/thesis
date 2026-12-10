import { Platform } from 'react-native';

/**
 * Group-agreed visual system tokens from DESIGN.md.
 * Canvas: #F4F2E9 ivory | Task surfaces: #FFFEF9 | Primary: #10231A forest green.
 */
export const Colors = {
  canvas: '#F4F2E9',
  surface: '#FFFEF9',
  surfaceMuted: '#ECE9DC',
  surfaceRecessed: '#E5E1D2',
  border: '#D5D0BE',
  borderStrong: '#B7B19B',
  primary: '#10231A',
  primaryHover: '#1B382A',
  primaryText: '#F4F2E9',
  textPrimary: '#10231A',
  // Darkened #5F6B5F for WCAG AA >= 4.5:1 contrast on #F4F2E9 and #FFFEF9
  textSecondary: '#475247',
  textMuted: '#576257',
  // Semantic statuses — always paired with explicit wording in UI
  matchesBg: '#E4EFE8',
  matchesBorder: '#A9CBB6',
  matchesText: '#144D2F',
  unclearBg: '#FAF0DA',
  unclearBorder: '#DFC080',
  unclearText: '#754900',
  outsideBg: '#F4E7E1',
  outsideBorder: '#D5B5A7',
  outsideText: '#693420',
  dangerBg: '#F8E6E4',
  dangerBorder: '#D9A7A2',
  dangerText: '#7A1F18',
  white: '#FFFFFF',
} as const;

export const Radii = {
  badge: 2,
  control: 4,
  panel: 8,
} as const;

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

export const TouchTarget = {
  minHeight: 44,
  minWidth: 44,
} as const;

export const Typography = {
  headingFont: Platform.select({
    web: '"EB Garamond", Georgia, serif',
    ios: 'Georgia',
    android: 'serif',
    default: 'serif',
  }),
  bodyFont: Platform.select({
    web: '"DM Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    ios: 'System',
    android: 'sans-serif',
    default: 'sans-serif',
  }),
  monoFont: Platform.select({
    web: '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace',
    ios: 'Menlo',
    android: 'monospace',
    default: 'monospace',
  }),
} as const;

export const STAGE_OPTIONS = [
  'Any',
  'Pre-Seed',
  'Seed',
  'Series A',
  'Series B+',
] as const;

export const SECTOR_OPTIONS = [
  'Any',
  'B2B Enterprise Software',
  'Developer Infrastructure',
  'Climate & Energy',
  'Digital Health',
  'Fintech',
  'Industrial & Robotics',
] as const;

export const GEOGRAPHY_OPTIONS = [
  'Any',
  'Europe (EU & UK)',
  'DACH',
  'Nordics',
  'Spain & Iberia',
  'United States',
] as const;
