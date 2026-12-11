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
import { Bell, Check } from 'lucide-react';
import { Colors, Radii, TouchTarget, Typography } from '../theme/tokens';
import type { UserProfile } from '../types/domain';
import { getInitials } from '../utils/pdfValidation';
import {
  fetchAutomations,
  runReminderAutomationNow,
  saveAutomationConfig,
  updateProfile,
} from '../services/api';

const REMINDER_DAYS_OPTIONS = [
  { days: 3, label: '3 days' },
  { days: 7, label: '7 days' },
  { days: 14, label: '14 days' },
  { days: 30, label: '30 days' },
] as const;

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

  const [remindersLoading, setRemindersLoading] = useState(true);
  const [savedReminderSnap, setSavedReminderSnap] = useState({
    notifyOnAnalysis: true,
    staleReminderEnabled: true,
    reminderDays: 7,
  });
  const [notifyOnAnalysis, setNotifyOnAnalysis] = useState(true);
  const [staleReminderEnabled, setStaleReminderEnabled] = useState(true);
  const [reminderDays, setReminderDays] = useState(7);
  const [savingReminders, setSavingReminders] = useState(false);
  const [sendingDigest, setSendingDigest] = useState(false);
  const [reminderError, setReminderError] = useState<string | null>(null);
  const [reminderSuccess, setReminderSuccess] = useState<string | null>(null);

  useEffect(() => {
    setDisplayName(profile.displayName);
    setFundName(profile.fundName);
    setJobTitle(profile.jobTitle);
  }, [profile]);

  useEffect(() => {
    let cancelled = false;
    async function loadReminders() {
      try {
        const data = await fetchAutomations();
        if (cancelled) return;
        const snap = {
          notifyOnAnalysis: data.config.notifyOnAnalysis,
          staleReminderEnabled: data.config.staleReminderEnabled,
          reminderDays: [3, 7, 14, 30].includes(data.config.reminderDays)
            ? data.config.reminderDays
            : 7,
        };
        setSavedReminderSnap(snap);
        setNotifyOnAnalysis(snap.notifyOnAnalysis);
        setStaleReminderEnabled(snap.staleReminderEnabled);
        setReminderDays(snap.reminderDays);
      } catch {
        // Keep defaults if unable to fetch
      } finally {
        if (!cancelled) setRemindersLoading(false);
      }
    }
    void loadReminders();
    return () => {
      cancelled = true;
    };
  }, []);

  const isProfileDirty =
    displayName !== profile.displayName ||
    fundName !== profile.fundName ||
    jobTitle !== profile.jobTitle;

  const isRemindersDirty =
    notifyOnAnalysis !== savedReminderSnap.notifyOnAnalysis ||
    staleReminderEnabled !== savedReminderSnap.staleReminderEnabled ||
    reminderDays !== savedReminderSnap.reminderDays;

  const isDirty = isProfileDirty || isRemindersDirty;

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

  const handleSaveReminders = async () => {
    setSavingReminders(true);
    setReminderError(null);
    setReminderSuccess(null);
    try {
      const res = await saveAutomationConfig({
        notifyOnAnalysis,
        staleReminderEnabled,
        reminderDays,
      });
      setSavedReminderSnap({
        notifyOnAnalysis: res.config.notifyOnAnalysis,
        staleReminderEnabled: res.config.staleReminderEnabled,
        reminderDays: res.config.reminderDays,
      });
      setReminderSuccess('Reminder preferences saved.');
    } catch (err) {
      setReminderError(
        err instanceof Error ? err.message : 'Unable to save reminder preferences.'
      );
    } finally {
      setSavingReminders(false);
    }
  };

  const handleSendDigestNow = async () => {
    setSendingDigest(true);
    setReminderError(null);
    setReminderSuccess(null);
    try {
      if (isRemindersDirty) {
        const saved = await saveAutomationConfig({
          notifyOnAnalysis,
          staleReminderEnabled,
          reminderDays,
        });
        setSavedReminderSnap({
          notifyOnAnalysis: saved.config.notifyOnAnalysis,
          staleReminderEnabled: saved.config.staleReminderEnabled,
          reminderDays: saved.config.reminderDays,
        });
      }
      const res = await runReminderAutomationNow();
      if (res.run.status === 'failed') {
        setReminderError(res.run.errorMessage || res.run.summary);
      } else {
        setReminderSuccess(res.run.summary);
      }
    } catch (err) {
      setReminderError(
        err instanceof Error ? err.message : 'Unable to send reminder digest.'
      );
    } finally {
      setSendingDigest(false);
    }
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
              disabled={!isProfileDirty || saving}
              style={[
                styles.secondaryButton,
                (!isProfileDirty || saving) && styles.buttonDisabled,
              ]}
              accessibilityRole="button"
            >
              <Text style={styles.secondaryButtonText}>Cancel</Text>
            </Pressable>

            {profile.displayName.trim() && !isProfileDirty ? (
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

        {/* Deal Reminders */}
        <View style={styles.card}>
          <View style={styles.reminderHeader}>
            <Bell size={18} color={Colors.primary} />
            <Text style={styles.sectionTitle}>Deal Reminders</Text>
          </View>
          <Text style={styles.reminderSubtitle}>
            Stay ahead of stalled deals, unanswered founder questions, and unreviewed workspaces.
          </Text>

          {remindersLoading ? (
            <ActivityIndicator size="small" color={Colors.primary} />
          ) : (
            <>
              <Pressable
                onPress={() => {
                  setNotifyOnAnalysis((v) => !v);
                  setReminderSuccess(null);
                }}
                style={styles.toggleRow}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: notifyOnAnalysis }}
              >
                <View style={[styles.checkboxBox, notifyOnAnalysis && styles.checkboxBoxChecked]}>
                  {notifyOnAnalysis ? <Check size={14} color={Colors.primaryText} /> : null}
                </View>
                <View style={styles.toggleTextBlock}>
                  <Text style={styles.toggleTitle}>New deck triage alerts</Text>
                  <Text style={styles.toggleBody}>
                    Automatically dispatch a deal brief summary whenever a pitch deck finishes screening.
                  </Text>
                </View>
              </Pressable>

              <Pressable
                onPress={() => {
                  setStaleReminderEnabled((v) => !v);
                  setReminderSuccess(null);
                }}
                style={styles.toggleRow}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: staleReminderEnabled }}
              >
                <View
                  style={[styles.checkboxBox, staleReminderEnabled && styles.checkboxBoxChecked]}
                >
                  {staleReminderEnabled ? <Check size={14} color={Colors.primaryText} /> : null}
                </View>
                <View style={styles.toggleTextBlock}>
                  <Text style={styles.toggleTitle}>Scheduled follow-up & inactivity reminders</Text>
                  <Text style={styles.toggleBody}>
                    Send a daily reminder when ready deals still have open diligence questions or sit unreviewed.
                  </Text>
                </View>
              </Pressable>

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Remind after inactivity of</Text>
                <View style={styles.cadenceRow}>
                  {REMINDER_DAYS_OPTIONS.map((opt) => {
                    const active = reminderDays === opt.days;
                    return (
                      <Pressable
                        key={opt.days}
                        onPress={() => {
                          setReminderDays(opt.days);
                          setReminderSuccess(null);
                        }}
                        style={[styles.cadenceChip, active && styles.cadenceChipActive]}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                      >
                        <Text
                          style={[
                            styles.cadenceChipText,
                            active && styles.cadenceChipTextActive,
                          ]}
                        >
                          {opt.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {reminderError ? (
                <View style={styles.errorBox}>
                  <Text style={styles.errorText}>{reminderError}</Text>
                </View>
              ) : null}

              {reminderSuccess ? (
                <View style={styles.successBox}>
                  <Text style={styles.successText}>{reminderSuccess}</Text>
                </View>
              ) : null}

              <View style={styles.actionsRow}>
                <Pressable
                  onPress={() => void handleSaveReminders()}
                  disabled={savingReminders || !isRemindersDirty}
                  style={[
                    styles.primaryButton,
                    (savingReminders || !isRemindersDirty) && styles.buttonDisabled,
                  ]}
                  accessibilityRole="button"
                >
                  {savingReminders ? (
                    <ActivityIndicator size="small" color={Colors.primaryText} />
                  ) : (
                    <Text style={styles.primaryButtonText}>Save Reminders</Text>
                  )}
                </Pressable>

                <Pressable
                  onPress={() => void handleSendDigestNow()}
                  disabled={sendingDigest || savingReminders}
                  style={[
                    styles.secondaryButton,
                    (sendingDigest || savingReminders) && styles.buttonDisabled,
                  ]}
                  accessibilityRole="button"
                >
                  {sendingDigest ? (
                    <ActivityIndicator size="small" color={Colors.primary} />
                  ) : (
                    <Text style={styles.secondaryButtonText}>Send Reminder Digest Now</Text>
                  )}
                </Pressable>
              </View>
            </>
          )}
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
  reminderHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitle: {
    fontFamily: Typography.headingFont,
    fontSize: 22,
    fontWeight: '600',
    color: Colors.primary,
  },
  reminderSubtitle: {
    fontFamily: Typography.bodyFont,
    fontSize: 14,
    lineHeight: 20,
    color: Colors.textSecondary,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 4,
  },
  checkboxBox: {
    width: 22,
    height: 22,
    borderRadius: Radii.control,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.canvas,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  checkboxBoxChecked: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  toggleTextBlock: {
    flex: 1,
    gap: 2,
  },
  toggleTitle: {
    fontFamily: Typography.bodyFont,
    fontSize: 14,
    fontWeight: '700',
    color: Colors.primary,
  },
  toggleBody: {
    fontFamily: Typography.bodyFont,
    fontSize: 13,
    lineHeight: 19,
    color: Colors.textSecondary,
  },
  cadenceRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  cadenceChip: {
    minHeight: TouchTarget.minHeight,
    paddingHorizontal: 14,
    borderRadius: Radii.control,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.canvas,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cadenceChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  cadenceChipText: {
    fontFamily: Typography.bodyFont,
    fontSize: 14,
    fontWeight: '600',
    color: Colors.primary,
  },
  cadenceChipTextActive: {
    color: Colors.primaryText,
  },
});
