import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { PDFDocument } from 'pdf-lib';
import { Check, FileUp } from 'lucide-react';
import { Colors, Radii, TouchTarget, Typography } from '../theme/tokens';
import type { DeckLanguage, DeckRecord, FundThesis, ReviewRecord, AnalysisJob } from '../types/domain';
import {
  MAX_PDF_BYTES,
  MAX_PDF_PAGES,
  formatBytes,
  isValidPdfHeader,
} from '../utils/pdfValidation';
import { analyzeDeckPdf } from '../services/api';

interface UploadScreenProps {
  thesis: FundThesis | null;
  onNavigateThesis: () => void;
  onAnalysisStarted: (payload: {
    deck: DeckRecord;
    review: ReviewRecord;
    job: AnalysisJob;
  }) => void;
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export const UploadScreen: React.FC<UploadScreenProps> = ({
  thesis,
  onNavigateThesis,
  onAnalysisStarted,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<{
    filename: string;
    sizeBytes: number;
    pages: number;
    bytes: Uint8Array;
    base64Data: string;
  } | null>(null);
  const [language, setLanguage] = useState<DeckLanguage>('en');
  const [permissionChecked, setPermissionChecked] = useState(false);
  const [validatingFile, setValidatingFile] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleFileChange = async (file: File | null | undefined) => {
    if (!file) return;
    setErrorMessage(null);
    setSelectedFile(null);
    setValidatingFile(true);

    try {
      if (file.size === 0) {
        setErrorMessage('Selected file is empty.');
        return;
      }
      if (file.size > MAX_PDF_BYTES) {
        setErrorMessage(
          `File "${file.name}" is ${formatBytes(file.size)}, which exceeds the 20 MB limit.`
        );
        return;
      }

      const arrayBuffer = await file.arrayBuffer();
      const bytes = new Uint8Array(arrayBuffer);

      if (!isValidPdfHeader(bytes)) {
        setErrorMessage(
          `"${file.name}" is not a valid PDF document. Only unencrypted PDF files are accepted.`
        );
        return;
      }

      let pageCount = 0;
      try {
        const pdfDoc = await PDFDocument.load(bytes, { ignoreEncryption: false });
        pageCount = pdfDoc.getPageCount();
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (/encrypt/i.test(msg)) {
          setErrorMessage(
            `"${file.name}" is encrypted or password-protected. Remove encryption before uploading.`
          );
        } else {
          setErrorMessage(
            `"${file.name}" could not be parsed as a readable PDF.`
          );
        }
        return;
      }

      if (pageCount < 1 || pageCount > MAX_PDF_PAGES) {
        setErrorMessage(
          `"${file.name}" has ${pageCount} pages, exceeding the 40-page screening limit.`
        );
        return;
      }

      const base64Data = bytes.length <= 2_500_000 ? uint8ArrayToBase64(bytes) : '';
      setSelectedFile({
        filename: file.name,
        sizeBytes: file.size,
        pages: pageCount,
        bytes,
        base64Data,
      });
    } catch {
      setErrorMessage('Unable to read the selected PDF file.');
    } finally {
      setValidatingFile(false);
    }
  };

  const handleLoadTestDeck = async () => {
    setErrorMessage(null);
    setSelectedFile(null);
    setValidatingFile(true);
    try {
      const response = await fetch('/Veloce_Freight_Seed_Deck.pdf');
      if (!response.ok) {
        throw new Error('Test pitch deck PDF could not be loaded.');
      }
      const buffer = await response.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      const pdfDoc = await PDFDocument.load(bytes, { ignoreEncryption: false });
      const pageCount = pdfDoc.getPageCount();
      const base64Data = bytes.length <= 2_500_000 ? uint8ArrayToBase64(bytes) : '';
      setSelectedFile({
        filename: 'Veloce_Freight_Seed_Deck.pdf',
        sizeBytes: bytes.length,
        pages: pageCount,
        bytes,
        base64Data,
      });
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to load test pitch deck.'
      );
    } finally {
      setValidatingFile(false);
    }
  };

  const handleAnalyze = async () => {
    if (!thesis) {
      setErrorMessage('Configure and save your fund thesis before analyzing a deck.');
      return;
    }
    if (!selectedFile) {
      setErrorMessage('Select a valid English or Spanish PDF pitch deck first.');
      return;
    }
    if (!permissionChecked) {
      setErrorMessage('Confirm permitted-use acknowledgment before dispatching.');
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    try {
      const result = await analyzeDeckPdf({
        filename: selectedFile.filename,
        bytes: selectedFile.bytes,
        base64Data: selectedFile.base64Data || undefined,
        language,
        permissionAcknowledged: true,
      });
      onAnalysisStarted(result);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to start pitch deck analysis.'
      );
      setSubmitting(false);
    }
  };

  const canAnalyze =
    Boolean(thesis) && Boolean(selectedFile) && permissionChecked && !submitting && !validatingFile;

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.screenContent}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.container}>
        <View style={styles.headerBlock}>
          <Text style={styles.pageTitle}>Upload Pitch Deck</Text>
          <Text style={styles.pageSubtitle}>
            Analyze one permission-cleared English or Spanish PDF (maximum 20 MB and 40 pages).
            Invalid or encrypted PDFs are rejected before AI dispatch.
          </Text>
        </View>

        {/* Active Thesis Snapshot */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Text style={styles.cardTitle}>
              Thesis Snapshot {thesis ? `(v${thesis.version})` : '(Required)'}
            </Text>
            <Pressable
              onPress={onNavigateThesis}
              style={styles.linkButton}
              accessibilityRole="button"
            >
              <Text style={styles.linkButtonText}>
                {thesis ? 'Change Thesis' : 'Configure Thesis'}
              </Text>
            </Pressable>
          </View>

          {thesis ? (
            <View style={styles.snapshotDetails}>
              <Text style={styles.snapshotLine}>
                Stage: {thesis.selections.stage} · Sector: {thesis.selections.sector} · Geography:{' '}
                {thesis.selections.geography}
              </Text>
              {thesis.guidance ? (
                <Text style={styles.snapshotGuidance}>{thesis.guidance}</Text>
              ) : null}
            </View>
          ) : (
            <Text style={styles.errorText}>
              No fund thesis is saved yet. Save your thesis criteria before analyzing a deck.
            </Text>
          )}
        </View>

        {/* File Picker & Summary Card */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>1. Select Pitch Deck PDF</Text>

          {Platform.OS === 'web' ? (
            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,.pdf"
              style={{ display: 'none' }}
              onChange={(e) => {
                const file = e.target.files?.[0];
                void handleFileChange(file);
                e.target.value = '';
              }}
            />
          ) : null}

          <Pressable
            onPress={() => {
              if (Platform.OS === 'web') {
                fileInputRef.current?.click();
              }
            }}
            disabled={validatingFile || submitting}
            style={styles.pickerBox}
            accessibilityRole="button"
            accessibilityLabel="Choose PDF file"
          >
            <FileUp size={24} color={Colors.primary} />
            <Text style={styles.pickerHeading}>
              {validatingFile
                ? 'Validating PDF structure and page count…'
                : selectedFile
                ? 'Replace selected PDF file'
                : 'Choose a PDF file from your device'}
            </Text>
            <Text style={styles.pickerSubtext}>
              One unencrypted PDF · English or Spanish · Max 20 MB · Max 40 pages
            </Text>
          </Pressable>

          {Platform.OS === 'web' && !selectedFile ? (
            <Pressable
              onPress={() => void handleLoadTestDeck()}
              disabled={validatingFile || submitting}
              style={styles.linkButton}
              accessibilityRole="button"
            >
              <Text style={styles.linkButtonText}>
                Load Test Pitch Deck (Veloce_Freight_Seed_Deck.pdf)
              </Text>
            </Pressable>
          ) : null}

          {selectedFile ? (
            <View style={styles.fileSummaryBox}>
              <Text style={styles.fileSummaryName}>{selectedFile.filename}</Text>
              <Text style={styles.fileSummaryMeta}>
                {selectedFile.pages} pages · {formatBytes(selectedFile.sizeBytes)} · Validated
              </Text>
            </View>
          ) : null}

          <View style={styles.divider} />

          {/* Deck Input Language */}
          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>Deck Input Language</Text>
            <Text style={styles.fieldHint}>
              Both English and Spanish decks produce an editable English review and brief.
            </Text>
            <View style={styles.languageRow}>
              <Pressable
                onPress={() => setLanguage('en')}
                style={[styles.langButton, language === 'en' && styles.langButtonActive]}
                accessibilityRole="button"
                accessibilityState={{ selected: language === 'en' }}
              >
                <Text
                  style={[
                    styles.langButtonText,
                    language === 'en' && styles.langButtonTextActive,
                  ]}
                >
                  English
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setLanguage('es')}
                style={[styles.langButton, language === 'es' && styles.langButtonActive]}
                accessibilityRole="button"
                accessibilityState={{ selected: language === 'es' }}
              >
                <Text
                  style={[
                    styles.langButtonText,
                    language === 'es' && styles.langButtonTextActive,
                  ]}
                >
                  Spanish (Español)
                </Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.divider} />

          {/* Provider & Retention Notice */}
          <View style={styles.disclosureBox}>
            <Text style={styles.disclosureTitle}>AI Processing & Retention Disclosure</Text>
            <Text style={styles.disclosureBody}>
              When you run analysis, this PDF is sent inline via the server-side Gemini API
              (gemini-4-hydrogen) without creating a persistent provider file upload. Inline
              transmission does not guarantee zero provider retention; verify your API account
              retention terms and submit only public or permission-cleared pitch decks.
            </Text>
          </View>

          {/* Permitted-use acknowledgment */}
          <Pressable
            onPress={() => setPermissionChecked((prev) => !prev)}
            style={styles.checkboxRow}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: permissionChecked }}
          >
            <View
              style={[styles.checkboxBox, permissionChecked && styles.checkboxBoxChecked]}
            >
              {permissionChecked ? <Check size={16} color={Colors.primaryText} /> : null}
            </View>
            <Text style={styles.checkboxLabel}>
              I confirm this pitch deck is public or permission-cleared for automated
              screening and contains no prohibited confidential material.
            </Text>
          </Pressable>

          {errorMessage ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{errorMessage}</Text>
            </View>
          ) : null}

          <Pressable
            onPress={() => void handleAnalyze()}
            disabled={!canAnalyze}
            style={[styles.primaryButton, !canAnalyze && styles.buttonDisabled]}
            accessibilityRole="button"
            accessibilityState={{ disabled: !canAnalyze }}
          >
            {submitting ? (
              <ActivityIndicator size="small" color={Colors.primaryText} />
            ) : (
              <Text style={styles.primaryButtonText}>Analyze Pitch Deck</Text>
            )}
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
    paddingBottom: 56,
    alignItems: 'center',
  },
  container: {
    width: '100%',
    maxWidth: 820,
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
  },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: Radii.panel,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 24,
    gap: 16,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  cardTitle: {
    fontFamily: Typography.headingFont,
    fontSize: 22,
    fontWeight: '600',
    color: Colors.primary,
  },
  linkButton: {
    minHeight: TouchTarget.minHeight,
    paddingHorizontal: 14,
    borderRadius: Radii.control,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.canvas,
    justifyContent: 'center',
    alignItems: 'center',
  },
  linkButtonText: {
    fontFamily: Typography.bodyFont,
    fontSize: 14,
    fontWeight: '600',
    color: Colors.primary,
  },
  snapshotDetails: {
    gap: 6,
  },
  snapshotLine: {
    fontFamily: Typography.bodyFont,
    fontSize: 14,
    fontWeight: '600',
    color: Colors.primary,
  },
  snapshotGuidance: {
    fontFamily: Typography.bodyFont,
    fontSize: 14,
    lineHeight: 20,
    color: Colors.textSecondary,
  },
  pickerBox: {
    minHeight: 120,
    borderRadius: Radii.panel,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.canvas,
    padding: 20,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  pickerHeading: {
    fontFamily: Typography.bodyFont,
    fontSize: 15,
    fontWeight: '700',
    color: Colors.primary,
    textAlign: 'center',
  },
  pickerSubtext: {
    fontFamily: Typography.bodyFont,
    fontSize: 13,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  fileSummaryBox: {
    backgroundColor: Colors.matchesBg,
    borderWidth: 1,
    borderColor: Colors.matchesBorder,
    borderRadius: Radii.control,
    padding: 12,
    gap: 2,
  },
  fileSummaryName: {
    fontFamily: Typography.bodyFont,
    fontSize: 14,
    fontWeight: '700',
    color: Colors.matchesText,
  },
  fileSummaryMeta: {
    fontFamily: Typography.bodyFont,
    fontSize: 13,
    color: Colors.matchesText,
    fontVariant: ['tabular-nums'],
  },
  divider: {
    height: 1,
    backgroundColor: Colors.border,
  },
  fieldGroup: {
    gap: 8,
  },
  fieldLabel: {
    fontFamily: Typography.bodyFont,
    fontSize: 14,
    fontWeight: '700',
    color: Colors.primary,
  },
  fieldHint: {
    fontFamily: Typography.bodyFont,
    fontSize: 13,
    color: Colors.textSecondary,
  },
  languageRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  langButton: {
    minHeight: TouchTarget.minHeight,
    paddingHorizontal: 16,
    borderRadius: Radii.control,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.canvas,
    alignItems: 'center',
    justifyContent: 'center',
  },
  langButtonActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  langButtonText: {
    fontFamily: Typography.bodyFont,
    fontSize: 14,
    fontWeight: '600',
    color: Colors.primary,
  },
  langButtonTextActive: {
    color: Colors.primaryText,
  },
  disclosureBox: {
    backgroundColor: Colors.surfaceMuted,
    borderRadius: Radii.control,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 14,
    gap: 6,
  },
  disclosureTitle: {
    fontFamily: Typography.bodyFont,
    fontSize: 14,
    fontWeight: '700',
    color: Colors.primary,
  },
  disclosureBody: {
    fontFamily: Typography.bodyFont,
    fontSize: 13,
    lineHeight: 19,
    color: Colors.textSecondary,
  },
  checkboxRow: {
    minHeight: TouchTarget.minHeight,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 4,
  },
  checkboxBox: {
    width: 24,
    height: 24,
    borderRadius: Radii.control,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.canvas,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  checkboxBoxChecked: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  checkboxLabel: {
    flex: 1,
    fontFamily: Typography.bodyFont,
    fontSize: 14,
    lineHeight: 20,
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
    paddingHorizontal: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: {
    fontFamily: Typography.bodyFont,
    fontSize: 15,
    fontWeight: '600',
    color: Colors.primaryText,
  },
  buttonDisabled: {
    opacity: 0.45,
  },
});
