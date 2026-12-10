import React, { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Colors, Radii, TouchTarget, Typography } from '../theme/tokens';
import type { DeckRecord } from '../types/domain';

interface DeleteDeckModalProps {
  deck: DeckRecord | null;
  isDeleting: boolean;
  errorMessage: string | null;
  onCancel: () => void;
  onConfirmDelete: (deck: DeckRecord, typedFilename: string) => void;
}

export const DeleteDeckModal: React.FC<DeleteDeckModalProps> = ({
  deck,
  isDeleting,
  errorMessage,
  onCancel,
  onConfirmDelete,
}) => {
  const [typedFilename, setTypedFilename] = useState('');

  useEffect(() => {
    setTypedFilename('');
  }, [deck?.id]);

  if (!deck) return null;

  const isMatch = typedFilename.trim() === deck.filename.trim();

  return (
    <Modal
      visible={Boolean(deck)}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
    >
      <View style={styles.backdrop}>
        <View style={styles.panel}>
          <Text style={styles.title}>Confirm deck deletion</Text>
          <Text style={styles.body}>
            Deleting <Text style={styles.bold}>{deck.filename}</Text> immediately revokes
            application access to this PDF, its review revisions, and any active screening
            jobs. Application records and file objects are scheduled for cleanup within 24
            hours, and local PDF briefs already exported cannot be recalled.
          </Text>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>
              Type the exact filename ({deck.filename}) to confirm:
            </Text>
            <TextInput
              value={typedFilename}
              onChangeText={setTypedFilename}
              placeholder={deck.filename}
              placeholderTextColor={Colors.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
              style={styles.input}
              accessibilityLabel="Confirm deck filename"
            />
          </View>

          {errorMessage ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{errorMessage}</Text>
            </View>
          ) : null}

          <View style={styles.actionsRow}>
            <Pressable
              onPress={onCancel}
              disabled={isDeleting}
              style={styles.cancelButton}
              accessibilityRole="button"
            >
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </Pressable>

            <Pressable
              onPress={() => onConfirmDelete(deck, typedFilename)}
              disabled={!isMatch || isDeleting}
              style={[
                styles.deleteButton,
                (!isMatch || isDeleting) && styles.deleteButtonDisabled,
              ]}
              accessibilityRole="button"
              accessibilityState={{ disabled: !isMatch || isDeleting }}
            >
              <Text style={styles.deleteButtonText}>
                {isDeleting ? 'Deleting…' : 'Delete Deck Permanently'}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(16, 35, 26, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  panel: {
    width: '100%',
    maxWidth: 480,
    backgroundColor: Colors.surface,
    borderRadius: Radii.panel,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 24,
    gap: 16,
  },
  title: {
    fontFamily: Typography.headingFont,
    fontSize: 26,
    fontWeight: '600',
    color: Colors.primary,
  },
  body: {
    fontFamily: Typography.bodyFont,
    fontSize: 15,
    lineHeight: 22,
    color: Colors.textSecondary,
  },
  bold: {
    fontWeight: '700',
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
    paddingHorizontal: 12,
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
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 4,
  },
  cancelButton: {
    minHeight: TouchTarget.minHeight,
    paddingHorizontal: 18,
    borderRadius: Radii.control,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cancelButtonText: {
    fontFamily: Typography.bodyFont,
    fontSize: 15,
    fontWeight: '600',
    color: Colors.primary,
  },
  deleteButton: {
    minHeight: TouchTarget.minHeight,
    paddingHorizontal: 18,
    borderRadius: Radii.control,
    backgroundColor: Colors.dangerText,
    justifyContent: 'center',
    alignItems: 'center',
  },
  deleteButtonDisabled: {
    opacity: 0.45,
  },
  deleteButtonText: {
    fontFamily: Typography.bodyFont,
    fontSize: 15,
    fontWeight: '600',
    color: Colors.white,
  },
});
