import React, { useMemo } from 'react';
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Colors, Radii, TouchTarget, Typography } from '../theme/tokens';
import type { DeckRecord, FundThesis, ReviewRecord } from '../types/domain';
import { ReviewStatusBadge } from '../components/StatusBadge';
import { countCriteriaStatuses, formatBytes } from '../utils/pdfValidation';

interface WorkspaceScreenProps {
  thesis: FundThesis | null;
  decks: DeckRecord[];
  reviews: ReviewRecord[];
  onOpenReview: (reviewId: string) => void;
  onNavigateUpload: () => void;
  onNavigateThesis: () => void;
  onRequestDeleteDeck: (deck: DeckRecord) => void;
  onRestoreSamples: () => void;
}

export const WorkspaceScreen: React.FC<WorkspaceScreenProps> = ({
  thesis,
  decks,
  reviews,
  onOpenReview,
  onNavigateUpload,
  onNavigateThesis,
  onRequestDeleteDeck,
  onRestoreSamples,
}) => {
  const { width } = useWindowDimensions();
  const isCompact = width < 600;

  const reviewByDeckId = useMemo(() => {
    const map = new Map<string, ReviewRecord>();
    for (const r of reviews) {
      map.set(r.deckId, r);
    }
    return map;
  }, [reviews]);

  const renderDeckCard = ({ item: deck }: { item: DeckRecord }) => {
    const review = reviewByDeckId.get(deck.id);
    const status = review?.status ?? 'processing';
    const counts = review ? countCriteriaStatuses(review.savedOutput.criteria) : null;
    const companyFact = review?.savedOutput.facts.find((f) => f.key === 'company');
    const title = companyFact?.value || deck.filename.replace(/\.pdf$/i, '');

    return (
      <View style={styles.deckCard}>
        <View style={styles.deckTopRow}>
          <View style={styles.deckTitleBlock}>
            <Text style={styles.deckCompanyTitle}>{title}</Text>
            <Text style={styles.deckMetaLine}>
              {deck.filename} · {deck.pages} pages · {deck.language.toUpperCase()} ·{' '}
              {formatBytes(deck.sizeBytes)}
            </Text>
          </View>
          <ReviewStatusBadge status={status} />
        </View>

        <Text style={styles.deckDateLine}>
          Uploaded{' '}
          {new Date(deck.uploadedAt).toLocaleDateString('en-GB', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
          })}
          {review ? ` · Thesis v${review.thesisSnapshot.version}` : ''}
          {review && review.revision > 0 ? ` · Rev ${review.revision}` : ''}
          {deck.isSample ? ' · Illustrative sample' : ''}
        </Text>

        {counts && counts.total > 0 ? (
          <Text style={styles.countsSummary}>
            {counts.matches} Matches · {counts.unclear} Unclear · {counts.outsideFocus} Outside Focus
          </Text>
        ) : null}

        <View style={styles.deckActionsRow}>
          <Pressable
            onPress={() => onOpenReview(deck.reviewId)}
            style={styles.openReviewButton}
            accessibilityRole="button"
            accessibilityLabel={`Open review for ${deck.filename}`}
          >
            <Text style={styles.openReviewButtonText}>Open Review</Text>
          </Pressable>

          <Pressable
            onPress={() => onRequestDeleteDeck(deck)}
            style={styles.deleteOutlineButton}
            accessibilityRole="button"
            accessibilityLabel={`Delete ${deck.filename}`}
          >
            <Text style={styles.deleteOutlineButtonText}>Delete</Text>
          </Pressable>
        </View>
      </View>
    );
  };

  const listHeader = (
    <View style={styles.headerWrapper}>
      <View style={[styles.titleRow, isCompact && styles.titleRowStacked]}>
        <View style={styles.titleBlock}>
          <Text style={styles.pageTitle}>Screening Workspace</Text>
          <Text style={styles.pageSubtitle}>
            Inspect extracted deck facts, verify 1-based page citations, and prepare partner briefs.
          </Text>
        </View>

        <Pressable
          onPress={onNavigateUpload}
          style={styles.primaryActionButton}
          accessibilityRole="button"
        >
          <Text style={styles.primaryActionButtonText}>Upload Pitch Deck</Text>
        </Pressable>
      </View>

      {/* Active Thesis Snapshot Bar */}
      <View style={styles.thesisStrip}>
        <View style={styles.thesisInfo}>
          <Text style={styles.thesisHeading}>
            Active Fund Thesis {thesis ? `(Version ${thesis.version})` : '(Not configured)'}
          </Text>
          {thesis ? (
            <Text style={styles.thesisSummary}>
              Stage: {thesis.selections.stage} · Sector: {thesis.selections.sector} · Geography:{' '}
              {thesis.selections.geography}
            </Text>
          ) : (
            <Text style={styles.thesisSummary}>
              Define your target stage, sector, geography, and written guidance before screening new decks.
            </Text>
          )}
        </View>

        <Pressable
          onPress={onNavigateThesis}
          style={styles.secondaryButton}
          accessibilityRole="button"
        >
          <Text style={styles.secondaryButtonText}>
            {thesis ? 'Edit Thesis' : 'Configure Thesis'}
          </Text>
        </Pressable>
      </View>

      {decks.length > 0 ? (
        <Text style={styles.sectionLabel}>
          Saved Decks ({decks.length})
        </Text>
      ) : null}
    </View>
  );

  const emptyState = (
    <View style={styles.emptyCard}>
      <Text style={styles.emptyTitle}>No saved pitch decks yet</Text>
      <Text style={styles.emptyBody}>
        Upload one permission-cleared English or Spanish PDF (up to 20 MB and 40 pages) to
        extract structured facts, check thesis alignment, and export an English partner brief.
      </Text>
      <View style={styles.emptyActions}>
        <Pressable
          onPress={onNavigateUpload}
          style={styles.primaryActionButton}
          accessibilityRole="button"
        >
          <Text style={styles.primaryActionButtonText}>Upload Pitch Deck</Text>
        </Pressable>
        <Pressable
          onPress={onRestoreSamples}
          style={styles.secondaryButton}
          accessibilityRole="button"
        >
          <Text style={styles.secondaryButtonText}>Load Illustrative Sample Decks</Text>
        </Pressable>
      </View>
    </View>
  );

  return (
    <FlatList
      style={styles.screen}
      contentContainerStyle={styles.listContent}
      data={decks}
      keyExtractor={(item) => item.id}
      renderItem={renderDeckCard}
      ListHeaderComponent={listHeader}
      ListEmptyComponent={emptyState}
      ItemSeparatorComponent={() => <View style={styles.separator} />}
    />
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.canvas,
  },
  listContent: {
    maxWidth: 1120,
    width: '100%',
    alignSelf: 'center',
    padding: 20,
    paddingBottom: 56,
  },
  headerWrapper: {
    gap: 18,
    marginBottom: 16,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 16,
  },
  titleRowStacked: {
    flexDirection: 'column',
    alignItems: 'flex-start',
  },
  titleBlock: {
    flex: 1,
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
  primaryActionButton: {
    minHeight: TouchTarget.minHeight,
    borderRadius: Radii.control,
    backgroundColor: Colors.primary,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryActionButtonText: {
    fontFamily: Typography.bodyFont,
    fontSize: 15,
    fontWeight: '600',
    color: Colors.primaryText,
  },
  thesisStrip: {
    backgroundColor: Colors.surface,
    borderRadius: Radii.panel,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 16,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  thesisInfo: {
    flex: 1,
    minWidth: 240,
    gap: 4,
  },
  thesisHeading: {
    fontFamily: Typography.bodyFont,
    fontSize: 14,
    fontWeight: '700',
    color: Colors.primary,
  },
  thesisSummary: {
    fontFamily: Typography.bodyFont,
    fontSize: 14,
    color: Colors.textSecondary,
    lineHeight: 20,
  },
  secondaryButton: {
    minHeight: TouchTarget.minHeight,
    borderRadius: Radii.control,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.surface,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: {
    fontFamily: Typography.bodyFont,
    fontSize: 14,
    fontWeight: '600',
    color: Colors.primary,
  },
  sectionLabel: {
    fontFamily: Typography.bodyFont,
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  deckCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radii.panel,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 20,
    gap: 10,
  },
  deckTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  deckTitleBlock: {
    flex: 1,
    gap: 4,
  },
  deckCompanyTitle: {
    fontFamily: Typography.headingFont,
    fontSize: 23,
    fontWeight: '600',
    color: Colors.primary,
  },
  deckMetaLine: {
    fontFamily: Typography.bodyFont,
    fontSize: 14,
    color: Colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  deckDateLine: {
    fontFamily: Typography.bodyFont,
    fontSize: 13,
    color: Colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  countsSummary: {
    fontFamily: Typography.bodyFont,
    fontSize: 14,
    fontWeight: '600',
    color: Colors.primary,
    fontVariant: ['tabular-nums'],
  },
  deckActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 6,
  },
  openReviewButton: {
    minHeight: TouchTarget.minHeight,
    borderRadius: Radii.control,
    backgroundColor: Colors.primary,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  openReviewButtonText: {
    fontFamily: Typography.bodyFont,
    fontSize: 14,
    fontWeight: '600',
    color: Colors.primaryText,
  },
  deleteOutlineButton: {
    minHeight: TouchTarget.minHeight,
    borderRadius: Radii.control,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.surface,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteOutlineButtonText: {
    fontFamily: Typography.bodyFont,
    fontSize: 14,
    fontWeight: '600',
    color: Colors.dangerText,
  },
  separator: {
    height: 12,
  },
  emptyCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radii.panel,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 28,
    gap: 12,
    alignItems: 'flex-start',
  },
  emptyTitle: {
    fontFamily: Typography.headingFont,
    fontSize: 24,
    fontWeight: '600',
    color: Colors.primary,
  },
  emptyBody: {
    fontFamily: Typography.bodyFont,
    fontSize: 15,
    lineHeight: 22,
    color: Colors.textSecondary,
    maxWidth: 580,
  },
  emptyActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 6,
  },
});
