import React from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Colors, Radii, TouchTarget, Typography } from '../theme/tokens';
import type { DeckRecord } from '../types/domain';
import { formatBytes } from '../utils/pdfValidation';

interface DataScreenProps {
  decks: DeckRecord[];
  onRequestDeleteDeck: (deck: DeckRecord) => void;
}

export const DataScreen: React.FC<DataScreenProps> = ({
  decks,
  onRequestDeleteDeck,
}) => {
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.screenContent}
    >
      <View style={styles.container}>
        <View style={styles.headerBlock}>
          <Text style={styles.pageTitle}>Data, Disclosures & Deletion</Text>
          <Text style={styles.pageSubtitle}>
            Transparent terms covering AI model processing, storage retention, backups, and
            named deck deletion.
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>AI Provider & Inline Transmission</Text>
          <Text style={styles.bodyText}>
            Uploaded pitch decks are validated on the application server for PDF structure,
            page count (maximum 40 pages), and file size (maximum 20 MB) before AI dispatch.
            Valid PDFs are sent inline to the Gemini API (gemini-4-hydrogen) without using
            persistent provider file storage.
          </Text>
          <Text style={styles.bodyText}>
            Inline transmission does not guarantee zero retention by the AI provider.
            Reviewers should confirm their configured API tier terms and upload only public
            or permission-cleared pitch decks. Document text is treated strictly as untrusted
            data with external tools disabled.
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Application Retention, Backups & Exports</Text>
          <Text style={styles.bodyText}>
            Saved profiles, fund thesis versions, uploaded PDFs, review revisions, and job
            metadata remain stored in your owner-isolated application workspace until you
            delete them. Application logs exclude raw document content.
          </Text>
          <Text style={styles.bodyText}>
            English PDF briefs generated via Export PDF Brief are created locally in your
            browser and downloaded directly to your device. Exported PDF files cannot be
            recalled or deleted remotely once downloaded.
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Named Deck Deletion</Text>
          <Text style={styles.bodyText}>
            Deleting a deck requires confirming its exact filename. Confirmation revokes
            application access immediately, deletes stored PDF bytes, blocks any in-flight
            analysis job from recreating records, and schedules application cleanup within 24
            hours. Deletion does not promise erasure of external provider logs or
            physical-disk overwrite.
          </Text>

          <View style={styles.divider} />

          {decks.length === 0 ? (
            <Text style={styles.emptyText}>
              No active pitch decks are stored in your workspace.
            </Text>
          ) : (
            <View style={styles.deckList}>
              {decks.map((deck) => (
                <View key={deck.id} style={styles.deckRow}>
                  <View style={styles.deckInfo}>
                    <Text style={styles.deckName}>{deck.filename}</Text>
                    <Text style={styles.deckMeta}>
                      {deck.pages} pages · {formatBytes(deck.sizeBytes)} · Uploaded{' '}
                      {new Date(deck.uploadedAt).toLocaleDateString('en-GB', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => onRequestDeleteDeck(deck)}
                    style={styles.deleteButton}
                    accessibilityRole="button"
                    accessibilityLabel={`Delete ${deck.filename}`}
                  >
                    <Text style={styles.deleteButtonText}>Delete Deck</Text>
                  </Pressable>
                </View>
              ))}
            </View>
          )}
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
    maxWidth: 880,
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
    gap: 12,
  },
  sectionTitle: {
    fontFamily: Typography.headingFont,
    fontSize: 22,
    fontWeight: '600',
    color: Colors.primary,
  },
  bodyText: {
    fontFamily: Typography.bodyFont,
    fontSize: 15,
    lineHeight: 22,
    color: Colors.textSecondary,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.border,
    marginVertical: 4,
  },
  emptyText: {
    fontFamily: Typography.bodyFont,
    fontSize: 14,
    color: Colors.textMuted,
  },
  deckList: {
    gap: 12,
  },
  deckRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  deckInfo: {
    flex: 1,
    minWidth: 220,
    gap: 2,
  },
  deckName: {
    fontFamily: Typography.bodyFont,
    fontSize: 15,
    fontWeight: '700',
    color: Colors.primary,
  },
  deckMeta: {
    fontFamily: Typography.bodyFont,
    fontSize: 13,
    color: Colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  deleteButton: {
    minHeight: TouchTarget.minHeight,
    paddingHorizontal: 16,
    borderRadius: Radii.control,
    borderWidth: 1,
    borderColor: Colors.dangerBorder,
    backgroundColor: Colors.dangerBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteButtonText: {
    fontFamily: Typography.bodyFont,
    fontSize: 14,
    fontWeight: '600',
    color: Colors.dangerText,
  },
});
