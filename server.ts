import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PDFDocument } from 'pdf-lib';
import { z } from 'zod';
import {
  claimWorkspacePasscode,
  completeReviewWithAiResult,
  createDeckReviewAndJob,
  createSignedDeckUploadUrl,
  deleteDeckAndReviews,
  downloadStagedDeckPdf,
  failReviewJob,
  getAccessGateStatus,
  getDeckForOwner,
  getJobByReviewForOwner,
  getJobForOwner,
  getReviewForOwner,
  getSharedWorkspaceOwnerId,
  getUserProfile,
  getUserThesis,
  getWorkspaceForUser,
  isDeckDeleted,
  prepareReviewReanalysis,
  readDeckPdfFile,
  removeStagedDeckPdf,
  restoreSampleDecksForUser,
  revokeSession,
  saveReviewRevision,
  saveUserThesis,
  updateJobState,
  updateUserProfile,
  verifyAccessToken,
  verifyWorkspacePasscode,
} from './server/store.ts';
import { analyzePitchDeckWithGemini } from './server/geminiAnalyzer.ts';
import {
  findQualifyingReminderDecks,
  getAutomationState,
  runStaleDealReminderAutomation,
  saveAutomationConfig,
  sendTestWebhookAutomation,
  touchWorkspaceActivity,
  triggerAnalysisCompleteAutomation,
} from './server/automations.ts';
import { MAX_PDF_BYTES, MAX_PDF_PAGES, isValidPdfHeader } from './src/utils/pdfValidation.ts';
import type { DeckLanguage, ReviewOutput, ThesisSnapshot } from './src/types/domain.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);

const app = express();
app.use(express.json({ limit: '30mb' }));

function extractBearerToken(req: express.Request): string | undefined {
  const header = req.headers.authorization;
  if (!header) return undefined;
  if (header.toLowerCase().startsWith('bearer ')) {
    return header.slice(7).trim();
  }
  return undefined;
}

async function requireAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): Promise<void> {
  try {
    const token = extractBearerToken(req);
    const session = await verifyAccessToken(token);
    if (!session || !token) {
      res.status(401).json({ error: 'Authentication required. Please sign in again.' });
      return;
    }
    (req as express.Request & { authUserId: string; authToken: string }).authUserId = session.userId;
    (req as express.Request & { authUserId: string; authToken: string }).authToken = token;
    next();
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Unable to verify authentication session.',
    });
  }
}

function getAuth(req: express.Request): { userId: string; token: string } {
  const r = req as express.Request & { authUserId: string; authToken: string };
  return { userId: r.authUserId, token: r.authToken };
}

function sendRouteError(res: express.Response, err: unknown, fallback: string): void {
  const message = err instanceof Error ? err.message : fallback;
  res.status(500).json({ error: message });
}

// --- Auth Routes ---

app.get('/api/auth/status', async (_req, res) => {
  try {
    const status = await getAccessGateStatus();
    res.json(status);
  } catch (err) {
    sendRouteError(res, err, 'Unable to check workspace access status.');
  }
});

app.post('/api/auth/claim-passcode', async (req, res) => {
  const schema = z.object({ passcode: z.string().min(4).max(64) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Access code must be between 4 and 64 characters.' });
    return;
  }
  try {
    const result = await claimWorkspacePasscode(parsed.data.passcode);
    if (!result.ok) {
      res.status(result.status).json({ error: result.message });
      return;
    }
    res.json({
      sessionToken: result.sessionToken,
      user: result.user,
    });
  } catch (err) {
    sendRouteError(res, err, 'Could not configure workspace access code.');
  }
});

app.post('/api/auth/unlock', async (req, res) => {
  const schema = z.object({ passcode: z.string().min(1) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter the access code to unlock.' });
    return;
  }
  try {
    const result = await verifyWorkspacePasscode(parsed.data.passcode);
    if (!result.ok) {
      res.status(result.status).json({ error: result.message });
      return;
    }
    res.json({
      sessionToken: result.sessionToken,
      user: result.user,
    });
  } catch (err) {
    sendRouteError(res, err, 'Unable to verify access code.');
  }
});

app.post('/api/auth/sign-out', requireAuth, async (req, res) => {
  try {
    const { token } = getAuth(req);
    await revokeSession(token);
    res.json({ ok: true });
  } catch (err) {
    sendRouteError(res, err, 'Sign-out failed.');
  }
});

// --- Workspace & Profile ---

app.get('/api/workspace', requireAuth, async (req, res) => {
  try {
    const { userId } = getAuth(req);
    void touchWorkspaceActivity(userId);
    const data = await getWorkspaceForUser(userId);
    if (!data.profile) {
      res.status(404).json({ error: 'User profile not found.' });
      return;
    }
    res.json(data);
  } catch (err) {
    sendRouteError(res, err, 'Unable to load workspace.');
  }
});

app.post('/api/workspace/restore-samples', requireAuth, async (req, res) => {
  try {
    const { userId } = getAuth(req);
    await restoreSampleDecksForUser(userId);
    const data = await getWorkspaceForUser(userId);
    res.json(data);
  } catch (err) {
    sendRouteError(res, err, 'Unable to restore sample decks.');
  }
});

app.put('/api/profile', requireAuth, async (req, res) => {
  const { userId } = getAuth(req);
  const schema = z.object({
    displayName: z.string().trim().min(1, 'Display name is required.').max(120),
    fundName: z.string().trim().max(120).optional().default(''),
    jobTitle: z.string().trim().max(120).optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid profile fields.' });
    return;
  }
  try {
    const updated = await updateUserProfile(userId, parsed.data);
    if (!updated) {
      res.status(404).json({ error: 'Profile not found.' });
      return;
    }
    res.json({ profile: updated });
  } catch (err) {
    sendRouteError(res, err, 'Unable to save profile.');
  }
});

// --- Thesis ---

app.put('/api/thesis', requireAuth, async (req, res) => {
  const { userId } = getAuth(req);
  const schema = z.object({
    selections: z.object({
      stage: z.string().min(1),
      sector: z.string().min(1),
      geography: z.string().min(1),
    }),
    guidance: z.string().max(1000, 'Written guidance cannot exceed 1,000 characters.'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid thesis criteria.' });
    return;
  }
  try {
    const thesis = await saveUserThesis(userId, parsed.data);
    res.json({ thesis });
  } catch (err) {
    sendRouteError(res, err, 'Unable to save fund thesis.');
  }
});

// --- Background Analysis Pipeline ---

async function runAnalysisPipeline(params: {
  userId: string;
  jobId: string;
  reviewId: string;
  deckId: string;
  pdfBytes: Uint8Array;
  totalPages: number;
  language: DeckLanguage;
  thesis: ThesisSnapshot;
}): Promise<void> {
  try {
    if (await isDeckDeleted(params.deckId)) return;
    await updateJobState(params.jobId, {
      state: 'extracting',
      stageLabel: 'Extracting facts & 1-based page citations',
    });

    if (await isDeckDeleted(params.deckId)) return;
    const output = await analyzePitchDeckWithGemini({
      pdfBytes: params.pdfBytes,
      totalPages: params.totalPages,
      language: params.language,
      thesis: params.thesis,
    });

    if (await isDeckDeleted(params.deckId)) return;
    await updateJobState(params.jobId, {
      state: 'evaluating',
      stageLabel: 'Validating thesis criteria & evidence bounds',
    });

    const saved = await completeReviewWithAiResult(params.reviewId, params.deckId, output);
    if (saved) {
      await updateJobState(params.jobId, {
        state: 'completed',
        stageLabel: 'Review ready',
      });
      try {
        const [deck, review, profile] = await Promise.all([
          getDeckForOwner(params.deckId, params.userId),
          getReviewForOwner(params.reviewId, params.userId),
          getUserProfile(params.userId),
        ]);
        if (deck && review) {
          await triggerAnalysisCompleteAutomation({
            userId: params.userId,
            deck,
            review,
            profile,
          });
        }
      } catch {
        // Automation webhook failures never fail pitch-deck analysis
      }
    }
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : 'Unexpected error while analyzing PDF pitch deck.';
    await failReviewJob(params.reviewId, params.jobId, message);
  }
}

// --- Upload & Analyze ---

app.post('/api/decks/upload-url', requireAuth, async (req, res) => {
  try {
    const { userId } = getAuth(req);
    const upload = await createSignedDeckUploadUrl(userId);
    res.json(upload);
  } catch (err) {
    sendRouteError(res, err, 'Unable to prepare signed PDF upload URL.');
  }
});

app.post('/api/decks/analyze', requireAuth, async (req, res) => {
  const { userId } = getAuth(req);
  const schema = z
    .object({
      filename: z.string().min(1),
      base64Data: z.string().min(1).optional(),
      deckId: z.string().uuid().optional(),
      storageKey: z.string().min(1).optional(),
      language: z.enum(['en', 'es']).default('en'),
      permissionAcknowledged: z.boolean(),
    })
    .refine(
      (val) => Boolean(val.base64Data) || (Boolean(val.deckId) && Boolean(val.storageKey)),
      { message: 'Provide either base64Data or signed storageKey.' }
    );
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid upload payload.' });
    return;
  }
  if (!parsed.data.permissionAcknowledged) {
    res.status(400).json({
      error: 'You must confirm permitted-use acknowledgment before uploading.',
    });
    return;
  }

  let stagedObjectKey: string | undefined;
  let stagedDeckId: string | undefined;

  try {
    const thesis = await getUserThesis(userId);
    if (!thesis) {
      res.status(400).json({
        error: 'Please save your fund thesis criteria before analyzing a pitch deck.',
      });
      return;
    }

    let bytes: Uint8Array;
    if (parsed.data.storageKey && parsed.data.deckId) {
      const expectedKey = `${userId}/${parsed.data.deckId}.pdf`;
      if (parsed.data.storageKey !== expectedKey) {
        res.status(403).json({ error: 'Invalid storage object reference.' });
        return;
      }
      stagedObjectKey = expectedKey;
      stagedDeckId = parsed.data.deckId;
      const downloaded = await downloadStagedDeckPdf(expectedKey);
      if (!downloaded) {
        res.status(400).json({ error: 'Uploaded PDF was not found in private storage.' });
        return;
      }
      bytes = downloaded;
    } else if (parsed.data.base64Data) {
      bytes = Uint8Array.from(Buffer.from(parsed.data.base64Data, 'base64'));
    } else {
      res.status(400).json({ error: 'Invalid upload payload.' });
      return;
    }

    if (bytes.length === 0) {
      if (stagedObjectKey) await removeStagedDeckPdf(stagedObjectKey);
      res.status(400).json({ error: 'Uploaded file is empty.' });
      return;
    }
    if (bytes.length > MAX_PDF_BYTES) {
      if (stagedObjectKey) await removeStagedDeckPdf(stagedObjectKey);
      res.status(400).json({
        error: `PDF exceeds the 20 MB limit (${(bytes.length / (1024 * 1024)).toFixed(2)} MB).`,
      });
      return;
    }
    if (!isValidPdfHeader(bytes)) {
      if (stagedObjectKey) await removeStagedDeckPdf(stagedObjectKey);
      res.status(400).json({
        error: 'Invalid file format. Only standard non-encrypted PDF documents are accepted.',
      });
      return;
    }

    let pageCount = 0;
    try {
      const pdfDoc = await PDFDocument.load(bytes, { ignoreEncryption: false });
      pageCount = pdfDoc.getPageCount();
    } catch (err) {
      if (stagedObjectKey) await removeStagedDeckPdf(stagedObjectKey);
      const msg = err instanceof Error ? err.message : '';
      const isEncrypted = /encrypt/i.test(msg);
      res.status(400).json({
        error: isEncrypted
          ? 'Encrypted or password-protected PDFs cannot be processed. Upload an unencrypted PDF.'
          : 'Could not parse PDF structure. The file may be corrupted or unsupported.',
      });
      return;
    }

    if (pageCount < 1 || pageCount > MAX_PDF_PAGES) {
      if (stagedObjectKey) await removeStagedDeckPdf(stagedObjectKey);
      res.status(400).json({
        error: `PDF has ${pageCount} pages, which exceeds the 40-page limit.`,
      });
      return;
    }

    const { deck, review, job } = await createDeckReviewAndJob({
      ownerId: userId,
      filename: parsed.data.filename,
      sizeBytes: bytes.length,
      pages: pageCount,
      language: parsed.data.language,
      thesis,
      pdfBytes: bytes,
      existingDeckId: stagedDeckId,
      existingObjectKey: stagedObjectKey,
    });

    const pipelinePromise = runAnalysisPipeline({
      userId,
      jobId: job.id,
      reviewId: review.id,
      deckId: deck.id,
      pdfBytes: bytes,
      totalPages: pageCount,
      language: parsed.data.language,
      thesis: review.thesisSnapshot,
    });

    if (process.env.VERCEL) {
      await pipelinePromise;
      const [latestReview, latestJob] = await Promise.all([
        getReviewForOwner(review.id, userId),
        getJobForOwner(job.id, userId),
      ]);
      res.status(202).json({
        deck,
        review: latestReview || review,
        job: latestJob || job,
      });
      return;
    }

    // Dispatch asynchronously while returning persisted review & job IDs immediately
    void pipelinePromise;
    res.status(202).json({ deck, review, job });
  } catch (err) {
    if (stagedObjectKey) await removeStagedDeckPdf(stagedObjectKey);
    sendRouteError(res, err, 'Unable to start deck analysis.');
  }
});

// --- PDF Retrieval (Sample or Uploaded) ---

app.get('/api/decks/:deckId/pdf', requireAuth, async (req, res) => {
  try {
    const { userId } = getAuth(req);
    const deckId = String(req.params.deckId);
    const deck = await getDeckForOwner(deckId, userId);
    if (!deck) {
      res.status(404).json({ error: 'Deck not found or deleted.' });
      return;
    }

    const bytes = await readDeckPdfFile(deck.id, userId);
    if (!bytes) {
      res.status(404).json({ error: 'Original PDF bytes not available.' });
      return;
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Cache-Control', 'no-store');
    res.send(Buffer.from(bytes));
  } catch (err) {
    sendRouteError(res, err, 'Unable to retrieve PDF.');
  }
});

// --- Reviews & Jobs ---

app.get('/api/reviews/:reviewId', requireAuth, async (req, res) => {
  try {
    const { userId } = getAuth(req);
    const reviewId = String(req.params.reviewId);
    const review = await getReviewForOwner(reviewId, userId);
    if (!review) {
      res.status(404).json({ error: 'Review not found or has been deleted.' });
      return;
    }
    const job = await getJobByReviewForOwner(reviewId, userId);
    res.json({ review, job });
  } catch (err) {
    sendRouteError(res, err, 'Unable to fetch review.');
  }
});

app.get('/api/jobs/:jobId', requireAuth, async (req, res) => {
  try {
    const { userId } = getAuth(req);
    const jobId = String(req.params.jobId);
    const job = await getJobForOwner(jobId, userId);
    if (!job) {
      res.status(404).json({ error: 'Job not found or deck was deleted.' });
      return;
    }
    const review = await getReviewForOwner(job.reviewId, userId);
    res.json({ job, review });
  } catch (err) {
    sendRouteError(res, err, 'Unable to fetch job status.');
  }
});

app.put('/api/reviews/:reviewId', requireAuth, async (req, res) => {
  try {
    const { userId } = getAuth(req);
    const reviewId = String(req.params.reviewId);
    const profile = await getUserProfile(userId);
    const authorLabel = profile?.displayName?.trim() || profile?.email || 'Analyst';
    const body = req.body as { output?: ReviewOutput; note?: string };
    if (!body?.output) {
      res.status(400).json({ error: 'Missing review output payload.' });
      return;
    }
    const updated = await saveReviewRevision(
      reviewId,
      userId,
      body.output,
      authorLabel,
      body.note || 'Analyst edits saved.'
    );
    if (!updated) {
      res.status(404).json({ error: 'Review not found or deleted.' });
      return;
    }
    res.json({ review: updated });
  } catch (err) {
    sendRouteError(res, err, 'Unable to save review changes.');
  }
});

app.post('/api/reviews/:reviewId/reanalyze', requireAuth, async (req, res) => {
  try {
    const { userId } = getAuth(req);
    const reviewId = String(req.params.reviewId);
    const thesis = await getUserThesis(userId);
    if (!thesis) {
      res.status(400).json({ error: 'No saved fund thesis found.' });
      return;
    }
    const existing = await getReviewForOwner(reviewId, userId);
    if (!existing) {
      res.status(404).json({ error: 'Review not found.' });
      return;
    }
    if (existing.isSample) {
      res.status(400).json({
        error:
          'Illustrative sample decks have fixed reference citations. Upload a PDF to run live AI analysis.',
      });
      return;
    }
    const prepared = await prepareReviewReanalysis(reviewId, userId, thesis);
    if (!prepared) {
      res.status(404).json({ error: 'Original PDF bytes unavailable for reanalysis.' });
      return;
    }

    const pipelinePromise = runAnalysisPipeline({
      userId,
      jobId: prepared.job.id,
      reviewId: prepared.review.id,
      deckId: prepared.deck.id,
      pdfBytes: prepared.pdfBytes,
      totalPages: prepared.deck.pages,
      language: prepared.deck.language,
      thesis: prepared.review.thesisSnapshot,
    });

    if (process.env.VERCEL) {
      await pipelinePromise;
      const [latestReview, latestJob] = await Promise.all([
        getReviewForOwner(prepared.review.id, userId),
        getJobForOwner(prepared.job.id, userId),
      ]);
      res.status(202).json({
        review: latestReview || prepared.review,
        job: latestJob || prepared.job,
      });
      return;
    }

    void pipelinePromise;
    res.status(202).json({ review: prepared.review, job: prepared.job });
  } catch (err) {
    sendRouteError(res, err, 'Unable to re-evaluate review.');
  }
});

// --- Deletion ---

app.delete('/api/decks/:deckId', requireAuth, async (req, res) => {
  try {
    const { userId } = getAuth(req);
    const deckId = String(req.params.deckId);
    const body = req.body as { confirmFilename?: string };
    const result = await deleteDeckAndReviews(deckId, userId, body?.confirmFilename || '');
    if (!result.ok) {
      res.status(result.status).json({ error: result.message });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    sendRouteError(res, err, 'Unable to delete deck.');
  }
});

// --- Automations & Make.com Webhooks ---

app.get('/api/automations', requireAuth, async (req, res) => {
  try {
    const { userId } = getAuth(req);
    const [state, workspace] = await Promise.all([
      getAutomationState(userId),
      getWorkspaceForUser(userId),
    ]);
    const qualifyingDecks = findQualifyingReminderDecks({
      decks: workspace.decks,
      reviews: workspace.reviews,
      reminderDays: state.config.reminderDays,
    });
    res.json({
      config: { ...state.config, webhookUrl: '' },
      runs: state.runs,
      qualifyingDecks,
    });
  } catch (err) {
    sendRouteError(res, err, 'Unable to load automation settings.');
  }
});

app.put('/api/automations', requireAuth, async (req, res) => {
  const { userId } = getAuth(req);
  const schema = z.object({
    webhookUrl: z.string().max(1000).optional(),
    notifyOnAnalysis: z.boolean(),
    staleReminderEnabled: z.boolean(),
    reminderDays: z.number().int().min(0).max(90),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid automation settings.' });
    return;
  }
  try {
    const existing = await getAutomationState(userId);
    const saved = await saveAutomationConfig(userId, {
      webhookUrl: parsed.data.webhookUrl ?? existing.config.webhookUrl,
      notifyOnAnalysis: parsed.data.notifyOnAnalysis,
      staleReminderEnabled: parsed.data.staleReminderEnabled,
      reminderDays: parsed.data.reminderDays,
    });
    if (!saved.ok) {
      res.status(400).json({ error: saved.message });
      return;
    }
    const [state, workspace] = await Promise.all([
      getAutomationState(userId),
      getWorkspaceForUser(userId),
    ]);
    const qualifyingDecks = findQualifyingReminderDecks({
      decks: workspace.decks,
      reviews: workspace.reviews,
      reminderDays: saved.config.reminderDays,
    });
    res.json({
      config: { ...saved.config, webhookUrl: '' },
      runs: state.runs,
      qualifyingDecks,
    });
  } catch (err) {
    sendRouteError(res, err, 'Unable to save automation settings.');
  }
});

app.post('/api/automations/run-reminders', requireAuth, async (req, res) => {
  try {
    const { userId } = getAuth(req);
    const workspace = await getWorkspaceForUser(userId);
    const { run, runs } = await runStaleDealReminderAutomation({
      userId,
      trigger: 'manual_check',
      decks: workspace.decks,
      reviews: workspace.reviews,
      profile: workspace.profile,
    });
    const state = await getAutomationState(userId);
    const qualifyingDecks = findQualifyingReminderDecks({
      decks: workspace.decks,
      reviews: workspace.reviews,
      reminderDays: state.config.reminderDays,
    });
    res.json({ run, runs, qualifyingDecks });
  } catch (err) {
    sendRouteError(res, err, 'Unable to run reminder automation.');
  }
});

app.post('/api/automations/test-webhook', requireAuth, async (req, res) => {
  try {
    const { userId } = getAuth(req);
    const profile = await getUserProfile(userId);
    const { run, runs } = await sendTestWebhookAutomation({ userId, profile });
    res.json({ run, runs });
  } catch (err) {
    sendRouteError(res, err, 'Unable to send test webhook.');
  }
});

app.all('/api/automations/cron', async (req, res) => {
  try {
    const cronSecret = process.env.CRON_SECRET?.trim();
    const bearer = extractBearerToken(req);
    const session = bearer ? await verifyAccessToken(bearer) : null;
    const isVercelCron =
      Boolean(process.env.VERCEL) &&
      (req.headers['x-vercel-cron'] === '1' ||
        String(req.headers['user-agent'] || '').startsWith('vercel-cron/'));

    if (cronSecret) {
      if (bearer !== cronSecret && !session) {
        res.status(401).json({ error: 'Unauthorized cron invocation.' });
        return;
      }
    } else if (!isVercelCron && !session) {
      res.status(401).json({ error: 'Authentication or Vercel Cron header required.' });
      return;
    }

    const userId = session?.userId || (await getSharedWorkspaceOwnerId());
    const [state, workspace] = await Promise.all([
      getAutomationState(userId),
      getWorkspaceForUser(userId),
    ]);

    if (!state.config.staleReminderEnabled) {
      res.json({ ok: true, skipped: true, reason: 'Stale deal reminder automation is paused.' });
      return;
    }

    const { run } = await runStaleDealReminderAutomation({
      userId,
      trigger: 'scheduled_cron',
      decks: workspace.decks,
      reviews: workspace.reviews,
      profile: workspace.profile,
    });
    res.json({ ok: true, run });
  } catch (err) {
    sendRouteError(res, err, 'Scheduled automation run failed.');
  }
});

// --- Frontend Dev / Prod Serving ---

async function startServer(): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Thesis server listening on http://localhost:${PORT}`);
  });
}

if (!process.env.VERCEL) {
  void startServer();
}

export default app;

