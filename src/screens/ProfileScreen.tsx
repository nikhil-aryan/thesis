import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Colors, Radii, TouchTarget, Typography } from '../theme/tokens';
import type { UserProfile } from '../types/domain';
import { getInitials } from '../utils/pdfValidation';
import { updateProfile } from '../services/api';

interface ProfileScreenProps {
  profile: UserProfile;
  isFirstSignIn?: boolean;
  onProfileSaved: (updated: UserProfile) => void;
  onContinueToWorkspace: () => void;
  onSignOut: () => void;
  onDirtyChange: (dirty: boolean) => void;
}

export const ProfileScreen: React.FC<ProfileScreenProps> = ({
  profile,
  isFirstSignIn,
  onProfileSaved,
  onContinueToWorkspace,
  onSignOut,
  onDirtyChange,
}) => {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [fundName, setFundName] = useState(profile.fundName);
  const [jobTitle, setJobTitle] = useState(profile.jobTitle);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    setDisplayName(profile.displayName);
    setFundName(profile.fundName);
    setJobTitle(profile.jobTitle);
  }, [profile]);

  const isDirty =
    displayName !== profile.displayName ||
    fundName !== profile.fundName ||
    jobTitle !== profile.jobTitle;

  useEffect(() => {
    onDirtyChange(isDirty);
  }, [isDirty, onDirtyChange]);

  const initials = getInitials(displayName || profile.email);

  const handleSave = async () => {
    if (!displayName.trim()) {
      setErrorMessage('Display name is required.');
      setSuccessMessage(null);
      return;
    }

    setSaving(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const updated = await updateProfile({
        displayName: displayName.trim(),
        fundName: fundName.trim(),
        jobTitle: jobTitle.trim(),
      });
      onProfileSaved(updated);
      setSuccessMessage('Profile saved. Your changes persist across sign-ins.');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to save profile.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    setDisplayName(profile.displayName);
    setFundName(profile.fundName);
    setJobTitle(profile.jobTitle);
    setErrorMessage(null);
    setSuccessMessage(null);
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.screenContent}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.container}>
        <View style={styles.headerBlock}>
          <Text style={styles.title}>Analyst Profile</Text>
          <Text style={styles.subtitle}>
            {isFirstSignIn
              ? 'Confirm your display details before opening your screening workspace.'
              : 'Manage your analyst identity used for saved review revisions and exported briefs.'}
          </Text>
        </View>

        <View style={styles.card}>
          {/* Identity Summary Header with Initials Badge (no avatar upload in v1) */}
          <View style={styles.identityRow}>
            <View style={styles.initialsSquare}>
              <Text style={styles.initialsText}>{initials}</Text>
            </View>
            <View style={styles.identityMeta}>
              <Text style={styles.identityName}>
                {displayName.trim() || 'Name required'}
              </Text>
              <Text style={styles.identityEmail}>{profile.email}</Text>
            </View>
          </View>

          <View style={styles.divider} />

          {/* Fields */}
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Display Name (Required)</Text>
            <TextInput
              value={displayName}
              onChangeText={(val) => {
                setDisplayName(val);
                setSuccessMessage(null);
              }}
              placeholder="e.g., Elena Martín"
              placeholderTextColor={Colors.textMuted}
              style={styles.input}
              accessibilityLabel="Display Name"
            />
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Verified Email (Read-only)</Text>
            <TextInput
              value={profile.email}
              editable={false}
              style={[styles.input, styles.inputReadonly]}
              accessibilityLabel="Verified Email"
            />
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Fund Name (Optional)</Text>
            <TextInput
              value={fundName}
              onChangeText={(val) => {
                setFundName(val);
                setSuccessMessage(null);
              }}
              placeholder="e.g., Horizon Seed Partners"
              placeholderTextColor={Colors.textMuted}
              style={styles.input}
              accessibilityLabel="Fund Name"
            />
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Job Title (Optional)</Text>
            <TextInput
              value={jobTitle}
              onChangeText={(val) => {
                setJobTitle(val);
                setSuccessMessage(null);
              }}
              placeholder="e.g., Investment Analyst"
              placeholderTextColor={Colors.textMuted}
              style={styles.input}
              accessibilityLabel="Job Title"
            />
          </View>

          {isDirty ? (
            <View style={styles.unsavedBanner}>
              <Text style={styles.unsavedText}>
                You have unsaved profile edits.
              </Text>
            </View>
          ) : null}

          {errorMessage ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{errorMessage}</Text>
            </View>
          ) : null}

          {successMessage ? (
            <View style={styles.successBox}>
              <Text style={styles.successText}>{successMessage}</Text>
            </View>
          ) : null}

          <View style={styles.actionsRow}>
            <Pressable
              onPress={() => void handleSave()}
              disabled={saving}
              style={[styles.primaryButton, saving && styles.buttonDisabled]}
              accessibilityRole="button"
            >
              {saving ? (
                <ActivityIndicator size="small" color={Colors.primaryText} />
              ) : (
                <Text style={styles.primaryButtonText}>Save Profile</Text>
              )}
            </Pressable>

            <Pressable
              onPress={handleCancel}
              disabled={!isDirty || saving}
              style={[
                styles.secondaryButton,
                (!isDirty || saving) && styles.buttonDisabled,
              ]}
              accessibilityRole="button"
            >
              <Text style={styles.secondaryButtonText}>Cancel</Text>
            </Pressable>

            {profile.displayName.trim() && !isDirty ? (
              <Pressable
                onPress={onContinueToWorkspace}
                style={styles.secondaryButton}
                accessibilityRole="button"
              >
                <Text style={styles.secondaryButtonText}>Open Workspace</Text>
              </Pressable>
            ) : null}
          </View>
        </View>

        {/* Sign out bar */}
        <View style={styles.signOutRow}>
          <Text style={styles.signOutHint}>
            Signing out immediately clears your session and blocks private routes.
          </Text>
          <Pressable
            onPress={onSignOut}
            style={styles.signOutButton}
            accessibilityRole="button"
          >
            <Text style={styles.signOutButtonText}>Sign Out</Text>
          </Pressable>
        </View>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.canvas,
  },
  screenContent: {
    padding: 20,
    paddingBottom: 48,
    alignItems: 'center',
  },
  container: {
    width: '100%',
    maxWidth: 680,
    gap: 20,
  },
  headerBlock: {
    gap: 6,
  },
  title: {
    fontFamily: Typography.headingFont,
    fontSize: 32,
    fontWeight: '600',
    color: Colors.primary,
  },
  subtitle: {
    fontFamily: Typography.bodyFont,
    fontSize: 15,
    lineHeight: 22,
    color: Colors.textSecondary,
  },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: Radii.panel,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 24,
    gap: 16,
  },
  identityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  initialsSquare: {
    width: 52,
    height: 52,
    borderRadius: Radii.control,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initialsText: {
    fontFamily: Typography.headingFont,
    fontSize: 22,
    fontWeight: '600',
    color: Colors.primaryText,
  },
  identityMeta: {
    flex: 1,
    gap: 2,
  },
  identityName: {
    fontFamily: Typography.headingFont,
    fontSize: 22,
    fontWeight: '600',
    color: Colors.primary,
  },
  identityEmail: {
    fontFamily: Typography.bodyFont,
    fontSize: 14,
    color: Colors.textSecondary,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.border,
  },
  fieldGroup: {
    gap: 6,
  },
  label: {
    fontFamily: Typography.bodyFont,
    fontSize: 14,
    fontWeight: '600',
    color: Colors.primary,
  },
  input: {
    minHeight: TouchTarget.minHeight,
    borderRadius: Radii.control,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.canvas,
    paddingHorizontal: 12,
    fontFamily: Typography.bodyFont,
    fontSize: 15,
    color: Colors.primary,
  },
  inputReadonly: {
    backgroundColor: Colors.surfaceMuted,
    color: Colors.textSecondary,
  },
  unsavedBanner: {
    backgroundColor: Colors.unclearBg,
    borderWidth: 1,
    borderColor: Colors.unclearBorder,
    borderRadius: Radii.control,
    padding: 10,
  },
  unsavedText: {
    fontFamily: Typography.bodyFont,
    fontSize: 14,
    fontWeight: '500',
    color: Colors.unclearText,
  },
  errorBox: {
    backgroundColor: Colors.dangerBg,
    borderWidth: 1,
    borderColor: Colors.dangerBorder,
    borderRadius: Radii.control,
    padding: 12,
  },
  errorText: {
    fontFamily: Typography.bodyFont,
    fontSize: 14,
    color: Colors.dangerText,
  },
  successBox: {
    backgroundColor: Colors.matchesBg,
    borderWidth: 1,
    borderColor: Colors.matchesBorder,
    borderRadius: Radii.control,
    padding: 12,
  },
  successText: {
    fontFamily: Typography.bodyFont,
    fontSize: 14,
    fontWeight: '600',
    color: Colors.matchesText,
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 4,
  },
  primaryButton: {
    minHeight: TouchTarget.minHeight,
    borderRadius: Radii.control,
    backgroundColor: Colors.primary,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: {
    fontFamily: Typography.bodyFont,
    fontSize: 15,
    fontWeight: '600',
    color: Colors.primaryText,
  },
  secondaryButton: {
    minHeight: TouchTarget.minHeight,
    borderRadius: Radii.control,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.surface,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: {
    fontFamily: Typography.bodyFont,
    fontSize: 15,
    fontWeight: '600',
    color: Colors.primary,
  },
  buttonDisabled: {
    opacity: 0.45,
  },
  signOutRow: {
    backgroundColor: Colors.surface,
    borderRadius: Radii.panel,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 18,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  signOutHint: {
    fontFamily: Typography.bodyFont,
    fontSize: 14,
    color: Colors.textSecondary,
    flex: 1,
    minWidth: 220,
  },
  signOutButton: {
    minHeight: TouchTarget.minHeight,
    borderRadius: Radii.control,
    borderWidth: 1,
    borderColor: Colors.dangerBorder,
    backgroundColor: Colors.dangerBg,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signOutButtonText: {
    fontFamily: Typography.bodyFont,
    fontSize: 14,
    fontWeight: '600',
    color: Colors.dangerText,
  },
});
