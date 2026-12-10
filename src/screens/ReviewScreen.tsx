import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { Colors, Radii, TouchTarget, Typography } from '../theme/tokens';
import type {
  AnalysisJob,
  CriterionAssessment,
  DeckRecord,
  FitStatus,
  FundThesis,
  ReviewOutput,
  ReviewRecord,
  UserProfile,
} from '../types/domain';
import { FactFlagBadge, FitStatusBadge } from '../components/StatusBadge';
import { PdfViewerPane } from '../components/PdfViewerPane';
import {
  countCriteriaStatuses,
  getAffectedCriteriaForFactKey,
} from '../utils/pdfValidation';
import { downloadReviewBriefPdf } from '../utils/pdfExport';
import { buildFactsCsv, buildFounderFollowUpEmail } from '../utils/followUpExport';
import {
  fetchJobStatus,
  fetchReview,
  reanalyzeReview,
  saveReviewEdits,
} from '../services/api';

interface ReviewScreenProps {
  reviewId: string;
  activeThesis: FundThesis | null;
  deck: DeckRecord | null;
  profile?: UserProfile | null;
  onReviewUpdated: (review: ReviewRecord) => void;
  onRequestDeleteDeck: (deck: DeckRecord) => void;
  onBackToWorkspace: () => void;
  onDirtyChange: (dirty: boolean) => void;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  try {
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export const ReviewScreen: React.FC<ReviewScreenProps> = ({
  reviewId,
  activeThesis,
  deck,
  profile,
  onReviewUpdated,
  onRequestDeleteDeck,
  onBackToWorkspace,
  onDirtyChange,
}) => {
  const { width, height } = useWindowDimensions();
  const isStacked = width < 900;
  const stickyPaneHeight = Math.max(480, height - 168);

  const [review, setReview] = useState<ReviewRecord | null>(null);
  const [job, setJob] = useState<AnalysisJob | null>(null);
  const [draft, setDraft] = useState<ReviewOutput | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [showUnsavedExportModal, setShowUnsavedExportModal] = useState(false);
  const [showOriginalAi, setShowOriginalAi] = useState(false);

  const [showFollowUpModal, setShowFollowUpModal] = useState(false);
  const [followUpIncludePages, setFollowUpIncludePages] = useState(true);
  const [followUpIncludeContext, setFollowUpIncludeContext] = useState(false);
  const [followUpIncludeUnclear, setFollowUpIncludeUnclear] = useState(true);
  const [followUpSubject, setFollowUpSubject] = useState('');
  const [followUpBody, setFollowUpBody] = useState('');
  const [followUpCopyState, setFollowUpCopyState] = useState<'idle' | 'body' | 'subject'>('idle');
  const [factsCopied, setFactsCopied] = useState(false);

  const [currentPdfPage, setCurrentPdfPage] = useState(1);
  const [highlightedCitation, setHighlightedCitation] = useState<string | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const scrollRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const pdfSectionYRef = useRef<number>(0);

  // Load initial review & job
  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setLoadError(null);
      try {
        const res = await fetchReview(reviewId);
        if (cancelled) return;
        setReview(res.review);
        setJob(res.job);
        setDraft(structuredClone(res.review.savedOutput));
        onReviewUpdated(res.review);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Unable to load review.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [reviewId]);

  // Poll job while processing
  useEffect(() => {
    if (!review || review.status !== 'processing' || !job) return;

    const startTime = new Date(job.startedAt).getTime();
    const timerInterval = setInterval(() => {
      setElapsedSeconds(Math.max(0, Math.floor((Date.now() - startTime) / 1000)));
    }, 1000);

    const pollInterval = setInterval(() => {
      void (async () => {
        try {
          const res = await fetchJobStatus(job.id);
          setJob(res.job);
          if (res.review && res.review.status !== 'processing') {
            setReview(res.review);
            setDraft(structuredClone(res.review.savedOutput));
            onReviewUpdated(res.review);
          }
        } catch {
          // Keep polling until job finishes or fails
        }
      })();
    }, 1500);

    return () => {
      clearInterval(timerInterval);
      clearInterval(pollInterval);
    };
  }, [review?.status, job?.id]);

  const isDirty = useMemo(() => {
    if (!review || !draft || review.status !== 'ready') return false;
    return JSON.stringify(draft) !== JSON.stringify(review.savedOutput);
  }, [review, draft]);

  useEffect(() => {
    onDirtyChange(isDirty);
  }, [isDirty, onDirtyChange]);

  const handleJumpToCitation = (page: number | null, label: string) => {
    if (!page) return;
    setCurrentPdfPage(page);
    setHighlightedCitation(label);
    if (isStacked && scrollRef.current) {
      scrollRef.current.scrollTo({ y: pdfSectionYRef.current, animated: true });
    }
  };

  const handleFactValueChange = (index: number, nextValue: string) => {
    if (!draft) return;
    const targetFact = draft.facts[index];
    const affectedIds = new Set(getAffectedCriteriaForFactKey(targetFact.key));

    const nextFacts = draft.facts.map((f, idx) =>
      idx === index ? { ...f, value: nextValue } : f
    );

    const nextCriteria: CriterionAssessment[] = draft.criteria.map((c) =>
      affectedIds.has(c.id) ? { ...c, needsReevaluation: true } : c
    );

    setDraft({
      ...draft,
      facts: nextFacts,
      criteria: nextCriteria,
    });
    setSaveSuccess(null);
  };

  const handleCriterionStatusChange = (index: number, nextStatus: FitStatus) => {
    if (!draft) return;
    const nextCriteria = draft.criteria.map((c, idx) =>
      idx === index ? { ...c, status: nextStatus, needsReevaluation: false } : c
    );
    setDraft({ ...draft, criteria: nextCriteria });
    setSaveSuccess(null);
  };

  const handleCriterionReasonChange = (index: number, nextReason: string) => {
    if (!draft) return;
    const nextCriteria = draft.criteria.map((c, idx) =>
      idx === index ? { ...c, reason: nextReason, needsReevaluation: false } : c
    );
    setDraft({ ...draft, criteria: nextCriteria });
    setSaveSuccess(null);
  };

  const handleQuestionChange = (
    index: number,
    field: 'question' | 'context',
    val: string
  ) => {
    if (!draft) return;
    const nextQuestions = draft.questions.map((q, idx) =>
      idx === index ? { ...q, [field]: val } : q
    );
    setDraft({ ...draft, questions: nextQuestions });
    setSaveSuccess(null);
  };

  const handleAddQuestion = () => {
    if (!draft) return;
    setDraft({
      ...draft,
      questions: [
        ...draft.questions,
        {
          id: `q-analyst-${Date.now()}`,
          question: '',
          context: 'Added by analyst during review.',
          page: currentPdfPage,
        },
      ],
    });
    setSaveSuccess(null);
  };

  const handleRemoveQuestion = (index: number) => {
    if (!draft) return;
    setDraft({
      ...draft,
      questions: draft.questions.filter((_, idx) => idx !== index),
    });
    setSaveSuccess(null);
  };

  const handleSaveRevision = async (): Promise<ReviewRecord | null> => {
    if (!review || !draft) return null;
    setSaving(true);
    setSaveError(null);
    setSaveSuccess(null);
    try {
      const updated = await saveReviewEdits(
        review.id,
        draft,
        'Analyst findings, criteria, and diligence questions updated.'
      );
      setReview(updated);
      setDraft(structuredClone(updated.savedOutput));
      onReviewUpdated(updated);
      setSaveSuccess(`Saved Revision ${updated.revision}.`);
      return updated;
    } catch (err) {
      // Retain unsaved draft input on failure!
      setSaveError(
        err instanceof Error ? err.message : 'Save failed. Your unsaved edits are preserved.'
      );
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleDiscardChanges = () => {
    if (!review) return;
    setDraft(structuredClone(review.savedOutput));
    setSaveError(null);
    setSaveSuccess(null);
  };

  const handleExportClick = async () => {
    if (!review) return;
    if (isDirty) {
      setShowUnsavedExportModal(true);
      return;
    }
    setExporting(true);
    try {
      await downloadReviewBriefPdf(review);
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'Unable to generate PDF brief.'
      );
    } finally {
      setExporting(false);
    }
  };

  const handleReanalyze = async () => {
    if (!review) return;
    setSaveError(null);
    try {
      const res = await reanalyzeReview(review.id);
      setReview(res.review);
      setJob(res.job);
      if (res.review.status !== 'processing') {
        setDraft(structuredClone(res.review.savedOutput));
      }
      onReviewUpdated(res.review);
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'Unable to start reanalysis.'
      );
    }
  };

  const regenerateFollowUpDraft = (opts: {
    includePages: boolean;
    includeContext: boolean;
    includeUnclear: boolean;
  }) => {
    if (!review || !draft) return;
    const companyFact = draft.facts.find((f) => f.key === 'company');
    const companyName = companyFact?.value || review.filename.replace(/\.pdf$/i, '');
    const unclearCriteria = draft.criteria.filter((c) => c.status === 'unclear');
    const generated = buildFounderFollowUpEmail({
      companyName,
      filename: review.filename,
      questions: draft.questions,
      unclearCriteria,
      senderName: profile?.displayName,
      fundName: profile?.fundName,
      includePageRefs: opts.includePages,
      includeContext: opts.includeContext,
      includeUnclearCriteria: opts.includeUnclear,
    });
    setFollowUpSubject(generated.subject);
    setFollowUpBody(generated.body);
    setFollowUpCopyState('idle');
  };

  const handleOpenFollowUp = () => {
    regenerateFollowUpDraft({
      includePages: followUpIncludePages,
      includeContext: followUpIncludeContext,
      includeUnclear: followUpIncludeUnclear,
    });
    setShowFollowUpModal(true);
  };

  const handleCopyFactsCsv = async () => {
    if (!draft) return;
    const csv = buildFactsCsv(draft.facts);
    const copied = await copyTextToClipboard(csv);
    if (copied) {
      setFactsCopied(true);
      setTimeout(() => setFactsCopied(false), 2400);
    }
  };

  if (loading) {
    return (
      <View style={styles.centerBox}>
        <ActivityIndicator size="small" color={Colors.primary} />
        <Text style={styles.centerText}>Loading review workspace…</Text>
      </View>
    );
  }

  if (loadError || !review) {
    return (
      <View style={styles.centerBox}>
        <Text style={styles.errorText}>{loadError || 'Review not found.'}</Text>
        <Pressable onPress={onBackToWorkspace} style={styles.secondaryButton}>
          <Text style={styles.secondaryButtonText}>Back to Workspace</Text>
        </Pressable>
      </View>
    );
  }

  // Processing / Failed View
  if (review.status === 'processing' || review.status === 'failed') {
    const isFailed = review.status === 'failed';
    const stages = [
      { key: 'validating', label: '1. Validating PDF limits & permissions' },
      { key: 'extracting', label: '2. Extracting facts & 1-based page citations' },
      { key: 'evaluating', label: '3. Evaluating fund thesis fit & questions' },
    ];
    const currentStageIndex =
      job?.state === 'evaluating' ? 2 : job?.state === 'extracting' ? 1 : 0;

    return (
      <ScrollView style={styles.screen} contentContainerStyle={styles.processingContent}>
        <View style={styles.processingCard}>
          <Text style={styles.kicker}>
            {review.filename} · {review.pages} pages · {review.language.toUpperCase()}
          </Text>
          <Text style={styles.processingTitle}>
            {isFailed ? 'Screening analysis failed' : 'Screening pitch deck'}
          </Text>

          {!isFailed ? (
            <View style={styles.timerRow}>
              <ActivityIndicator size="small" color={Colors.primary} />
              <Text style={styles.timerText}>
                {job?.stageLabel || 'Processing…'} · Elapsed {elapsedSeconds}s
              </Text>
            </View>
          ) : null}

          <View style={styles.stagesList}>
            {stages.map((st, idx) => {
              const done = !isFailed && idx < currentStageIndex;
              const active = !isFailed && idx === currentStageIndex;
              return (
                <View key={st.key} style={styles.stageRow}>
                  <Text
                    style={[
                      styles.stageLabel,
                      active && styles.stageLabelActive,
                      done && styles.stageLabelDone,
                    ]}
                  >
                    {done ? 'Done — ' : active ? 'In progress — ' : 'Pending — '}
                    {st.label}
                  </Text>
                </View>
              );
            })}
          </View>

          {isFailed ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>
                {review.errorMessage ||
                  job?.errorMessage ||
                  'Analysis failed before completing.'}
              </Text>
            </View>
          ) : (
            <Text style={styles.refreshNote}>
              Job status is persisted on the server. Refreshing this page resumes tracking
              from the current stage.
            </Text>
          )}

          <View style={styles.actionsRow}>
            {isFailed && !review.isSample ? (
              <Pressable
                onPress={() => void handleReanalyze()}
                style={styles.primaryButton}
                accessibilityRole="button"
              >
                <Text style={styles.primaryButtonText}>Retry Analysis</Text>
              </Pressable>
            ) : null}
            <Pressable
              onPress={onBackToWorkspace}
              style={styles.secondaryButton}
              accessibilityRole="button"
            >
              <Text style={styles.secondaryButtonText}>Back to Workspace</Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    );
  }

  if (!draft) return null;

  const counts = countCriteriaStatuses(draft.criteria);
  const companyFact = draft.facts.find((f) => f.key === 'company');
  const companyTitle = companyFact?.value || review.filename.replace(/\.pdf$/i, '');
  const hasVisualOnly = draft.facts.some((f) => f.flag === 'visual_only');
  const thesisOutdated =
    activeThesis !== null && activeThesis.version > review.thesisSnapshot.version;

  return (
    <View style={styles.root}>
      {/* Top Review Command Bar */}
      <View style={styles.commandBar}>
        <View style={styles.commandBarInner}>
          <View style={styles.commandTitleBlock}>
            <Text style={styles.reviewTitle}>{companyTitle}</Text>
            <Text style={styles.reviewMeta}>
              {review.filename} · Rev {review.revision} · Saved by {review.lastSavedBy} ·{' '}
              {new Date(review.lastSavedAt).toLocaleString('en-GB', {
                day: 'numeric',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit',
              })}
              {isDirty ? ' · Unsaved edits' : ''}
            </Text>
          </View>

          <View style={styles.commandActions}>
            {isStacked ? (
              <Pressable
                onPress={() =>
                  scrollRef.current?.scrollTo({
                    y: pdfSectionYRef.current,
                    animated: true,
                  })
                }
                style={styles.secondaryButton}
                accessibilityRole="button"
              >
                <Text style={styles.secondaryButtonText}>Jump to PDF Source</Text>
              </Pressable>
            ) : null}

            <Pressable
              onPress={() => void handleSaveRevision()}
              disabled={!isDirty || saving}
              style={[
                styles.primaryButton,
                (!isDirty || saving) && styles.buttonDisabled,
              ]}
              accessibilityRole="button"
            >
              <Text style={styles.primaryButtonText}>
                {saving ? 'Saving…' : 'Save Revision'}
              </Text>
            </Pressable>

            <Pressable
              onPress={handleDiscardChanges}
              disabled={!isDirty || saving}
              style={[
                styles.secondaryButton,
                (!isDirty || saving) && styles.buttonDisabled,
              ]}
              accessibilityRole="button"
            >
              <Text style={styles.secondaryButtonText}>Discard</Text>
            </Pressable>

            <Pressable
              onPress={() => void handleExportClick()}
              disabled={exporting}
              style={styles.secondaryButton}
              accessibilityRole="button"
            >
              <Text style={styles.secondaryButtonText}>
                {exporting ? 'Exporting…' : 'Export PDF Brief'}
              </Text>
            </Pressable>

            <Pressable
              onPress={handleOpenFollowUp}
              style={styles.secondaryButton}
              accessibilityRole="button"
            >
              <Text style={styles.secondaryButtonText}>Founder Follow-Up</Text>
            </Pressable>

            {deck ? (
              <Pressable
                onPress={() => onRequestDeleteDeck(deck)}
                style={styles.deleteButton}
                accessibilityRole="button"
              >
                <Text style={styles.deleteButtonText}>Delete</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      </View>

      {/* Main Split Viewport */}
      <ScrollView
        ref={scrollRef}
        style={styles.screen}
        contentContainerStyle={styles.workspaceScrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {saveError ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{saveError}</Text>
          </View>
        ) : null}

        {saveSuccess ? (
          <View style={styles.successBox}>
            <Text style={styles.successText}>{saveSuccess}</Text>
          </View>
        ) : null}

        {thesisOutdated && activeThesis ? (
          <View style={styles.thesisNoticeBox}>
            <View style={styles.thesisNoticeTextBlock}>
              <Text style={styles.thesisNoticeTitle}>
                Fund thesis updated to Version {activeThesis.version}
              </Text>
              <Text style={styles.thesisNoticeBody}>
                This review retains its original Version {review.thesisSnapshot.version}{' '}
                snapshot. Your saved edits will not be overwritten automatically.
              </Text>
            </View>
            {!review.isSample ? (
              <Pressable
                onPress={() => void handleReanalyze()}
                style={styles.secondaryButton}
                accessibilityRole="button"
              >
                <Text style={styles.secondaryButtonText}>
                  Reanalyze Under v{activeThesis.version}
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        <View style={[styles.splitContainer, isStacked && styles.splitContainerStacked]}>
          {/* Left Pane: Editable Findings, Fit & Questions */}
          <View style={styles.leftPane}>
            {/* Summary */}
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>Screening Summary</Text>
              <TextInput
                value={draft.summary}
                onChangeText={(val) => {
                  setDraft({ ...draft, summary: val });
                  setSaveSuccess(null);
                }}
                multiline
                style={styles.summaryTextArea}
                accessibilityLabel="Screening summary"
              />
              <Text style={styles.snapshotCaption}>
                Evaluated against Thesis v{review.thesisSnapshot.version}:{' '}
                {review.thesisSnapshot.selections.stage} ·{' '}
                {review.thesisSnapshot.selections.sector} ·{' '}
                {review.thesisSnapshot.selections.geography}
              </Text>
            </View>

            {/* Thesis Fit Criteria */}
            <View style={styles.sectionCard}>
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionTitle}>Thesis Fit Evaluation</Text>
                <Text style={styles.reconciledCounts}>
                  {counts.matches} Matches · {counts.unclear} Unclear ·{' '}
                  {counts.outsideFocus} Outside Focus ({counts.total} total)
                </Text>
              </View>

              {draft.criteria.map((c, idx) => (
                <View key={c.id} style={styles.itemBlock}>
                  <View style={styles.itemTopRow}>
                    <View style={styles.itemTitleRow}>
                      <Text style={styles.itemTitle}>{c.label}</Text>
                      <FitStatusBadge status={c.status} />
                    </View>
                    {c.page ? (
                      <Pressable
                        onPress={() => handleJumpToCitation(c.page, c.label)}
                        style={styles.citationButton}
                        accessibilityRole="button"
                        accessibilityLabel={`Open page ${c.page} for ${c.label}`}
                      >
                        <Text style={styles.citationButtonText}>Page {c.page}</Text>
                      </Pressable>
                    ) : (
                      <Text style={styles.noCitationText}>No cited page</Text>
                    )}
                  </View>

                  {c.needsReevaluation ? (
                    <View style={styles.reevalBanner}>
                      <Text style={styles.reevalText}>
                        Underlying fact edited — review explanation for re-evaluation.
                      </Text>
                    </View>
                  ) : null}

                  <View style={styles.statusPickerRow}>
                    {(['matches', 'unclear', 'outside_focus'] as const).map((statusOpt) => {
                      const active = c.status === statusOpt;
                      const label =
                        statusOpt === 'matches'
                          ? 'Matches'
                          : statusOpt === 'unclear'
                          ? 'Unclear'
                          : 'Outside Focus';
                      return (
                        <Pressable
                          key={statusOpt}
                          onPress={() => handleCriterionStatusChange(idx, statusOpt)}
                          style={[
                            styles.statusOptionButton,
                            active && styles.statusOptionButtonActive,
                          ]}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active }}
                        >
                          <Text
                            style={[
                              styles.statusOptionText,
                              active && styles.statusOptionTextActive,
                            ]}
                          >
                            {label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <TextInput
                    value={c.reason}
                    onChangeText={(val) => handleCriterionReasonChange(idx, val)}
                    multiline
                    style={styles.itemInput}
                    accessibilityLabel={`Explanation for ${c.label}`}
                  />
                  <Text style={styles.excerptText}>Evidence: {c.evidence}</Text>
                </View>
              ))}
            </View>

            {/* Extracted Facts */}
            <View style={styles.sectionCard}>
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionTitle}>Extracted Deck Facts</Text>
                <Pressable
                  onPress={() => void handleCopyFactsCsv()}
                  style={styles.secondaryButton}
                  accessibilityRole="button"
                >
                  <Text style={styles.secondaryButtonText}>
                    {factsCopied ? 'Copied CSV' : 'Copy Facts (CSV)'}
                  </Text>
                </Pressable>
              </View>

              {draft.facts.map((f, idx) => (
                <View key={f.key} style={styles.itemBlock}>
                  <View style={styles.itemTopRow}>
                    <View style={styles.itemTitleRow}>
                      <Text style={styles.itemTitle}>{f.label}</Text>
                      <FactFlagBadge flag={f.flag} />
                    </View>
                    {f.page ? (
                      <Pressable
                        onPress={() => handleJumpToCitation(f.page, f.label)}
                        style={styles.citationButton}
                        accessibilityRole="button"
                        accessibilityLabel={`Open page ${f.page} for ${f.label}`}
                      >
                        <Text style={styles.citationButtonText}>Page {f.page}</Text>
                      </Pressable>
                    ) : (
                      <Text style={styles.noCitationText}>Not cited in deck</Text>
                    )}
                  </View>

                  <TextInput
                    value={f.value}
                    onChangeText={(val) => handleFactValueChange(idx, val)}
                    multiline
                    style={styles.itemInput}
                    accessibilityLabel={`Extracted value for ${f.label}`}
                  />

                  {f.currency || f.period ? (
                    <Text style={styles.periodMeta}>
                      {[
                        f.currency ? `Currency: ${f.currency}` : null,
                        f.period ? `Period: ${f.period}` : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                  ) : null}

                  {f.excerpt ? (
                    <Text style={styles.excerptText}>Source excerpt: "{f.excerpt}"</Text>
                  ) : null}

                  {f.flagReason ? (
                    <Text style={styles.flagReasonText}>Note: {f.flagReason}</Text>
                  ) : null}
                </View>
              ))}
            </View>

            {/* Unanswered Diligence Questions */}
            <View style={styles.sectionCard}>
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionTitle}>Unanswered Diligence Questions</Text>
                <View style={styles.sectionHeaderActions}>
                  <Pressable
                    onPress={handleOpenFollowUp}
                    style={styles.secondaryButton}
                    accessibilityRole="button"
                  >
                    <Text style={styles.secondaryButtonText}>Draft Follow-Up</Text>
                  </Pressable>
                  <Pressable
                    onPress={handleAddQuestion}
                    style={styles.secondaryButton}
                    accessibilityRole="button"
                  >
                    <Text style={styles.secondaryButtonText}>Add Question</Text>
                  </Pressable>
                </View>
              </View>

              {draft.questions.map((q, idx) => (
                <View key={q.id} style={styles.itemBlock}>
                  <View style={styles.itemTopRow}>
                    <Text style={styles.itemTitle}>Question {idx + 1}</Text>
                    <View style={styles.questionControls}>
                      {q.page ? (
                        <Pressable
                          onPress={() =>
                            handleJumpToCitation(q.page, `Question ${idx + 1}`)
                          }
                          style={styles.citationButton}
                          accessibilityRole="button"
                        >
                          <Text style={styles.citationButtonText}>Page {q.page}</Text>
                        </Pressable>
                      ) : null}
                      <Pressable
                        onPress={() => handleRemoveQuestion(idx)}
                        style={styles.removeQuestionButton}
                        accessibilityRole="button"
                      >
                        <Text style={styles.removeQuestionText}>Remove</Text>
                      </Pressable>
                    </View>
                  </View>

                  <TextInput
                    value={q.question}
                    onChangeText={(val) => handleQuestionChange(idx, 'question', val)}
                    placeholder="Enter diligence question…"
                    placeholderTextColor={Colors.textMuted}
                    multiline
                    style={styles.itemInput}
                    accessibilityLabel={`Diligence question ${idx + 1}`}
                  />

                  <TextInput
                    value={q.context}
                    onChangeText={(val) => handleQuestionChange(idx, 'context', val)}
                    placeholder="Context or missing information reason…"
                    placeholderTextColor={Colors.textMuted}
                    multiline
                    style={styles.itemInput}
                    accessibilityLabel={`Context for question ${idx + 1}`}
                  />
                </View>
              ))}
            </View>

            {/* Analyst Notes */}
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>Analyst Notes</Text>
              <TextInput
                value={draft.analystNotes}
                onChangeText={(val) => {
                  setDraft({ ...draft, analystNotes: val });
                  setSaveSuccess(null);
                }}
                multiline
                placeholder="Record partner meeting takeaways or manual verification notes…"
                placeholderTextColor={Colors.textMuted}
                style={styles.summaryTextArea}
                accessibilityLabel="Analyst Notes"
              />
            </View>

            {/* Preserved Original AI Output & Revision Provenance */}
            <View style={styles.sectionCard}>
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionTitle}>
                  Original AI Output & Revision Provenance
                </Text>
                <Pressable
                  onPress={() => setShowOriginalAi((prev) => !prev)}
                  style={styles.secondaryButton}
                  accessibilityRole="button"
                >
                  <Text style={styles.secondaryButtonText}>
                    {showOriginalAi ? 'Hide Provenance' : 'Show Provenance'}
                  </Text>
                </Pressable>
              </View>

              {showOriginalAi ? (
                <View style={styles.provenanceBody}>
                  <Text style={styles.provenanceHeading}>Revision History</Text>
                  {review.revisions.map((rev) => (
                    <Text key={rev.revisionNumber} style={styles.provenanceLine}>
                      Rev {rev.revisionNumber} · {rev.authorLabel} ·{' '}
                      {new Date(rev.savedAt).toLocaleString('en-GB', {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })}{' '}
                      — {rev.note}
                    </Text>
                  ))}

                  <View style={styles.divider} />
                  <Text style={styles.provenanceHeading}>
                    Preserved Original AI Extraction (Immutable)
                  </Text>
                  <Text style={styles.provenanceLine}>
                    Model: {review.modelVersion} · Prompt: {review.promptVersion}
                  </Text>
                  <Text style={styles.provenanceLine}>
                    Summary: {review.originalAiOutput.summary}
                  </Text>
                  {review.originalAiOutput.facts.map((f) => (
                    <Text key={f.key} style={styles.provenanceLine}>
                      {f.label}: {f.value} {f.page ? `(p.${f.page})` : '(no page)'}
                    </Text>
                  ))}
                </View>
              ) : null}
            </View>
          </View>

          {/* Right Pane: Original PDF Viewer */}
          <View
            style={[
              styles.rightPane,
              !isStacked &&
                Platform.OS === 'web' &&
                ({
                  position: 'sticky',
                  top: 16,
                  height: stickyPaneHeight,
                } as unknown as object),
            ]}
            onLayout={(e) => {
              pdfSectionYRef.current = e.nativeEvent.layout.y;
            }}
          >
            {isStacked ? (
              <Pressable
                onPress={() =>
                  scrollRef.current?.scrollTo({ y: 0, animated: true })
                }
                style={[styles.secondaryButton, styles.backToFindingsBtn]}
                accessibilityRole="button"
              >
                <Text style={styles.secondaryButtonText}>Back to Findings</Text>
              </Pressable>
            ) : null}

            <PdfViewerPane
              deckId={review.deckId}
              filename={review.filename}
              totalPages={review.pages}
              currentPage={currentPdfPage}
              highlightedCitationLabel={highlightedCitation}
              hasVisualOnlyWarning={hasVisualOnly}
              shortcutsEnabled={
                review.status === 'ready' && !showUnsavedExportModal && !showFollowUpModal
              }
              onPageChange={(page) => {
                setCurrentPdfPage(page);
                setHighlightedCitation(null);
              }}
            />
          </View>
        </View>
      </ScrollView>

      {/* Unsaved Edits Export Guard Modal (US7) */}
      <Modal
        visible={showUnsavedExportModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowUnsavedExportModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalPanel}>
            <Text style={styles.modalTitle}>Save changes before exporting?</Text>
            <Text style={styles.modalBody}>
              Exported English PDF briefs reflect only the latest saved revision. Save your
              pending edits or discard them before downloading the brief.
            </Text>
            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setShowUnsavedExportModal(false)}
                style={styles.secondaryButton}
                accessibilityRole="button"
              >
                <Text style={styles.secondaryButtonText}>Cancel</Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  handleDiscardChanges();
                  setShowUnsavedExportModal(false);
                  void downloadReviewBriefPdf(review);
                }}
                style={styles.secondaryButton}
                accessibilityRole="button"
              >
                <Text style={styles.secondaryButtonText}>Discard & Export Saved</Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  void (async () => {
                    const updated = await handleSaveRevision();
                    setShowUnsavedExportModal(false);
                    if (updated) {
                      await downloadReviewBriefPdf(updated);
                    }
                  })();
                }}
                style={styles.primaryButton}
                accessibilityRole="button"
              >
                <Text style={styles.primaryButtonText}>Save & Export PDF</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
      {/* Founder Follow-Up Email Modal */}
      <Modal
        visible={showFollowUpModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowFollowUpModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalPanel, styles.followUpModalPanel]}>
            <Text style={styles.modalTitle}>Founder Follow-Up Email</Text>
            <Text style={styles.modalBody}>
              Generated from your current diligence questions and unclear thesis items. Edit
              freely before copying into your email client.
            </Text>

            <View style={styles.followUpOptionsRow}>
              <Pressable
                onPress={() => {
                  const next = !followUpIncludePages;
                  setFollowUpIncludePages(next);
                  regenerateFollowUpDraft({
                    includePages: next,
                    includeContext: followUpIncludeContext,
                    includeUnclear: followUpIncludeUnclear,
                  });
                }}
                style={[
                  styles.statusOptionButton,
                  followUpIncludePages && styles.statusOptionButtonActive,
                ]}
                accessibilityRole="button"
                accessibilityState={{ selected: followUpIncludePages }}
              >
                <Text
                  style={[
                    styles.statusOptionText,
                    followUpIncludePages && styles.statusOptionTextActive,
                  ]}
                >
                  {followUpIncludePages ? '✓ Slide Refs' : 'Slide Refs'}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  const next = !followUpIncludeUnclear;
                  setFollowUpIncludeUnclear(next);
                  regenerateFollowUpDraft({
                    includePages: followUpIncludePages,
                    includeContext: followUpIncludeContext,
                    includeUnclear: next,
                  });
                }}
                style={[
                  styles.statusOptionButton,
                  followUpIncludeUnclear && styles.statusOptionButtonActive,
                ]}
                accessibilityRole="button"
                accessibilityState={{ selected: followUpIncludeUnclear }}
              >
                <Text
                  style={[
                    styles.statusOptionText,
                    followUpIncludeUnclear && styles.statusOptionTextActive,
                  ]}
                >
                  {followUpIncludeUnclear ? '✓ Unclear Mandate Items' : 'Unclear Mandate Items'}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  const next = !followUpIncludeContext;
                  setFollowUpIncludeContext(next);
                  regenerateFollowUpDraft({
                    includePages: followUpIncludePages,
                    includeContext: next,
                    includeUnclear: followUpIncludeUnclear,
                  });
                }}
                style={[
                  styles.statusOptionButton,
                  followUpIncludeContext && styles.statusOptionButtonActive,
                ]}
                accessibilityRole="button"
                accessibilityState={{ selected: followUpIncludeContext }}
              >
                <Text
                  style={[
                    styles.statusOptionText,
                    followUpIncludeContext && styles.statusOptionTextActive,
                  ]}
                >
                  {followUpIncludeContext ? '✓ Question Context' : 'Question Context'}
                </Text>
              </Pressable>
            </View>

            <View style={styles.followUpFieldGroup}>
              <View style={styles.followUpLabelRow}>
                <Text style={styles.itemTitle}>Subject</Text>
                <Pressable
                  onPress={() => {
                    void (async () => {
                      const ok = await copyTextToClipboard(followUpSubject);
                      if (ok) {
                        setFollowUpCopyState('subject');
                        setTimeout(() => setFollowUpCopyState('idle'), 2200);
                      }
                    })();
                  }}
                  style={styles.inlineCopyButton}
                  accessibilityRole="button"
                >
                  <Text style={styles.inlineCopyText}>
                    {followUpCopyState === 'subject' ? 'Copied Subject' : 'Copy Subject'}
                  </Text>
                </Pressable>
              </View>
              <TextInput
                value={followUpSubject}
                onChangeText={setFollowUpSubject}
                style={styles.itemInput}
                accessibilityLabel="Follow-up email subject"
              />
            </View>

            <View style={styles.followUpFieldGroup}>
              <Text style={styles.itemTitle}>Message Body</Text>
              <TextInput
                value={followUpBody}
                onChangeText={setFollowUpBody}
                multiline
                style={styles.followUpBodyInput}
                accessibilityLabel="Follow-up email body"
              />
            </View>

            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setShowFollowUpModal(false)}
                style={styles.secondaryButton}
                accessibilityRole="button"
              >
                <Text style={styles.secondaryButtonText}>Close</Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  void (async () => {
                    const ok = await copyTextToClipboard(followUpBody);
                    if (ok) {
                      setFollowUpCopyState('body');
                      setTimeout(() => setFollowUpCopyState('idle'), 2500);
                    }
                  })();
                }}
                style={styles.primaryButton}
                accessibilityRole="button"
              >
                <Text style={styles.primaryButtonText}>
                  {followUpCopyState === 'body' ? 'Copied Email Body' : 'Copy Email Body'}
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
  root: {
    flex: 1,
    backgroundColor: Colors.canvas,
  },
  screen: {
    flex: 1,
    backgroundColor: Colors.canvas,
  },
  centerBox: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    gap: 12,
    backgroundColor: Colors.canvas,
  },
  centerText: {
    fontFamily: Typography.bodyFont,
    fontSize: 15,
    color: Colors.textSecondary,
  },
  processingContent: {
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
    flexGrow: 1,
  },
  processingCard: {
    width: '100%',
    maxWidth: 600,
    backgroundColor: Colors.surface,
    borderRadius: Radii.panel,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 28,
    gap: 16,
  },
  kicker: {
    fontFamily: Typography.bodyFont,
    fontSize: 13,
    color: Colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  processingTitle: {
    fontFamily: Typography.headingFont,
    fontSize: 30,
    fontWeight: '600',
    color: Colors.primary,
  },
  timerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  timerText: {
    fontFamily: Typography.bodyFont,
    fontSize: 15,
    fontWeight: '600',
    color: Colors.primary,
    fontVariant: ['tabular-nums'],
  },
  stagesList: {
    backgroundColor: Colors.canvas,
    borderRadius: Radii.control,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 14,
    gap: 10,
  },
  stageRow: {
    paddingVertical: 2,
  },
  stageLabel: {
    fontFamily: Typography.bodyFont,
    fontSize: 14,
    color: Colors.textMuted,
  },
  stageLabelActive: {
    color: Colors.primary,
    fontWeight: '700',
  },
  stageLabelDone: {
    color: Colors.matchesText,
    fontWeight: '600',
  },
  refreshNote: {
    fontFamily: Typography.bodyFont,
    fontSize: 13,
    lineHeight: 19,
    color: Colors.textSecondary,
  },
  commandBar: {
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    paddingVertical: 12,
    paddingHorizontal: 20,
  },
  commandBarInner: {
    maxWidth: 1320,
    width: '100%',
    alignSelf: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  commandTitleBlock: {
    flexShrink: 1,
    gap: 2,
  },
  reviewTitle: {
    fontFamily: Typography.headingFont,
    fontSize: 26,
    fontWeight: '600',
    color: Colors.primary,
  },
  reviewMeta: {
    fontFamily: Typography.bodyFont,
    fontSize: 13,
    color: Colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  commandActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  workspaceScrollContent: {
    maxWidth: 1320,
    width: '100%',
    alignSelf: 'center',
    padding: 20,
    paddingBottom: 60,
    gap: 16,
  },
  splitContainer: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 20,
  },
  splitContainerStacked: {
    flexDirection: 'column',
  },
  leftPane: {
    flex: 7,
    width: '100%',
    gap: 16,
  },
  rightPane: {
    flex: 5,
    width: '100%',
    gap: 12,
  },
  backToFindingsBtn: {
    alignSelf: 'flex-start',
  },
  sectionCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radii.panel,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 20,
    gap: 14,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sectionTitle: {
    fontFamily: Typography.headingFont,
    fontSize: 22,
    fontWeight: '600',
    color: Colors.primary,
  },
  reconciledCounts: {
    fontFamily: Typography.bodyFont,
    fontSize: 13,
    fontWeight: '700',
    color: Colors.primary,
    fontVariant: ['tabular-nums'],
  },
  summaryTextArea: {
    minHeight: 84,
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
  snapshotCaption: {
    fontFamily: Typography.bodyFont,
    fontSize: 13,
    color: Colors.textSecondary,
  },
  itemBlock: {
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    paddingTop: 14,
    gap: 10,
  },
  itemTopRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  itemTitleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  itemTitle: {
    fontFamily: Typography.bodyFont,
    fontSize: 15,
    fontWeight: '700',
    color: Colors.primary,
  },
  citationButton: {
    minHeight: TouchTarget.minHeight,
    paddingHorizontal: 12,
    borderRadius: Radii.control,
    borderWidth: 1,
    borderColor: Colors.primary,
    backgroundColor: Colors.canvas,
    justifyContent: 'center',
    alignItems: 'center',
  },
  citationButtonText: {
    fontFamily: Typography.bodyFont,
    fontSize: 13,
    fontWeight: '700',
    color: Colors.primary,
    fontVariant: ['tabular-nums'],
  },
  noCitationText: {
    fontFamily: Typography.bodyFont,
    fontSize: 13,
    color: Colors.textMuted,
  },
  reevalBanner: {
    backgroundColor: Colors.unclearBg,
    borderWidth: 1,
    borderColor: Colors.unclearBorder,
    borderRadius: Radii.control,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  reevalText: {
    fontFamily: Typography.bodyFont,
    fontSize: 13,
    fontWeight: '600',
    color: Colors.unclearText,
  },
  statusPickerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  statusOptionButton: {
    minHeight: TouchTarget.minHeight,
    paddingHorizontal: 12,
    borderRadius: Radii.control,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.canvas,
    justifyContent: 'center',
    alignItems: 'center',
  },
  statusOptionButtonActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  statusOptionText: {
    fontFamily: Typography.bodyFont,
    fontSize: 13,
    fontWeight: '600',
    color: Colors.primary,
  },
  statusOptionTextActive: {
    color: Colors.primaryText,
  },
  itemInput: {
    minHeight: TouchTarget.minHeight,
    borderRadius: Radii.control,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.canvas,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: Typography.bodyFont,
    fontSize: 14,
    lineHeight: 20,
    color: Colors.primary,
  },
  periodMeta: {
    fontFamily: Typography.bodyFont,
    fontSize: 13,
    fontWeight: '600',
    color: Colors.primary,
  },
  excerptText: {
    fontFamily: Typography.bodyFont,
    fontSize: 13,
    lineHeight: 19,
    color: Colors.textSecondary,
  },
  flagReasonText: {
    fontFamily: Typography.bodyFont,
    fontSize: 13,
    color: Colors.unclearText,
  },
  questionControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  removeQuestionButton: {
    minHeight: TouchTarget.minHeight,
    paddingHorizontal: 12,
    borderRadius: Radii.control,
    borderWidth: 1,
    borderColor: Colors.dangerBorder,
    backgroundColor: Colors.dangerBg,
    justifyContent: 'center',
    alignItems: 'center',
  },
  removeQuestionText: {
    fontFamily: Typography.bodyFont,
    fontSize: 13,
    fontWeight: '600',
    color: Colors.dangerText,
  },
  provenanceBody: {
    gap: 8,
    paddingTop: 6,
  },
  provenanceHeading: {
    fontFamily: Typography.bodyFont,
    fontSize: 14,
    fontWeight: '700',
    color: Colors.primary,
  },
  provenanceLine: {
    fontFamily: Typography.bodyFont,
    fontSize: 13,
    lineHeight: 19,
    color: Colors.textSecondary,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.border,
    marginVertical: 6,
  },
  thesisNoticeBox: {
    backgroundColor: Colors.unclearBg,
    borderWidth: 1,
    borderColor: Colors.unclearBorder,
    borderRadius: Radii.panel,
    padding: 16,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  thesisNoticeTextBlock: {
    flex: 1,
    minWidth: 240,
    gap: 2,
  },
  thesisNoticeTitle: {
    fontFamily: Typography.bodyFont,
    fontSize: 14,
    fontWeight: '700',
    color: Colors.unclearText,
  },
  thesisNoticeBody: {
    fontFamily: Typography.bodyFont,
    fontSize: 13,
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
    gap: 10,
  },
  primaryButton: {
    minHeight: TouchTarget.minHeight,
    borderRadius: Radii.control,
    backgroundColor: Colors.primary,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: {
    fontFamily: Typography.bodyFont,
    fontSize: 14,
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
  },
  secondaryButtonText: {
    fontFamily: Typography.bodyFont,
    fontSize: 14,
    fontWeight: '600',
    color: Colors.primary,
  },
  deleteButton: {
    minHeight: TouchTarget.minHeight,
    borderRadius: Radii.control,
    borderWidth: 1,
    borderColor: Colors.dangerBorder,
    backgroundColor: Colors.dangerBg,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteButtonText: {
    fontFamily: Typography.bodyFont,
    fontSize: 14,
    fontWeight: '600',
    color: Colors.dangerText,
  },
  buttonDisabled: {
    opacity: 0.45,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(16, 35, 26, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalPanel: {
    width: '100%',
    maxWidth: 480,
    backgroundColor: Colors.surface,
    borderRadius: Radii.panel,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 24,
    gap: 16,
  },
  modalTitle: {
    fontFamily: Typography.headingFont,
    fontSize: 24,
    fontWeight: '600',
    color: Colors.primary,
  },
  modalBody: {
    fontFamily: Typography.bodyFont,
    fontSize: 15,
    lineHeight: 22,
    color: Colors.textSecondary,
  },
  modalActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: 10,
  },
  sectionHeaderActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  followUpModalPanel: {
    maxWidth: 640,
    maxHeight: '90%',
  },
  followUpOptionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  followUpFieldGroup: {
    gap: 6,
  },
  followUpLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  inlineCopyButton: {
    minHeight: TouchTarget.minHeight,
    paddingHorizontal: 12,
    borderRadius: Radii.control,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.canvas,
    justifyContent: 'center',
    alignItems: 'center',
  },
  inlineCopyText: {
    fontFamily: Typography.bodyFont,
    fontSize: 12,
    fontWeight: '600',
    color: Colors.primary,
  },
  followUpBodyInput: {
    minHeight: 220,
    maxHeight: 320,
    borderRadius: Radii.control,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.canvas,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: Typography.bodyFont,
    fontSize: 14,
    lineHeight: 20,
    color: Colors.primary,
    textAlignVertical: 'top',
  },
});
