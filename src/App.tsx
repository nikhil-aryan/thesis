import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Colors, Radii, TouchTarget, Typography } from './theme/tokens';
import type {
  AppRoute,
  DeckRecord,
  FundThesis,
  ReviewRecord,
  UserProfile,
} from './types/domain';
import {
  deleteDeck,
  fetchWorkspace,
  getStoredSessionToken,
  restoreSampleDecks,
  setStoredSessionToken,
  signOutSession,
} from './services/api';
import { validateReturnRoute } from './utils/pdfValidation';
import { TopNavBar } from './components/TopNavBar';
import { DeleteDeckModal } from './components/DeleteDeckModal';
import { SignInScreen } from './screens/SignInScreen';
import { ProfileScreen } from './screens/ProfileScreen';
import { WorkspaceScreen } from './screens/WorkspaceScreen';
import { ThesisScreen } from './screens/ThesisScreen';
import { UploadScreen } from './screens/UploadScreen';
import { ReviewScreen } from './screens/ReviewScreen';
import { DataScreen } from './screens/DataScreen';

function parsePathToRoute(pathname: string, search: string): AppRoute {
  const clean = pathname.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(search);
  const returnToParam = params.get('returnTo');

  if (clean === '/' || clean === '/sign-in') {
    return {
      name: 'sign-in',
      returnTo: returnToParam ? validateReturnRoute(returnToParam) : undefined,
    };
  }
  if (clean === '/app/profile') return { name: 'profile' };
  if (clean === '/app/thesis') return { name: 'thesis' };
  if (clean === '/app/upload') return { name: 'upload' };
  if (clean === '/app/data') return { name: 'data' };
  if (clean.startsWith('/app/reviews/')) {
    const reviewId = decodeURIComponent(clean.slice('/app/reviews/'.length));
    if (reviewId) return { name: 'review', reviewId };
  }
  if (clean === '/app') return { name: 'workspace' };

  return { name: 'workspace' };
}

function routeToUrl(route: AppRoute): string {
  switch (route.name) {
    case 'sign-in':
      return route.returnTo && route.returnTo !== '/app'
        ? `/sign-in?returnTo=${encodeURIComponent(route.returnTo)}`
        : '/sign-in';
    case 'profile':
      return '/app/profile';
    case 'workspace':
      return '/app';
    case 'thesis':
      return '/app/thesis';
    case 'upload':
      return '/app/upload';
    case 'review':
      return `/app/reviews/${encodeURIComponent(route.reviewId)}`;
    case 'data':
      return '/app/data';
  }
}

export default function App() {
  const initialRoute =
    Platform.OS === 'web' && typeof window !== 'undefined'
      ? parsePathToRoute(window.location.pathname, window.location.search)
      : ({ name: 'sign-in' } as AppRoute);

  const [route, setRoute] = useState<AppRoute>(initialRoute);
  const [bootstrapping, setBootstrapping] = useState(true);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isFirstSignIn, setIsFirstSignIn] = useState(false);
  const [thesis, setThesis] = useState<FundThesis | null>(null);
  const [decks, setDecks] = useState<DeckRecord[]>([]);
  const [reviews, setReviews] = useState<ReviewRecord[]>([]);

  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [pendingNavigation, setPendingNavigation] = useState<AppRoute | null>(null);

  const [deckToDelete, setDeckToDelete] = useState<DeckRecord | null>(null);
  const [deletingDeck, setDeletingDeck] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const commitRoute = useCallback((nextRoute: AppRoute, replace = false) => {
    setRoute(nextRoute);
    setHasUnsavedChanges(false);
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const nextUrl = routeToUrl(nextRoute);
      if (replace) {
        window.history.replaceState(null, '', nextUrl);
      } else {
        window.history.pushState(null, '', nextUrl);
      }
    }
  }, []);

  const navigate = useCallback(
    (nextRoute: AppRoute) => {
      if (hasUnsavedChanges) {
        setPendingNavigation(nextRoute);
        return;
      }
      commitRoute(nextRoute);
    },
    [hasUnsavedChanges, commitRoute]
  );

  const loadAuthenticatedWorkspace = useCallback(async () => {
    const data = await fetchWorkspace();
    setProfile(data.profile);
    setThesis(data.thesis);
    setDecks(data.decks);
    setReviews(data.reviews);
    return data;
  }, []);

  // Bootstrap session from stored Bearer token
  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      const token = getStoredSessionToken();
      if (!token) {
        if (!cancelled) {
          if (initialRoute.name !== 'sign-in') {
            const targetReturn = validateReturnRoute(routeToUrl(initialRoute));
            commitRoute({ name: 'sign-in', returnTo: targetReturn }, true);
          } else {
            commitRoute(initialRoute, true);
          }
          setBootstrapping(false);
        }
        return;
      }

      try {
        await loadAuthenticatedWorkspace();
        if (cancelled) return;
        if (initialRoute.name === 'sign-in') {
          commitRoute(
            initialRoute.returnTo
              ? parsePathToRoute(initialRoute.returnTo, '')
              : { name: 'workspace' },
            true
          );
        } else {
          commitRoute(initialRoute, true);
        }
      } catch {
        setStoredSessionToken(null);
        if (!cancelled) {
          const targetReturn =
            initialRoute.name !== 'sign-in'
              ? validateReturnRoute(routeToUrl(initialRoute))
              : undefined;
          commitRoute({ name: 'sign-in', returnTo: targetReturn }, true);
        }
      } finally {
        if (!cancelled) setBootstrapping(false);
      }
    }

    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, []);

  // Browser back/forward sync
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onPopState = () => {
      const next = parsePathToRoute(window.location.pathname, window.location.search);
      if (!profile && next.name !== 'sign-in') {
        commitRoute(
          { name: 'sign-in', returnTo: validateReturnRoute(routeToUrl(next)) },
          true
        );
        return;
      }
      setRoute(next);
      setHasUnsavedChanges(false);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [profile, commitRoute]);

  const handleAuthenticated = async (result: {
    sessionToken: string;
    user: UserProfile;
    isFirstSignIn: boolean;
    returnTo?: string;
  }) => {
    setIsFirstSignIn(result.isFirstSignIn);
    await loadAuthenticatedWorkspace();

    if (result.isFirstSignIn) {
      commitRoute({ name: 'profile' });
      return;
    }

    if (result.returnTo) {
      const safePath = validateReturnRoute(result.returnTo);
      commitRoute(parsePathToRoute(safePath, ''));
      return;
    }

    commitRoute({ name: 'workspace' });
  };

  const handleSignOut = async () => {
    await signOutSession();
    setProfile(null);
    setThesis(null);
    setDecks([]);
    setReviews([]);
    setIsFirstSignIn(false);
    setHasUnsavedChanges(false);
    commitRoute({ name: 'sign-in' }, true);
  };

  const handleConfirmDeleteDeck = async (deck: DeckRecord, typedFilename: string) => {
    setDeletingDeck(true);
    setDeleteError(null);
    try {
      await deleteDeck(deck.id, typedFilename);
      setDecks((prev) => prev.filter((d) => d.id !== deck.id));
      setReviews((prev) => prev.filter((r) => r.deckId !== deck.id));
      setDeckToDelete(null);

      if (route.name === 'review' && route.reviewId === deck.reviewId) {
        commitRoute({ name: 'workspace' });
      }
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : 'Unable to delete deck.'
      );
    } finally {
      setDeletingDeck(false);
    }
  };

  const handleRestoreSamples = async () => {
    const data = await restoreSampleDecks();
    setDecks(data.decks);
    setReviews(data.reviews);
  };

  if (bootstrapping) {
    return (
      <View style={styles.bootScreen}>
        <ActivityIndicator size="small" color={Colors.primary} />
        <Text style={styles.bootText}>Loading Thesis Screening…</Text>
      </View>
    );
  }

  // Unauthenticated private route protection
  if (!profile || route.name === 'sign-in') {
    return (
      <SignInScreen
        returnTo={route.name === 'sign-in' ? route.returnTo : undefined}
        onAuthenticated={(res) => void handleAuthenticated(res)}
      />
    );
  }

  const activeDeckForReview =
    route.name === 'review'
      ? decks.find((d) => d.reviewId === route.reviewId) ?? null
      : null;

  return (
    <View style={styles.appShell}>
      <TopNavBar currentRoute={route} profile={profile} onNavigate={navigate} />

      <View style={styles.contentArea}>
        {route.name === 'profile' ? (
          <ProfileScreen
            profile={profile}
            isFirstSignIn={isFirstSignIn}
            onProfileSaved={(updated) => {
              setProfile(updated);
              setIsFirstSignIn(false);
              setHasUnsavedChanges(false);
            }}
            onContinueToWorkspace={() => navigate({ name: 'workspace' })}
            onSignOut={() => void handleSignOut()}
            onDirtyChange={setHasUnsavedChanges}
          />
        ) : null}

        {route.name === 'workspace' ? (
          <WorkspaceScreen
            thesis={thesis}
            decks={decks}
            reviews={reviews}
            onOpenReview={(reviewId) => navigate({ name: 'review', reviewId })}
            onNavigateUpload={() =>
              navigate(thesis ? { name: 'upload' } : { name: 'thesis' })
            }
            onNavigateThesis={() => navigate({ name: 'thesis' })}
            onRequestDeleteDeck={(deck) => {
              setDeleteError(null);
              setDeckToDelete(deck);
            }}
            onRestoreSamples={() => void handleRestoreSamples()}
          />
        ) : null}

        {route.name === 'thesis' ? (
          <ThesisScreen
            thesis={thesis}
            onThesisSaved={(updated) => {
              setThesis(updated);
              setHasUnsavedChanges(false);
            }}
            onNavigateUpload={() => navigate({ name: 'upload' })}
            onDirtyChange={setHasUnsavedChanges}
          />
        ) : null}

        {route.name === 'upload' ? (
          <UploadScreen
            thesis={thesis}
            onNavigateThesis={() => navigate({ name: 'thesis' })}
            onAnalysisStarted={({ deck, review }) => {
              setDecks((prev) => [deck, ...prev]);
              setReviews((prev) => [review, ...prev]);
              commitRoute({ name: 'review', reviewId: review.id });
            }}
          />
        ) : null}

        {route.name === 'review' ? (
          <ReviewScreen
            reviewId={route.reviewId}
            activeThesis={thesis}
            deck={activeDeckForReview}
            onReviewUpdated={(updated) => {
              setReviews((prev) => {
                const exists = prev.some((r) => r.id === updated.id);
                if (!exists) return [updated, ...prev];
                return prev.map((r) => (r.id === updated.id ? updated : r));
              });
            }}
            onRequestDeleteDeck={(deck) => {
              setDeleteError(null);
              setDeckToDelete(deck);
            }}
            onBackToWorkspace={() => navigate({ name: 'workspace' })}
            onDirtyChange={setHasUnsavedChanges}
          />
        ) : null}

        {route.name === 'data' ? (
          <DataScreen
            decks={decks}
            onRequestDeleteDeck={(deck) => {
              setDeleteError(null);
              setDeckToDelete(deck);
            }}
          />
        ) : null}
      </View>

      {/* Named-Deck Deletion Confirmation Modal */}
      <DeleteDeckModal
        deck={deckToDelete}
        isDeleting={deletingDeck}
        errorMessage={deleteError}
        onCancel={() => {
          if (!deletingDeck) {
            setDeckToDelete(null);
            setDeleteError(null);
          }
        }}
        onConfirmDelete={(deck, typedFilename) =>
          void handleConfirmDeleteDeck(deck, typedFilename)
        }
      />

      {/* Unsaved-Changes Navigation Guard Modal */}
      <Modal
        visible={Boolean(pendingNavigation)}
        transparent
        animationType="fade"
        onRequestClose={() => setPendingNavigation(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalPanel}>
            <Text style={styles.modalTitle}>Discard unsaved changes?</Text>
            <Text style={styles.modalBody}>
              You have unsaved edits on this screen. Stay to save your changes, or discard
              them and continue.
            </Text>
            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setPendingNavigation(null)}
                style={styles.secondaryButton}
                accessibilityRole="button"
              >
                <Text style={styles.secondaryButtonText}>Stay on Page</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  const target = pendingNavigation;
                  setPendingNavigation(null);
                  if (target) commitRoute(target);
                }}
                style={styles.primaryButton}
                accessibilityRole="button"
              >
                <Text style={styles.primaryButtonText}>Discard & Continue</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  appShell: {
    flex: 1,
    backgroundColor: Colors.canvas,
  },
  contentArea: {
    flex: 1,
  },
  bootScreen: {
    flex: 1,
    backgroundColor: Colors.canvas,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  bootText: {
    fontFamily: Typography.bodyFont,
    fontSize: 15,
    color: Colors.textSecondary,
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
    maxWidth: 440,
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
  primaryButton: {
    minHeight: TouchTarget.minHeight,
    borderRadius: Radii.control,
    backgroundColor: Colors.primary,
    paddingHorizontal: 18,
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
});
