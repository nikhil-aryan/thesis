import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Menu, X } from 'lucide-react';
import { Colors, Radii, TouchTarget, Typography } from '../theme/tokens';
import type { AppRoute, UserProfile } from '../types/domain';
import { getInitials } from '../utils/pdfValidation';
import { BrandLogo } from './BrandLogo';

interface TopNavBarProps {
  currentRoute: AppRoute;
  profile: UserProfile;
  onNavigate: (route: AppRoute) => void;
}

const NAV_ITEMS: { label: string; route: AppRoute }[] = [
  { label: 'Workspace', route: { name: 'workspace' } },
  { label: 'Thesis', route: { name: 'thesis' } },
  { label: 'Upload', route: { name: 'upload' } },
  { label: 'Data & Deletion', route: { name: 'data' } },
];

export const TopNavBar: React.FC<TopNavBarProps> = ({
  currentRoute,
  profile,
  onNavigate,
}) => {
  const { width } = useWindowDimensions();
  const isMobile = width < 600;
  const [menuOpen, setMenuOpen] = useState(false);

  const initials = getInitials(profile.displayName || profile.email);
  const profileLabel = profile.displayName?.trim() || 'Profile';

  const isRouteActive = (target: AppRoute): boolean => {
    if (currentRoute.name === target.name) return true;
    if (currentRoute.name === 'review' && target.name === 'workspace') return true;
    return false;
  };

  const handlePress = (route: AppRoute) => {
    setMenuOpen(false);
    onNavigate(route);
  };

  return (
    <View style={styles.headerWrapper}>
      <View style={styles.headerInner}>
        {/* Zone 1: Brand logo + wordmark */}
        <Pressable
          onPress={() => handlePress({ name: 'workspace' })}
          style={styles.brandButton}
          accessibilityRole="button"
          accessibilityLabel="Thesis Workspace"
        >
          <BrandLogo size={32} />
          <Text style={styles.brandWordmark} numberOfLines={1}>
            Thesis
          </Text>
        </Pressable>

        {/* Zone 2: 4 single-line nav links on >= 600px */}
        {!isMobile && (
          <View style={styles.navLinksRow}>
            {NAV_ITEMS.map((item) => {
              const active = isRouteActive(item.route);
              return (
                <Pressable
                  key={item.label}
                  onPress={() => handlePress(item.route)}
                  style={[styles.navLinkButton, active && styles.navLinkButtonActive]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                >
                  <Text
                    style={[styles.navLinkText, active && styles.navLinkTextActive]}
                    numberOfLines={1}
                  >
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}

        {/* Zone 3: Single Profile action (>= 600px) or Menu + Profile (< 600px) */}
        <View style={styles.rightZone}>
          {!isMobile ? (
            <Pressable
              onPress={() => handlePress({ name: 'profile' })}
              style={[
                styles.profileButton,
                currentRoute.name === 'profile' && styles.profileButtonActive,
              ]}
              accessibilityRole="button"
              accessibilityLabel={`Open profile for ${profileLabel}`}
            >
              <View style={styles.initialsCircle}>
                <Text style={styles.initialsText}>{initials}</Text>
              </View>
              <Text style={styles.profileButtonText} numberOfLines={1}>
                {profileLabel}
              </Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={() => setMenuOpen(true)}
              style={styles.mobileMenuButton}
              accessibilityRole="button"
              accessibilityLabel="Open navigation menu"
            >
              <Menu size={20} color={Colors.primary} />
              <Text style={styles.mobileMenuLabel}>Menu</Text>
            </Pressable>
          )}
        </View>
      </View>

      {/* Accessible mobile navigation drawer (< 600px) */}
      <Modal
        visible={menuOpen && isMobile}
        transparent
        animationType="fade"
        onRequestClose={() => setMenuOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.mobileDrawer}>
            <View style={styles.drawerHeader}>
              <View style={styles.drawerBrandRow}>
                <BrandLogo size={28} />
                <Text style={styles.brandWordmark}>Thesis</Text>
              </View>
              <Pressable
                onPress={() => setMenuOpen(false)}
                style={styles.closeButton}
                accessibilityRole="button"
                accessibilityLabel="Close navigation menu"
              >
                <X size={20} color={Colors.primary} />
              </Pressable>
            </View>

            <View style={styles.drawerList}>
              {NAV_ITEMS.map((item) => {
                const active = isRouteActive(item.route);
                return (
                  <Pressable
                    key={item.label}
                    onPress={() => handlePress(item.route)}
                    style={[styles.drawerItem, active && styles.drawerItemActive]}
                    accessibilityRole="button"
                  >
                    <Text
                      style={[
                        styles.drawerItemText,
                        active && styles.drawerItemTextActive,
                      ]}
                    >
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}

              <View style={styles.drawerDivider} />

              <Pressable
                onPress={() => handlePress({ name: 'profile' })}
                style={[
                  styles.drawerItem,
                  currentRoute.name === 'profile' && styles.drawerItemActive,
                ]}
                accessibilityRole="button"
              >
                <Text
                  style={[
                    styles.drawerItemText,
                    currentRoute.name === 'profile' && styles.drawerItemTextActive,
                  ]}
                >
                  Profile ({profileLabel})
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  headerWrapper: {
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    width: '100%',
  },
  headerInner: {
    maxWidth: 1320,
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: 20,
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 24,
  },
  brandButton: {
    minHeight: TouchTarget.minHeight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexShrink: 0,
  },
  drawerBrandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandWordmark: {
    fontFamily: Typography.headingFont,
    fontSize: 26,
    fontWeight: '600',
    color: Colors.primary,
    letterSpacing: -0.3,
  },
  navLinksRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 24,
    flexShrink: 1,
  },
  navLinkButton: {
    minHeight: TouchTarget.minHeight,
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  navLinkButtonActive: {
    borderBottomColor: Colors.primary,
  },
  navLinkText: {
    fontFamily: Typography.bodyFont,
    fontSize: 15,
    fontWeight: '500',
    color: Colors.textSecondary,
  },
  navLinkTextActive: {
    color: Colors.primary,
    fontWeight: '700',
  },
  rightZone: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
  },
  profileButton: {
    minHeight: TouchTarget.minHeight,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radii.control,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.canvas,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    maxWidth: 200,
  },
  profileButtonActive: {
    borderColor: Colors.primary,
    backgroundColor: Colors.surfaceMuted,
  },
  initialsCircle: {
    width: 26,
    height: 26,
    borderRadius: Radii.badge,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initialsText: {
    fontFamily: Typography.bodyFont,
    fontSize: 11,
    fontWeight: '700',
    color: Colors.primaryText,
  },
  profileButtonText: {
    fontFamily: Typography.bodyFont,
    fontSize: 14,
    fontWeight: '600',
    color: Colors.primary,
    flexShrink: 1,
  },
  mobileMenuButton: {
    minHeight: TouchTarget.minHeight,
    minWidth: TouchTarget.minWidth,
    paddingHorizontal: 12,
    borderRadius: Radii.control,
    borderWidth: 1,
    borderColor: Colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.canvas,
  },
  mobileMenuLabel: {
    fontFamily: Typography.bodyFont,
    fontSize: 14,
    fontWeight: '600',
    color: Colors.primary,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(16, 35, 26, 0.45)',
    justifyContent: 'flex-start',
  },
  mobileDrawer: {
    backgroundColor: Colors.surface,
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  drawerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  closeButton: {
    minHeight: TouchTarget.minHeight,
    minWidth: TouchTarget.minWidth,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radii.control,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  drawerList: {
    gap: 6,
  },
  drawerItem: {
    minHeight: TouchTarget.minHeight,
    paddingHorizontal: 12,
    borderRadius: Radii.control,
    justifyContent: 'center',
  },
  drawerItemActive: {
    backgroundColor: Colors.surfaceMuted,
  },
  drawerItemText: {
    fontFamily: Typography.bodyFont,
    fontSize: 16,
    fontWeight: '500',
    color: Colors.textSecondary,
  },
  drawerItemTextActive: {
    color: Colors.primary,
    fontWeight: '700',
  },
  drawerDivider: {
    height: 1,
    backgroundColor: Colors.border,
    marginVertical: 8,
  },
});
