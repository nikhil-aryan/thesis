import React, { useState } from 'react';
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
import type { MagicLinkChallenge, UserProfile } from '../types/domain';
import { requestMagicLink, verifyMagicLink } from '../services/api';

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
  const [email, setEmail] = useState('elena.martin@horizon-vc.eu');
  const [challenge, setChallenge] = useState<MagicLinkChallenge | null>(null);
  const [status, setStatus] = useState<'idle' | 'sending' | 'pending' | 'verifying' | 'expired' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSendLink = async () => {
    const trimmed = email.trim();
    if (!trimmed || !trimmed.includes('@')) {
      setStatus('error');
      setErrorMessage('Enter a valid email address to receive a sign-in link.');
      return;
    }

    setStatus('sending');
    setErrorMessage(null);
    try {
      const nextChallenge = await requestMagicLink(trimmed);
      setChallenge(nextChallenge);
      setStatus('pending');
    } catch (err) {
      setStatus('error');
      setErrorMessage(
        err instanceof Error ? err.message : 'Could not send magic link.'
      );
    }
  };

  const handleVerify = async (simulateExpired = false) => {
    if (!challenge) return;
    setStatus('verifying');
    setErrorMessage(null);
    try {
      const result = await verifyMagicLink(challenge.token, simulateExpired);
      onAuthenticated({
        ...result,
        returnTo,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Verification failed.';
      setStatus('expired');
      setErrorMessage(msg);
    }
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.screenContent}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.card}>
        <Text style={styles.kicker}>Thesis Screening</Text>
        <Text style={styles.title}>Sign in with magic link</Text>
        <Text style={styles.subtitle}>
          Private venture screening workspace for inspecting pitch-deck evidence, checking
          fund thesis fit, and exporting partner briefs.
        </Text>

        {returnTo && returnTo !== '/app' ? (
          <View style={styles.infoBanner}>
            <Text style={styles.infoBannerText}>
              Sign in to open your requested review ({returnTo}).
            </Text>
          </View>
        ) : null}

        <View style={styles.fieldGroup}>
          <Text style={styles.label}>Work Email</Text>
          <TextInput
            value={email}
            onChangeText={(text) => {
              setEmail(text);
              if (status === 'error' || status === 'expired') {
                setStatus('idle');
                setErrorMessage(null);
              }
            }}
            placeholder="name@fund.example"
            placeholderTextColor={Colors.textMuted}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            editable={status !== 'sending' && status !== 'verifying'}
            style={styles.input}
            accessibilityLabel="Work email address"
          />
        </View>

        {errorMessage ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
        ) : null}

        {status === 'pending' && challenge ? (
          <View style={styles.pendingBox}>
            <Text style={styles.pendingTitle}>Magic link ready for {challenge.email}</Text>
            <Text style={styles.pendingBody}>
              A single-use verification link has been issued and expires in 15 minutes. Open
              the link below to sign in, or test expired-link recovery.
            </Text>

            <View style={styles.pendingActions}>
              <Pressable
                onPress={() => void handleVerify(false)}
                style={styles.primaryButton}
                accessibilityRole="button"
              >
                <Text style={styles.primaryButtonText}>Open Magic Link</Text>
              </Pressable>

              <View style={styles.secondaryRow}>
                <Pressable
                  onPress={() => void handleSendLink()}
                  style={styles.secondaryButton}
                  accessibilityRole="button"
                >
                  <Text style={styles.secondaryButtonText}>Resend Link</Text>
                </Pressable>

                <Pressable
                  onPress={() => void handleVerify(true)}
                  style={styles.secondaryButton}
                  accessibilityRole="button"
                >
                  <Text style={styles.secondaryButtonText}>Simulate Expired Link</Text>
                </Pressable>
              </View>
            </View>
          </View>
        ) : (
          <Pressable
            onPress={() => void handleSendLink()}
            disabled={status === 'sending' || status === 'verifying'}
            style={[
              styles.primaryButton,
              (status === 'sending' || status === 'verifying') && styles.buttonDisabled,
            ]}
            accessibilityRole="button"
          >
            {status === 'sending' || status === 'verifying' ? (
              <ActivityIndicator size="small" color={Colors.primaryText} />
            ) : (
              <Text style={styles.primaryButtonText}>
                {status === 'expired' ? 'Send Fresh Magic Link' : 'Send Magic Link'}
              </Text>
            )}
          </Pressable>
        )}

        <View style={styles.footerNote}>
          <Text style={styles.footerText}>
            Each signed-in account has private, owner-isolated decks, fund theses, and
            saved revisions. First sign-in opens your profile before entering the workspace.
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
    maxWidth: 480,
    backgroundColor: Colors.surface,
    borderRadius: Radii.panel,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 28,
    gap: 18,
  },
  kicker: {
    fontFamily: Typography.bodyFont,
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textSecondary,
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
    fontSize: 15,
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
  pendingBox: {
    backgroundColor: Colors.canvas,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    borderRadius: Radii.panel,
    padding: 16,
    gap: 12,
  },
  pendingTitle: {
    fontFamily: Typography.bodyFont,
    fontSize: 15,
    fontWeight: '700',
    color: Colors.primary,
  },
  pendingBody: {
    fontFamily: Typography.bodyFont,
    fontSize: 14,
    lineHeight: 20,
    color: Colors.textSecondary,
  },
  pendingActions: {
    gap: 10,
    marginTop: 4,
  },
  secondaryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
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
  secondaryButton: {
    minHeight: TouchTarget.minHeight,
    borderRadius: Radii.control,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.surface,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
    flexGrow: 1,
  },
  secondaryButtonText: {
    fontFamily: Typography.bodyFont,
    fontSize: 14,
    fontWeight: '600',
    color: Colors.primary,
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
