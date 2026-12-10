import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { ChevronLeft, ChevronRight, ZoomIn, ZoomOut } from 'lucide-react';
import { Colors, Radii, TouchTarget, Typography } from '../theme/tokens';
import { fetchDeckPdfBytes } from '../services/api';

if (Platform.OS === 'web') {
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
}

interface PdfViewerPaneProps {
  deckId: string;
  filename: string;
  totalPages: number;
  currentPage: number;
  highlightedCitationLabel?: string | null;
  hasVisualOnlyWarning?: boolean;
  shortcutsEnabled?: boolean;
  onPageChange: (page: number) => void;
}

const ZOOM_LEVELS = [0.75, 1.0, 1.25, 1.5] as const;

export const PdfViewerPane: React.FC<PdfViewerPaneProps> = ({
  deckId,
  filename,
  totalPages,
  currentPage,
  highlightedCitationLabel,
  hasVisualOnlyWarning,
  shortcutsEnabled = true,
  onPageChange,
}) => {
  const [zoomIndex, setZoomIndex] = useState(1); // 1.0x default
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [docPageCount, setDocPageCount] = useState(totalPages);
  const [loading, setLoading] = useState(true);
  const [renderingPage, setRenderingPage] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const canvasScrollRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const pageStripRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const renderTaskRef = useRef<{ cancel: () => void } | null>(null);

  const zoom = ZOOM_LEVELS[zoomIndex];

  useEffect(() => {
    let cancelled = false;
    let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;
    let loadedDoc: pdfjsLib.PDFDocumentProxy | null = null;

    async function loadPdf() {
      setLoading(true);
      setError(null);
      try {
        const bytes = await fetchDeckPdfBytes(deckId);
        if (cancelled) return;
        loadingTask = pdfjsLib.getDocument({ data: bytes });
        loadedDoc = await loadingTask.promise;
        if (cancelled) {
          void loadedDoc.cleanup();
          return;
        }
        setPdfDoc(loadedDoc);
        setDocPageCount(loadedDoc.numPages);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : 'Unable to load original PDF document.'
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadPdf();

    return () => {
      cancelled = true;
      if (loadedDoc) {
        void loadedDoc.cleanup();
      }
      if (loadingTask) {
        void loadingTask.destroy();
      }
    };
  }, [deckId]);

  useEffect(() => {
    if (Platform.OS !== 'web' || !pdfDoc || !canvasRef.current) return;

    let cancelled = false;
    const clamped = Math.max(1, Math.min(currentPage, pdfDoc.numPages));

    async function renderPage() {
      if (!pdfDoc || !canvasRef.current) return;
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {
          // Ignore cancel error
        }
      }

      setRenderingPage(true);
      try {
        const page = await pdfDoc.getPage(clamped);
        if (cancelled || !canvasRef.current) return;

        const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
        const viewport = page.getViewport({ scale: 1.15 * zoom });
        const canvas = canvasRef.current;
        const context = canvas.getContext('2d');
        if (!context) return;

        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        const renderContext = {
          canvas,
          canvasContext: context,
          transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
          viewport,
        };

        const task = page.render(renderContext);
        renderTaskRef.current = task;
        await task.promise;
      } catch (err) {
        const name = err instanceof Error ? err.name : '';
        if (name !== 'RenderingCancelledException' && !cancelled) {
          setError('Could not render this PDF page.');
        }
      } finally {
        if (!cancelled) setRenderingPage(false);
      }
    }

    void renderPage();

    return () => {
      cancelled = true;
    };
  }, [pdfDoc, currentPage, zoom]);

  const effectivePages = docPageCount || totalPages || 1;
  const safePage = Math.max(1, Math.min(currentPage, effectivePages));

  useEffect(() => {
    canvasScrollRef.current?.scrollTo({ x: 0, y: 0, animated: false });
    if (pageStripRef.current) {
      const targetX = Math.max(0, (safePage - 3) * 50);
      pageStripRef.current.scrollTo({ x: targetX, animated: true });
    }
  }, [safePage]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined' || !shortcutsEnabled) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }

      const active = document.activeElement as HTMLElement | null;
      if (active) {
        const tag = active.tagName;
        if (
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          active.isContentEditable
        ) {
          return;
        }
      }

      if (event.key === 'ArrowLeft') {
        if (safePage > 1) {
          event.preventDefault();
          onPageChange(safePage - 1);
        }
      } else if (event.key === 'ArrowRight') {
        if (safePage < effectivePages) {
          event.preventDefault();
          onPageChange(safePage + 1);
        }
      } else if (event.key === '=' || event.key === '+') {
        event.preventDefault();
        setZoomIndex((z) => Math.min(ZOOM_LEVELS.length - 1, z + 1));
      } else if (event.key === '-') {
        event.preventDefault();
        setZoomIndex((z) => Math.max(0, z - 1));
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [shortcutsEnabled, safePage, effectivePages, onPageChange]);

  return (
    <View style={styles.container}>
      {/* Viewer Toolbar */}
      <View style={styles.toolbar}>
        <View style={styles.toolbarLeft}>
          <Text style={styles.filenameText} numberOfLines={1}>
            {filename}
          </Text>
          <Text style={styles.pageCounterText}>
            Page {safePage} of {effectivePages}
          </Text>
        </View>

        <View style={styles.toolbarControls}>
          <Pressable
            onPress={() => onPageChange(Math.max(1, safePage - 1))}
            disabled={safePage <= 1}
            style={[styles.iconButton, safePage <= 1 && styles.buttonDisabled]}
            accessibilityRole="button"
            accessibilityLabel="Previous PDF page"
          >
            <ChevronLeft size={18} color={Colors.primary} />
          </Pressable>

          <Pressable
            onPress={() => onPageChange(Math.min(effectivePages, safePage + 1))}
            disabled={safePage >= effectivePages}
            style={[
              styles.iconButton,
              safePage >= effectivePages && styles.buttonDisabled,
            ]}
            accessibilityRole="button"
            accessibilityLabel="Next PDF page"
          >
            <ChevronRight size={18} color={Colors.primary} />
          </Pressable>

          <View style={styles.dividerVertical} />

          <Pressable
            onPress={() => setZoomIndex((z) => Math.max(0, z - 1))}
            disabled={zoomIndex <= 0}
            style={[styles.iconButton, zoomIndex <= 0 && styles.buttonDisabled]}
            accessibilityRole="button"
            accessibilityLabel="Zoom out PDF"
          >
            <ZoomOut size={18} color={Colors.primary} />
          </Pressable>

          <Text style={styles.zoomLabel}>{Math.round(zoom * 100)}%</Text>

          <Pressable
            onPress={() => setZoomIndex((z) => Math.min(ZOOM_LEVELS.length - 1, z + 1))}
            disabled={zoomIndex >= ZOOM_LEVELS.length - 1}
            style={[
              styles.iconButton,
              zoomIndex >= ZOOM_LEVELS.length - 1 && styles.buttonDisabled,
            ]}
            accessibilityRole="button"
            accessibilityLabel="Zoom in PDF"
          >
            <ZoomIn size={18} color={Colors.primary} />
          </Pressable>
        </View>
      </View>

      {/* Active citation or visual-only warning strip */}
      {highlightedCitationLabel ? (
        <View style={styles.citationBanner}>
          <Text style={styles.citationBannerText}>
            Viewing citation for {highlightedCitationLabel} · Page {safePage}
          </Text>
        </View>
      ) : null}

      {hasVisualOnlyWarning ? (
        <View style={styles.visualNoticeBanner}>
          <Text style={styles.visualNoticeText}>
            Visual-only evidence flagged: verify chart values directly on the original slide.
          </Text>
        </View>
      ) : null}

      {/* Page Quick Selector Strip */}
      <ScrollView
        ref={pageStripRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.pageStrip}
        contentContainerStyle={styles.pageStripContent}
      >
        {Array.from({ length: effectivePages }, (_, i) => i + 1).map((pageNum) => {
          const active = pageNum === safePage;
          return (
            <Pressable
              key={pageNum}
              onPress={() => onPageChange(pageNum)}
              style={[styles.pageChip, active && styles.pageChipActive]}
              accessibilityRole="button"
              accessibilityLabel={`Go to page ${pageNum}`}
            >
              <Text style={[styles.pageChipText, active && styles.pageChipTextActive]}>
                p.{pageNum}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Canvas Viewport */}
      <ScrollView
        ref={canvasScrollRef}
        style={styles.canvasScroll}
        contentContainerStyle={styles.canvasScrollContent}
        horizontal={zoom > 1}
      >
        {loading ? (
          <View style={styles.stateBox}>
            <ActivityIndicator size="small" color={Colors.primary} />
            <Text style={styles.stateText}>Loading original PDF…</Text>
          </View>
        ) : error ? (
          <View style={styles.stateBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : Platform.OS === 'web' ? (
          <View style={styles.canvasCard}>
            {renderingPage ? (
              <View style={styles.renderingOverlay}>
                <ActivityIndicator size="small" color={Colors.primary} />
              </View>
            ) : null}
            <canvas ref={canvasRef} style={{ display: 'block', maxWidth: '100%', height: 'auto' }} />
          </View>
        ) : (
          <View style={styles.stateBox}>
            <Text style={styles.stateText}>
              Native PDF page {safePage} of {effectivePages} ready for inspection.
            </Text>
          </View>
        )}
      </ScrollView>

      {Platform.OS === 'web' ? (
        <View style={styles.shortcutFooter}>
          <Text style={styles.shortcutFooterText}>
            Shortcuts: ← / → turn pages · + / − zoom
          </Text>
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: Colors.surface,
    borderRadius: Radii.panel,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
    flex: 1,
  },
  toolbar: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    backgroundColor: Colors.surfaceMuted,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  toolbarLeft: {
    flexShrink: 1,
    gap: 2,
  },
  filenameText: {
    fontFamily: Typography.bodyFont,
    fontSize: 14,
    fontWeight: '700',
    color: Colors.primary,
  },
  pageCounterText: {
    fontFamily: Typography.bodyFont,
    fontSize: 13,
    color: Colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  toolbarControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  iconButton: {
    minWidth: TouchTarget.minWidth,
    minHeight: TouchTarget.minHeight,
    borderRadius: Radii.control,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonDisabled: {
    opacity: 0.4,
  },
  dividerVertical: {
    width: 1,
    height: 24,
    backgroundColor: Colors.border,
    marginHorizontal: 2,
  },
  zoomLabel: {
    fontFamily: Typography.bodyFont,
    fontSize: 13,
    fontWeight: '600',
    color: Colors.primary,
    minWidth: 44,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  citationBanner: {
    backgroundColor: Colors.matchesBg,
    borderBottomWidth: 1,
    borderBottomColor: Colors.matchesBorder,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  citationBannerText: {
    fontFamily: Typography.bodyFont,
    fontSize: 13,
    fontWeight: '600',
    color: Colors.matchesText,
  },
  visualNoticeBanner: {
    backgroundColor: Colors.unclearBg,
    borderBottomWidth: 1,
    borderBottomColor: Colors.unclearBorder,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  visualNoticeText: {
    fontFamily: Typography.bodyFont,
    fontSize: 13,
    fontWeight: '500',
    color: Colors.unclearText,
  },
  pageStrip: {
    maxHeight: 54,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    backgroundColor: Colors.canvas,
  },
  pageStripContent: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    gap: 6,
    alignItems: 'center',
  },
  pageChip: {
    minHeight: TouchTarget.minHeight,
    minWidth: TouchTarget.minWidth,
    paddingHorizontal: 10,
    borderRadius: Radii.control,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  pageChipText: {
    fontFamily: Typography.bodyFont,
    fontSize: 13,
    fontWeight: '600',
    color: Colors.primary,
    fontVariant: ['tabular-nums'],
  },
  pageChipTextActive: {
    color: Colors.primaryText,
  },
  canvasScroll: {
    flex: 1,
    backgroundColor: Colors.surfaceRecessed,
    minHeight: 280,
  },
  canvasScrollContent: {
    padding: 16,
    alignItems: 'center',
    justifyContent: 'center',
    flexGrow: 1,
  },
  canvasCard: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.border,
    position: 'relative',
  },
  renderingOverlay: {
    position: 'absolute',
    top: 8,
    right: 8,
    zIndex: 2,
    backgroundColor: Colors.surface,
    padding: 6,
    borderRadius: Radii.control,
  },
  stateBox: {
    padding: 28,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  stateText: {
    fontFamily: Typography.bodyFont,
    fontSize: 14,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  errorText: {
    fontFamily: Typography.bodyFont,
    fontSize: 14,
    color: Colors.dangerText,
    textAlign: 'center',
  },
  shortcutFooter: {
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    backgroundColor: Colors.surfaceMuted,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  shortcutFooterText: {
    fontFamily: Typography.bodyFont,
    fontSize: 12,
    color: Colors.textSecondary,
  },
});
