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
import {
  claimInitialPasscode,
  fetchAccessStatus,
  unlockWithPasscode,
} from '../services/api';
import { BrandLogo } from '../components/BrandLogo';

interface SignInScreenProps {
  returnTo?: string;
  onAuthenticated: (result: {
    sessionToken: string;
    user: UserProfile;
    isFirstSignIn: boolean;
    returnTo?: string;
  }) => void;
}

export const SignInScreen: React.FC<SignInScreenProps> = ({
  returnTo,
  onAuthenticated,
}) => {
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [requiresSetup, setRequiresSetup] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function loadStatus() {
      try {
        const status = await fetchAccessStatus();
        if (!cancelled) {
          setRequiresSetup(status.requiresSetup);
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMessage(
            err instanceof Error
              ? err.message
              : 'Unable to reach workspace server.'
          );
        }
      } finally {
        if (!cancelled) setCheckingStatus(false);
      }
    }
    void loadStatus();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleUnlock = async () => {
    const trimmed = passcode.trim();
    if (!trimmed) {
      setErrorMessage('Enter the access code to unlock the workspace.');
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    try {
      const result = await unlockWithPasscode(trimmed);
      onAuthenticated({
        ...result,
        isFirstSignIn: false,
        returnTo,
      });
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Incorrect access code.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleClaimSetup = async () => {
    const trimmed = passcode.trim();
    if (trimmed.length < 4) {
      setErrorMessage('Access code must be at least 4 characters.');
      return;
    }
    if (trimmed !== confirmPasscode.trim()) {
      setErrorMessage('Access codes do not match.');
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    try {
      const result = await claimInitialPasscode(trimmed);
      onAuthenticated({
        ...result,
        isFirstSignIn: false,
        returnTo,
      });
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to save workspace access code.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.screenContent}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.card}>
        <View style={styles.brandRow}>
          <BrandLogo size={32} />
          <Text style={styles.brandWordmark}>Thesis</Text>
        </View>
        <Text style={styles.title}>
          {requiresSetup ? 'Set workspace access code' : 'Enter access code'}
        </Text>
        <Text style={styles.subtitle}>
          {requiresSetup
            ? 'Set a shared access code for your team. Anyone with this code can open the workspace.'
            : 'Private venture workspace for inspecting pitch-deck evidence, checking fund thesis fit, and exporting partner briefs.'}
        </Text>

        {returnTo && returnTo !== '/app' ? (
          <View style={styles.infoBanner}>
            <Text style={styles.infoBannerText}>
              Unlock workspace to open your requested review ({returnTo}).
            </Text>
          </View>
        ) : null}

        {checkingStatus ? (
          <View style={styles.loadingRow}>
            <ActivityIndicator size="small" color={Colors.primary} />
            <Text style={styles.loadingText}>Checking workspace lock…</Text>
          </View>
        ) : (
          <>
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>
                {requiresSetup ? 'New Access Code' : 'Access Code'}
              </Text>
              <TextInput
                value={passcode}
                onChangeText={(text) => {
                  setPasscode(text);
                  if (errorMessage) setErrorMessage(null);
                }}
                placeholder="Enter access code"
                placeholderTextColor={Colors.textMuted}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                editable={!submitting}
                onSubmitEditing={() => {
                  if (!requiresSetup) void handleUnlock();
                }}
                style={styles.input}
                accessibilityLabel="Workspace access code"
              />
            </View>

            {requiresSetup ? (
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Confirm Access Code</Text>
                <TextInput
                  value={confirmPasscode}
                  onChangeText={(text) => {
                    setConfirmPasscode(text);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  placeholder="Re-enter access code"
                  placeholderTextColor={Colors.textMuted}
                  secureTextEntry
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!submitting}
                  onSubmitEditing={() => void handleClaimSetup()}
                  style={styles.input}
                  accessibilityLabel="Confirm workspace access code"
                />
              </View>
            ) : null}

            {errorMessage ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{errorMessage}</Text>
              </View>
            ) : null}

            <Pressable
              onPress={() =>
                void (requiresSetup ? handleClaimSetup() : handleUnlock())
              }
              disabled={submitting}
              style={[styles.primaryButton, submitting && styles.buttonDisabled]}
              accessibilityRole="button"
            >
              {submitting ? (
                <ActivityIndicator size="small" color={Colors.primaryText} />
              ) : (
                <Text style={styles.primaryButtonText}>
                  {requiresSetup ? 'Save Code & Enter Workspace' : 'Unlock Workspace'}
                </Text>
              )}
            </Pressable>
          </>
        )}

        <View style={styles.footerNote}>
          <Text style={styles.footerText}>
            Shared workspace protected by a single access code. No individual account
            sign-up required.
          </Text>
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
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 460,
    backgroundColor: Colors.surface,
    borderRadius: Radii.panel,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 28,
    gap: 18,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandWordmark: {
    fontFamily: Typography.headingFont,
    fontSize: 22,
    fontWeight: '600',
    color: Colors.primary,
    letterSpacing: -0.2,
  },
  title: {
    fontFamily: Typography.headingFont,
    fontSize: 32,
    fontWeight: '600',
    color: Colors.primary,
    lineHeight: 38,
  },
  subtitle: {
    fontFamily: Typography.bodyFont,
    fontSize: 15,
    lineHeight: 22,
    color: Colors.textSecondary,
  },
  infoBanner: {
    backgroundColor: Colors.surfaceMuted,
    borderRadius: Radii.control,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 12,
  },
  infoBannerText: {
    fontFamily: Typography.bodyFont,
    fontSize: 14,
    color: Colors.primary,
  },
  loadingRow: {
    minHeight: TouchTarget.minHeight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  loadingText: {
    fontFamily: Typography.bodyFont,
    fontSize: 14,
    color: Colors.textSecondary,
  },
  fieldGroup: {
    gap: 8,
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
    paddingHorizontal: 14,
    fontFamily: Typography.bodyFont,
    fontSize: 16,
    color: Colors.primary,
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
  primaryButton: {
    minHeight: TouchTarget.minHeight,
    borderRadius: Radii.control,
    backgroundColor: Colors.primary,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  primaryButtonText: {
    fontFamily: Typography.bodyFont,
    fontSize: 15,
    fontWeight: '600',
    color: Colors.primaryText,
  },
  footerNote: {
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    paddingTop: 14,
  },
  footerText: {
    fontFamily: Typography.bodyFont,
    fontSize: 13,
    lineHeight: 19,
    color: Colors.textSecondary,
  },
});
