import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import type {
  AutomationConfig,
  AutomationMatchedDeck,
  AutomationRun,
  DeckRecord,
  ReviewRecord,
  UserProfile,
} from '../src/types/domain.ts';
import { buildFounderFollowUpEmail } from '../src/utils/followUpExport.ts';
import { countCriteriaStatuses } from '../src/utils/pdfValidation.ts';
import { formatSupabaseError, getSupabaseAdmin } from './supabase.ts';

const MAX_STORED_RUNS = 25;

export const DEFAULT_AUTOMATION_CONFIG: AutomationConfig = {
  webhookUrl: '',
  notifyOnAnalysis: true,
  staleReminderEnabled: true,
  reminderDays: 7,
  updatedAt: new Date(0).toISOString(),
};

function isPrivateOrReservedIp(ip: string): boolean {
  if (!net.isIP(ip)) return true;

  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }

  const lower = ip.toLowerCase();
  if (
    lower === '::' ||
    lower === '::1' ||
    lower.startsWith('fc') ||
    lower.startsWith('fd') ||
    lower.startsWith('fe80') ||
    lower.startsWith('::ffff:127.') ||
    lower.startsWith('::ffff:10.') ||
    lower.startsWith('::ffff:192.168.') ||
    lower.startsWith('::ffff:169.254.')
  ) {
    return true;
  }
  return false;
}

export async function validateSafeWebhookUrl(
  rawUrl: string
): Promise<{ ok: true; url: string } | { ok: false; message: string }> {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { ok: true, url: '' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, message: 'Enter a valid HTTPS webhook URL (for example, https://hook.eu2.make.com/...).' };
  }

  if (parsed.protocol !== 'https:') {
    return { ok: false, message: 'Webhook URL must use HTTPS.' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, message: 'Webhook URL must not contain embedded credentials.' };
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return { ok: false, message: 'Local or internal hostnames cannot be used as webhook destinations.' };
  }

  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      return { ok: false, message: 'Private or reserved IP addresses are not permitted.' };
    }
    return { ok: true, url: parsed.toString() };
  }

  try {
    const records = await dns.lookup(host, { all: true });
    if (!records || records.length === 0) {
      return { ok: false, message: 'Could not resolve webhook hostname.' };
    }
    for (const rec of records) {
      if (isPrivateOrReservedIp(rec.address)) {
        return { ok: false, message: 'Webhook hostname resolves to a private network address.' };
      }
    }
  } catch {
    return { ok: false, message: 'Unable to verify webhook hostname DNS resolution.' };
  }

  return { ok: true, url: parsed.toString() };
}

const lastActivityTouchMap = new Map<string, number>();

export async function touchWorkspaceActivity(userId: string): Promise<void> {
  const now = Date.now();
  const prev = lastActivityTouchMap.get(userId) ?? 0;
  if (now - prev < 60 * 60 * 1000) return;
  lastActivityTouchMap.set(userId, now);

  try {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin.auth.admin.getUserById(userId);
    if (error || !data?.user) return;
    const existingMeta = (data.user.user_metadata || {}) as Record<string, unknown>;
    await admin.auth.admin.updateUserById(userId, {
      user_metadata: {
        ...existingMeta,
        last_active_at: new Date(now).toISOString(),
      },
    });
  } catch {
    // Non-blocking activity touch
  }
}

function resolveServerWebhookUrl(configUrl: string): string {
  const envUrl = process.env.MAKE_WEBHOOK_URL?.trim();
  if (envUrl) return envUrl;
  return configUrl.trim();
}

export async function getAutomationState(userId: string): Promise<{
  config: AutomationConfig;
  runs: AutomationRun[];
  lastActiveAt: string | null;
}> {
  const admin = getSupabaseAdmin();
  const { data, error } = await admin.auth.admin.getUserById(userId);
  if (error || !data?.user) {
    throw formatSupabaseError(error, 'reading automation configuration');
  }

  const meta = (data.user.user_metadata || {}) as {
    automation_config?: Partial<AutomationConfig>;
    automation_runs?: AutomationRun[];
    last_active_at?: string;
  };

  const config: AutomationConfig = {
    webhookUrl: typeof meta.automation_config?.webhookUrl === 'string'
      ? meta.automation_config.webhookUrl
      : '',
    notifyOnAnalysis:
      typeof meta.automation_config?.notifyOnAnalysis === 'boolean'
        ? meta.automation_config.notifyOnAnalysis
        : true,
    staleReminderEnabled:
      typeof meta.automation_config?.staleReminderEnabled === 'boolean'
        ? meta.automation_config.staleReminderEnabled
        : true,
    reminderDays:
      typeof meta.automation_config?.reminderDays === 'number' &&
      meta.automation_config.reminderDays >= 0
        ? meta.automation_config.reminderDays
        : 7,
    updatedAt: meta.automation_config?.updatedAt || new Date().toISOString(),
  };

  const runs = Array.isArray(meta.automation_runs) ? meta.automation_runs : [];
  const lastActiveAt = typeof meta.last_active_at === 'string' ? meta.last_active_at : null;
  return { config, runs, lastActiveAt };
}

export async function saveAutomationConfig(
  userId: string,
  input: {
    webhookUrl: string;
    notifyOnAnalysis: boolean;
    staleReminderEnabled: boolean;
    reminderDays: number;
  }
): Promise<{ ok: true; config: AutomationConfig } | { ok: false; message: string }> {
  const urlCheck = await validateSafeWebhookUrl(input.webhookUrl);
  if (!urlCheck.ok) {
    return { ok: false, message: urlCheck.message };
  }

  const admin = getSupabaseAdmin();
  const { data, error } = await admin.auth.admin.getUserById(userId);
  if (error || !data?.user) {
    throw formatSupabaseError(error, 'loading user metadata for automations');
  }

  const existingMeta = (data.user.user_metadata || {}) as Record<string, unknown>;
  const nextConfig: AutomationConfig = {
    webhookUrl: urlCheck.url,
    notifyOnAnalysis: Boolean(input.notifyOnAnalysis),
    staleReminderEnabled: Boolean(input.staleReminderEnabled),
    reminderDays: Math.max(0, Math.min(90, Math.round(input.reminderDays))),
    updatedAt: new Date().toISOString(),
  };

  const { error: updateErr } = await admin.auth.admin.updateUserById(userId, {
    user_metadata: {
      ...existingMeta,
      automation_config: nextConfig,
    },
  });

  if (updateErr) {
    throw formatSupabaseError(updateErr, 'saving automation settings');
  }

  return { ok: true, config: nextConfig };
}

async function appendAutomationRun(userId: string, run: AutomationRun): Promise<AutomationRun[]> {
  const admin = getSupabaseAdmin();
  const { data, error } = await admin.auth.admin.getUserById(userId);
  if (error || !data?.user) {
    throw formatSupabaseError(error, 'recording automation run');
  }

  const existingMeta = (data.user.user_metadata || {}) as Record<string, unknown>;
  const prevRuns = Array.isArray(existingMeta.automation_runs)
    ? (existingMeta.automation_runs as AutomationRun[])
    : [];
  const nextRuns = [run, ...prevRuns].slice(0, MAX_STORED_RUNS);

  const { error: updateErr } = await admin.auth.admin.updateUserById(userId, {
    user_metadata: {
      ...existingMeta,
      automation_runs: nextRuns,
    },
  });

  if (updateErr) {
    throw formatSupabaseError(updateErr, 'saving automation run log');
  }

  return nextRuns;
}

async function dispatchWebhook(
  webhookUrl: string,
  payload: Record<string, unknown>
): Promise<{ status: 'delivered' | 'logged' | 'failed'; httpStatus?: number; errorMessage?: string }> {
  if (!webhookUrl.trim()) {
    return { status: 'logged' };
  }

  const safety = await validateSafeWebhookUrl(webhookUrl);
  if (!safety.ok) {
    return { status: 'failed', errorMessage: safety.message };
  }

  try {
    const res = await fetch(safety.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Thesis-Automation/1.0',
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      return {
        status: 'failed',
        httpStatus: res.status,
        errorMessage: `Webhook endpoint returned HTTP ${res.status}.`,
      };
    }

    return { status: 'delivered', httpStatus: res.status };
  } catch (err) {
    return {
      status: 'failed',
      errorMessage: err instanceof Error ? err.message : 'Webhook request timed out or failed.',
    };
  }
}

export function findQualifyingReminderDecks(params: {
  decks: DeckRecord[];
  reviews: ReviewRecord[];
  reminderDays: number;
}): AutomationMatchedDeck[] {
  const nowMs = Date.now();
  const thresholdMs = params.reminderDays * 24 * 60 * 60 * 1000;
  const reviewByDeckId = new Map(params.reviews.map((r) => [r.deckId, r]));

  const matched: AutomationMatchedDeck[] = [];

  for (const deck of params.decks) {
    const review = reviewByDeckId.get(deck.id);
    if (!review || review.status !== 'ready') continue;
    // Focus reminder automation on real uploaded decks unless there are no uploaded decks and threshold is 0
    if (deck.isSample && params.decks.some((d) => !d.isSample)) continue;

    const counts = countCriteriaStatuses(review.savedOutput.criteria);
    const questionsCount = review.savedOutput.questions.filter(
      (q) => q.question.trim().length > 0
    ).length;

    if (questionsCount === 0 && counts.unclear === 0) continue;

    const lastActivityMs = new Date(review.lastSavedAt || review.updatedAt || deck.uploadedAt).getTime();
    const ageMs = Math.max(0, nowMs - lastActivityMs);

    if (params.reminderDays > 0 && ageMs < thresholdMs) continue;

    const companyFact = review.savedOutput.facts.find((f) => f.key === 'company');
    const companyName = companyFact?.value || deck.filename.replace(/\.pdf$/i, '');
    const daysIdle = Math.floor(ageMs / (24 * 60 * 60 * 1000));

    const reasons: string[] = [];
    if (questionsCount > 0) reasons.push(`${questionsCount} unanswered question${questionsCount === 1 ? '' : 's'}`);
    if (counts.unclear > 0) reasons.push(`${counts.unclear} unclear thesis item${counts.unclear === 1 ? '' : 's'}`);
    if (params.reminderDays > 0) reasons.push(`idle ${daysIdle}d`);

    matched.push({
      deckId: deck.id,
      reviewId: review.id,
      companyName,
      reason: reasons.join(' · '),
      questionsCount,
      unclearCount: counts.unclear,
    });
  }

  return matched;
}

export async function triggerAnalysisCompleteAutomation(params: {
  userId: string;
  deck: DeckRecord;
  review: ReviewRecord;
  profile: UserProfile | null;
}): Promise<void> {
  const { config } = await getAutomationState(params.userId);
  if (!config.notifyOnAnalysis) return;

  const companyFact = params.review.savedOutput.facts.find((f) => f.key === 'company');
  const stageFact = params.review.savedOutput.facts.find((f) => f.key === 'stage');
  const sectorFact = params.review.savedOutput.facts.find((f) => f.key === 'sector');
  const hqFact = params.review.savedOutput.facts.find((f) => f.key === 'headquarters');
  const fundingFact = params.review.savedOutput.facts.find((f) => f.key === 'funding_ask');

  const companyName = companyFact?.value || params.deck.filename.replace(/\.pdf$/i, '');
  const counts = countCriteriaStatuses(params.review.savedOutput.criteria);
  const unclearCriteria = params.review.savedOutput.criteria.filter((c) => c.status === 'unclear');
  const followUp = buildFounderFollowUpEmail({
    companyName,
    filename: params.deck.filename,
    questions: params.review.savedOutput.questions,
    unclearCriteria,
    senderName: params.profile?.displayName,
    fundName: params.profile?.fundName,
    includePageRefs: true,
    includeContext: false,
    includeUnclearCriteria: true,
  });

  const triageBucket =
    counts.outsideFocus > 0
      ? 'Outside Mandate'
      : counts.unclear > 0 || params.review.savedOutput.questions.length > 0
      ? 'Needs Founder Follow-Up'
      : 'Strong Thesis Match';

  const webhookPayload = {
    event: 'thesis.analysis_completed',
    triggeredAt: new Date().toISOString(),
    triageStatus: triageBucket,
    companyName,
    filename: params.deck.filename,
    pages: params.deck.pages,
    language: params.deck.language,
    thesisVersion: params.review.thesisSnapshot.version,
    facts: {
      stage: stageFact?.value || '',
      sector: sectorFact?.value || '',
      headquarters: hqFact?.value || '',
      fundingAsk: fundingFact?.value || '',
    },
    fitCounts: counts,
    summary: params.review.savedOutput.summary,
    questions: params.review.savedOutput.questions,
    founderFollowUpEmail: followUp,
    reviewPath: `/app/reviews/${params.review.id}`,
  };

  const targetWebhookUrl = resolveServerWebhookUrl(config.webhookUrl);
  const delivery = await dispatchWebhook(targetWebhookUrl, webhookPayload);
  const run: AutomationRun = {
    id: crypto.randomUUID(),
    rule: 'on_analysis_complete',
    trigger: 'auto_analysis',
    triggeredAt: new Date().toISOString(),
    status: delivery.status,
    httpStatus: delivery.httpStatus,
    summary: `${companyName} auto-triaged as "${triageBucket}" (${counts.matches} Matches, ${counts.unclear} Unclear, ${counts.outsideFocus} Outside Focus).`,
    matchedCount: 1,
    matchedDecks: [
      {
        deckId: params.deck.id,
        reviewId: params.review.id,
        companyName,
        reason: triageBucket,
        questionsCount: params.review.savedOutput.questions.length,
        unclearCount: counts.unclear,
      },
    ],
    errorMessage: delivery.errorMessage,
  };

  await appendAutomationRun(params.userId, run);
}

export async function runStaleDealReminderAutomation(params: {
  userId: string;
  trigger: 'manual_check' | 'scheduled_cron';
  decks: DeckRecord[];
  reviews: ReviewRecord[];
  profile: UserProfile | null;
}): Promise<{ run: AutomationRun; runs: AutomationRun[] }> {
  const { config, lastActiveAt } = await getAutomationState(params.userId);
  const effectiveThreshold = params.trigger === 'manual_check' ? 0 : config.reminderDays;

  const qualifying = findQualifyingReminderDecks({
    decks: params.decks,
    reviews: params.reviews,
    reminderDays: effectiveThreshold,
  });

  const lastActiveMs = lastActiveAt ? new Date(lastActiveAt).getTime() : Date.now();
  const inactiveDays = Math.max(
    0,
    Math.floor((Date.now() - lastActiveMs) / (24 * 60 * 60 * 1000))
  );
  const userInactive =
    params.trigger === 'scheduled_cron' &&
    config.reminderDays > 0 &&
    inactiveDays >= config.reminderDays;

  const reviewByDeckId = new Map(params.reviews.map((r) => [r.deckId, r]));
  const reminderItems = qualifying.map((item) => {
    const rev = reviewByDeckId.get(item.deckId)!;
    const unclearCriteria = rev.savedOutput.criteria.filter((c) => c.status === 'unclear');
    const followUp = buildFounderFollowUpEmail({
      companyName: item.companyName,
      filename: rev.filename,
      questions: rev.savedOutput.questions,
      unclearCriteria,
      senderName: params.profile?.displayName,
      fundName: params.profile?.fundName,
      includePageRefs: true,
      includeContext: false,
      includeUnclearCriteria: true,
    });
    return {
      ...item,
      reviewPath: `/app/reviews/${item.reviewId}`,
      founderFollowUpEmail: followUp,
    };
  });

  const payload = {
    event: 'thesis.follow_up_reminder',
    triggeredAt: new Date().toISOString(),
    trigger: params.trigger,
    reminderThresholdDays: config.reminderDays,
    inactiveDays,
    userInactive,
    qualifyingCount: reminderItems.length,
    recipientEmail: params.profile?.email || '',
    recipientName: params.profile?.displayName || '',
    fundName: params.profile?.fundName || '',
    deals: reminderItems,
  };

  const targetWebhookUrl = resolveServerWebhookUrl(config.webhookUrl);
  const shouldDispatch = reminderItems.length > 0 || userInactive;
  const delivery = shouldDispatch
    ? await dispatchWebhook(targetWebhookUrl, payload)
    : { status: 'logged' as const };

  const summary =
    reminderItems.length > 0
      ? `Reminder prepared for ${reminderItems.length} deal${reminderItems.length === 1 ? '' : 's'} waiting on follow-up (${reminderItems.map((d) => d.companyName).join(', ')}).`
      : userInactive
      ? `Workspace inactivity reminder triggered (${inactiveDays} days since last sign-in).`
      : `Checked workspace (${config.reminderDays}d threshold): no overdue follow-ups right now.`;

  const run: AutomationRun = {
    id: crypto.randomUUID(),
    rule: 'stale_deal_reminder',
    trigger: params.trigger,
    triggeredAt: new Date().toISOString(),
    status: delivery.status,
    httpStatus: delivery.httpStatus,
    summary,
    matchedCount: reminderItems.length,
    matchedDecks: qualifying,
    errorMessage: delivery.errorMessage,
  };

  const runs = await appendAutomationRun(params.userId, run);
  return { run, runs };
}

export async function sendTestWebhookAutomation(params: {
  userId: string;
  profile: UserProfile | null;
}): Promise<{ run: AutomationRun; runs: AutomationRun[] }> {
  const { config } = await getAutomationState(params.userId);
  const targetWebhookUrl = resolveServerWebhookUrl(config.webhookUrl);
  if (!targetWebhookUrl) {
    const run: AutomationRun = {
      id: crypto.randomUUID(),
      rule: 'test_webhook',
      trigger: 'test',
      triggeredAt: new Date().toISOString(),
      status: 'failed',
      summary: 'Test webhook skipped: MAKE_WEBHOOK_URL is not configured.',
      matchedCount: 0,
      matchedDecks: [],
      errorMessage: 'Set MAKE_WEBHOOK_URL in your environment variables first.',
    };
    const runs = await appendAutomationRun(params.userId, run);
    return { run, runs };
  }

  const testPayload = {
    event: 'thesis.test_event',
    triggeredAt: new Date().toISOString(),
    triageStatus: 'Needs Founder Follow-Up',
    companyName: 'Veloce Freight AI',
    filename: 'Veloce_Freight_Seed_Deck.pdf',
    pages: 5,
    language: 'en',
    thesisVersion: 2,
    facts: {
      stage: 'Seed',
      sector: 'B2B Enterprise SaaS / Logistics',
      headquarters: 'Amsterdam, Netherlands',
      fundingAsk: 'EUR 3.0M Seed Financing',
    },
    fitCounts: { matches: 4, unclear: 0, outsideFocus: 0, total: 4 },
    summary:
      'Sample Make.com test payload from Thesis so your scenario can auto-detect fields.',
    questions: [
      {
        id: 'q1',
        question: 'What is the remaining allocation for the EUR 3.0M Seed round?',
        context: 'EUR 1.1M soft-circled per Slide 5.',
        page: 5,
      },
    ],
    founderFollowUpEmail: buildFounderFollowUpEmail({
      companyName: 'Veloce Freight AI',
      filename: 'Veloce_Freight_Seed_Deck.pdf',
      questions: [
        {
          id: 'q1',
          question: 'What is the remaining allocation for the EUR 3.0M Seed round?',
          context: 'EUR 1.1M soft-circled per Slide 5.',
          page: 5,
        },
      ],
      unclearCriteria: [],
      senderName: params.profile?.displayName,
      fundName: params.profile?.fundName,
      includePageRefs: true,
      includeContext: false,
      includeUnclearCriteria: true,
    }),
    reviewPath: '/app',
  };

  const delivery = await dispatchWebhook(targetWebhookUrl, testPayload);
  const run: AutomationRun = {
    id: crypto.randomUUID(),
    rule: 'test_webhook',
    trigger: 'test',
    triggeredAt: new Date().toISOString(),
    status: delivery.status,
    httpStatus: delivery.httpStatus,
    summary:
      delivery.status === 'delivered'
        ? `Test webhook delivered to Make.com (HTTP ${delivery.httpStatus}).`
        : `Test webhook failed: ${delivery.errorMessage || 'Unable to reach endpoint.'}`,
    matchedCount: 1,
    matchedDecks: [],
    errorMessage: delivery.errorMessage,
  };

  const runs = await appendAutomationRun(params.userId, run);
  return { run, runs };
}
