import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import {
  Colors,
  GEOGRAPHY_OPTIONS,
  Radii,
  SECTOR_OPTIONS,
  STAGE_OPTIONS,
  TouchTarget,
  Typography,
} from '../theme/tokens';
import type { FundThesis } from '../types/domain';
import { MAX_THESIS_GUIDANCE_CHARS } from '../utils/pdfValidation';
import { saveThesis } from '../services/api';

interface ThesisScreenProps {
  thesis: FundThesis | null;
  onThesisSaved: (updated: FundThesis) => void;
  onNavigateUpload: () => void;
  onDirtyChange: (dirty: boolean) => void;
}

export const ThesisScreen: React.FC<ThesisScreenProps> = ({
  thesis,
  onThesisSaved,
  onNavigateUpload,
  onDirtyChange,
}) => {
  const { width } = useWindowDimensions();
  const isStacked = width < 900;

  const [stage, setStage] = useState(thesis?.selections.stage || 'Any');
  const [sector, setSector] = useState(thesis?.selections.sector || 'Any');
  const [geography, setGeography] = useState(thesis?.selections.geography || 'Any');
  const [guidance, setGuidance] = useState(
    thesis?.guidance ||
      'Minimum funding ask of USD 150,000 (or equivalent). Open to all sectors, business models, stages, and global markets.'
  );
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (thesis) {
      setStage(thesis.selections.stage);
      setSector(thesis.selections.sector);
      setGeography(thesis.selections.geography);
      setGuidance(thesis.guidance);
    }
  }, [thesis]);

  const isDirty =
    !thesis ||
    stage !== thesis.selections.stage ||
    sector !== thesis.selections.sector ||
    geography !== thesis.selections.geography ||
    guidance !== thesis.guidance;

  useEffect(() => {
    onDirtyChange(isDirty);
  }, [isDirty, onDirtyChange]);

  const handleSave = async () => {
    if (!stage || !sector || !geography) {
      setErrorMessage('Each structured field requires a selection or explicit "Any".');
      return;
    }

    setSaving(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const updated = await saveThesis({
        selections: { stage, sector, geography },
        guidance: guidance.slice(0, MAX_THESIS_GUIDANCE_CHARS),
      });
      onThesisSaved(updated);
      setSuccessMessage(
        `Saved Thesis Version ${updated.version}. Existing reviews retain their original snapshot until reanalyzed.`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to save fund thesis.'
      );
    } finally {
      setSaving(false);
    }
  };

  const renderOptionGrid = (
    label: string,
    options: readonly string[],
    selected: string,
    onSelect: (val: string) => void
  ) => (
    <View style={styles.fieldGroup}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View style={styles.optionsWrap}>
        {options.map((opt) => {
          const active = selected === opt;
          return (
            <Pressable
              key={opt}
              onPress={() => {
                onSelect(opt);
                setSuccessMessage(null);
              }}
              style={[styles.optionButton, active && styles.optionButtonActive]}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
            >
              <Text
                style={[styles.optionButtonText, active && styles.optionButtonTextActive]}
              >
                {opt}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );

  const previewVersion = thesis ? (isDirty ? thesis.version + 1 : thesis.version) : 1;

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.screenContent}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.container}>
        <View style={styles.headerBlock}>
          <Text style={styles.pageTitle}>Fund Thesis Criteria</Text>
          <Text style={styles.pageSubtitle}>
            Define structured parameters and written guidance. Every saved change creates a
            versioned criteria snapshot; existing reviews preserve their original snapshot.
          </Text>
        </View>

        <View style={[styles.splitLayout, isStacked && styles.splitLayoutStacked]}>
          {/* Left Column: Structured Inputs + Guidance */}
          <View style={styles.editorCard}>
            {renderOptionGrid('Target Stage', STAGE_OPTIONS, stage, setStage)}
            {renderOptionGrid('Target Sector', SECTOR_OPTIONS, sector, setSector)}
            {renderOptionGrid('Target Geography', GEOGRAPHY_OPTIONS, geography, setGeography)}

            <View style={styles.fieldGroup}>
              <View style={styles.guidanceHeader}>
                <Text style={styles.fieldLabel}>Written Thesis Guidance</Text>
                <Text style={styles.charCounter}>
                  {guidance.length} / {MAX_THESIS_GUIDANCE_CHARS}
                </Text>
              </View>
              <TextInput
                value={guidance}
                onChangeText={(text) => {
                  setGuidance(text.slice(0, MAX_THESIS_GUIDANCE_CHARS));
                  setSuccessMessage(null);
                }}
                multiline
                maxLength={MAX_THESIS_GUIDANCE_CHARS}
                placeholder="Describe traction expectations, unit economics, team requirements, or disqualifiers..."
                placeholderTextColor={Colors.textMuted}
                style={styles.textArea}
                accessibilityLabel="Written Thesis Guidance"
              />
            </View>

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
                  <Text style={styles.primaryButtonText}>
                    Save Thesis Version {previewVersion}
                  </Text>
                )}
              </Pressable>

              <Pressable
                onPress={onNavigateUpload}
                style={styles.secondaryButton}
                accessibilityRole="button"
              >
                <Text style={styles.secondaryButtonText}>Proceed to Upload</Text>
              </Pressable>
            </View>
          </View>

          {/* Right Column: Versioned Criteria Preview */}
          <View style={styles.previewCard}>
            <View style={styles.previewHeader}>
              <Text style={styles.previewTitle}>Versioned Criteria Preview</Text>
              <Text style={styles.previewVersionText}>
                {isDirty ? `Draft v${previewVersion}` : `Active v${previewVersion}`}
              </Text>
            </View>

            <Text style={styles.previewNote}>
              Each uploaded deck is evaluated against these four dimensions using Matches,
              Unclear, or Outside Focus assessments without numerical scoring.
            </Text>

            <View style={styles.divider} />

            <View style={styles.criterionRow}>
              <Text style={styles.criterionName}>1. Stage Criterion</Text>
              <Text style={styles.criterionValue}>
                {stage === 'Any'
                  ? 'Any financing stage matches automatically.'
                  : `Matches when deck explicitly states ${stage} stage; missing stage is flagged Unclear.`}
              </Text>
            </View>

            <View style={styles.divider} />

            <View style={styles.criterionRow}>
              <Text style={styles.criterionName}>2. Sector Criterion</Text>
              <Text style={styles.criterionValue}>
                {sector === 'Any'
                  ? 'Any industry sector matches automatically.'
                  : `Evaluates alignment with ${sector}; hardware or adjacent models are flagged Outside Focus or Unclear.`}
              </Text>
            </View>

            <View style={styles.divider} />

            <View style={styles.criterionRow}>
              <Text style={styles.criterionName}>3. Geography Criterion</Text>
              <Text style={styles.criterionValue}>
                {geography === 'Any'
                  ? 'Any headquarters geography matches automatically.'
                  : `Requires stated HQ in ${geography}. Language of the deck never implies geography.`}
              </Text>
            </View>

            <View style={styles.divider} />

            <View style={styles.criterionRow}>
              <Text style={styles.criterionName}>4. Written Guidance</Text>
              <Text style={styles.criterionValue}>
                {guidance.trim()
                  ? guidance.trim()
                  : 'No additional written guidance provided.'}
              </Text>
            </View>
          </View>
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
    paddingBottom: 56,
    alignItems: 'center',
  },
  container: {
    width: '100%',
    maxWidth: 1200,
    gap: 20,
  },
  headerBlock: {
    gap: 4,
  },
  pageTitle: {
    fontFamily: Typography.headingFont,
    fontSize: 34,
    fontWeight: '600',
    color: Colors.primary,
  },
  pageSubtitle: {
    fontFamily: Typography.bodyFont,
    fontSize: 15,
    lineHeight: 22,
    color: Colors.textSecondary,
    maxWidth: 760,
  },
  splitLayout: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 20,
  },
  splitLayoutStacked: {
    flexDirection: 'column',
  },
  editorCard: {
    flex: 7,
    width: '100%',
    backgroundColor: Colors.surface,
    borderRadius: Radii.panel,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 24,
    gap: 20,
  },
  previewCard: {
    flex: 5,
    width: '100%',
    backgroundColor: Colors.surface,
    borderRadius: Radii.panel,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 24,
    gap: 14,
  },
  fieldGroup: {
    gap: 10,
  },
  fieldLabel: {
    fontFamily: Typography.bodyFont,
    fontSize: 14,
    fontWeight: '700',
    color: Colors.primary,
  },
  optionsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  optionButton: {
    minHeight: TouchTarget.minHeight,
    paddingHorizontal: 14,
    borderRadius: Radii.control,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.canvas,
    justifyContent: 'center',
    alignItems: 'center',
  },
  optionButtonActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  optionButtonText: {
    fontFamily: Typography.bodyFont,
    fontSize: 14,
    fontWeight: '600',
    color: Colors.primary,
  },
  optionButtonTextActive: {
    color: Colors.primaryText,
  },
  guidanceHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  charCounter: {
    fontFamily: Typography.bodyFont,
    fontSize: 13,
    color: Colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  textArea: {
    minHeight: 132,
    borderRadius: Radii.control,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.canvas,
    padding: 12,
    fontFamily: Typography.bodyFont,
    fontSize: 15,
    lineHeight: 22,
    color: Colors.primary,
    textAlignVertical: 'top',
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
  previewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  previewTitle: {
    fontFamily: Typography.headingFont,
    fontSize: 22,
    fontWeight: '600',
    color: Colors.primary,
  },
  previewVersionText: {
    fontFamily: Typography.bodyFont,
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  previewNote: {
    fontFamily: Typography.bodyFont,
    fontSize: 14,
    lineHeight: 20,
    color: Colors.textSecondary,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.border,
  },
  criterionRow: {
    gap: 4,
  },
  criterionName: {
    fontFamily: Typography.bodyFont,
    fontSize: 14,
    fontWeight: '700',
    color: Colors.primary,
  },
  criterionValue: {
    fontFamily: Typography.bodyFont,
    fontSize: 14,
    lineHeight: 20,
    color: Colors.textSecondary,
  },
});
