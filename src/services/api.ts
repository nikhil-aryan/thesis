import type {
  AnalysisJob,
  AutomationConfig,
  AutomationMatchedDeck,
  AutomationRun,
  AutomationsPayload,
  DeckLanguage,
  DeckRecord,
  FundThesis,
  ReviewOutput,
  ReviewRecord,
  UserProfile,
  WorkspacePayload,
} from '../types/domain';

let inMemorySessionToken: string | null = null;

export function getStoredSessionToken(): string | null {
  return inMemorySessionToken;
}

export function setStoredSessionToken(token: string | null): void {
  inMemorySessionToken = token;
}


export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  tokenOverride?: string | null
): Promise<T> {
  const token = tokenOverride !== undefined ? tokenOverride : getStoredSessionToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(path, {
    ...options,
    headers,
  });

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    let code: string | undefined;
    try {
      const errBody = (await response.json()) as { error?: string; code?: string };
      if (errBody.error) message = errBody.error;
      if (errBody.code) code = errBody.code;
    } catch {
      // Fallback to status text
    }
    throw new ApiError(message, response.status, code);
  }

  return (await response.json()) as T;
}

export async function fetchAccessStatus(): Promise<{
  passcodeConfigured: boolean;
  requiresSetup: boolean;
}> {
  return apiFetch<{ passcodeConfigured: boolean; requiresSetup: boolean }>(
    '/api/auth/status',
    { method: 'GET' },
    null
  );
}

export async function unlockWithPasscode(passcode: string): Promise<{
  sessionToken: string;
  user: UserProfile;
}> {
  const data = await apiFetch<{
    sessionToken: string;
    user: UserProfile;
  }>(
    '/api/auth/unlock',
    {
      method: 'POST',
      body: JSON.stringify({ passcode }),
    },
    null
  );
  setStoredSessionToken(data.sessionToken);
  return data;
}

export async function claimInitialPasscode(passcode: string): Promise<{
  sessionToken: string;
  user: UserProfile;
}> {
  const data = await apiFetch<{
    sessionToken: string;
    user: UserProfile;
  }>(
    '/api/auth/claim-passcode',
    {
      method: 'POST',
      body: JSON.stringify({ passcode }),
    },
    null
  );
  setStoredSessionToken(data.sessionToken);
  return data;
}

export async function signOutSession(): Promise<void> {
  try {
    await apiFetch<{ ok: boolean }>('/api/auth/sign-out', { method: 'POST' });
  } finally {
    setStoredSessionToken(null);
  }
}

export async function fetchWorkspace(): Promise<WorkspacePayload> {
  return apiFetch<WorkspacePayload>('/api/workspace');
}

export async function restoreSampleDecks(): Promise<WorkspacePayload> {
  return apiFetch<WorkspacePayload>('/api/workspace/restore-samples', {
    method: 'POST',
  });
}

export async function updateProfile(payload: {
  displayName: string;
  fundName: string;
  jobTitle: string;
}): Promise<UserProfile> {
  const data = await apiFetch<{ profile: UserProfile }>('/api/profile', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  return data.profile;
}

export async function saveThesis(payload: {
  selections: { stage: string; sector: string; geography: string };
  guidance: string;
}): Promise<FundThesis> {
  const data = await apiFetch<{ thesis: FundThesis }>('/api/thesis', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  return data.thesis;
}

export async function analyzeDeckPdf(payload: {
  filename: string;
  base64Data?: string;
  bytes?: Uint8Array;
  language: DeckLanguage;
  permissionAcknowledged: boolean;
}): Promise<{ deck: DeckRecord; review: ReviewRecord; job: AnalysisJob }> {
  if (payload.bytes && payload.bytes.length > 2_500_000) {
    const uploadInfo = await apiFetch<{
      deckId: string;
      objectKey: string;
      signedUrl: string;
    }>('/api/decks/upload-url', { method: 'POST' });

    const bodyCopy = new Uint8Array(payload.bytes.byteLength);
    bodyCopy.set(payload.bytes);
    const putRes = await fetch(uploadInfo.signedUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/pdf',
        'x-upsert': 'false',
      },
      body: new Blob([bodyCopy], { type: 'application/pdf' }),
    });

    if (!putRes.ok) {
      throw new ApiError('Failed to upload PDF directly to private storage.', putRes.status);
    }

    return apiFetch<{ deck: DeckRecord; review: ReviewRecord; job: AnalysisJob }>(
      '/api/decks/analyze',
      {
        method: 'POST',
        body: JSON.stringify({
          filename: payload.filename,
          deckId: uploadInfo.deckId,
          storageKey: uploadInfo.objectKey,
          language: payload.language,
          permissionAcknowledged: payload.permissionAcknowledged,
        }),
      }
    );
  }

  return apiFetch<{ deck: DeckRecord; review: ReviewRecord; job: AnalysisJob }>(
    '/api/decks/analyze',
    {
      method: 'POST',
      body: JSON.stringify({
        filename: payload.filename,
        base64Data: payload.base64Data,
        language: payload.language,
        permissionAcknowledged: payload.permissionAcknowledged,
      }),
    }
  );
}

export async function fetchReview(reviewId: string): Promise<{
  review: ReviewRecord;
  job: AnalysisJob | null;
}> {
  return apiFetch<{ review: ReviewRecord; job: AnalysisJob | null }>(
    `/api/reviews/${encodeURIComponent(reviewId)}`
  );
}

export async function fetchJobStatus(jobId: string): Promise<{
  job: AnalysisJob;
  review: ReviewRecord | null;
}> {
  return apiFetch<{ job: AnalysisJob; review: ReviewRecord | null }>(
    `/api/jobs/${encodeURIComponent(jobId)}`
  );
}

export async function saveReviewEdits(
  reviewId: string,
  output: ReviewOutput,
  note: string
): Promise<ReviewRecord> {
  const data = await apiFetch<{ review: ReviewRecord }>(
    `/api/reviews/${encodeURIComponent(reviewId)}`,
    {
      method: 'PUT',
      body: JSON.stringify({ output, note }),
    }
  );
  return data.review;
}

export async function reanalyzeReview(reviewId: string): Promise<{
  review: ReviewRecord;
  job: AnalysisJob;
}> {
  return apiFetch<{ review: ReviewRecord; job: AnalysisJob }>(
    `/api/reviews/${encodeURIComponent(reviewId)}/reanalyze`,
    { method: 'POST' }
  );
}

export async function deleteDeck(deckId: string, confirmFilename: string): Promise<void> {
  await apiFetch<{ ok: boolean }>(`/api/decks/${encodeURIComponent(deckId)}`, {
    method: 'DELETE',
    body: JSON.stringify({ confirmFilename }),
  });
}

export async function fetchDeckPdfBytes(deckId: string): Promise<Uint8Array> {
  const token = getStoredSessionToken();
  const headers: Record<string, string> = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const response = await fetch(`/api/decks/${encodeURIComponent(deckId)}/pdf`, {
    headers,
  });
  if (!response.ok) {
    throw new ApiError('Unable to load original PDF document.', response.status);
  }
  const buffer = await response.arrayBuffer();
  return new Uint8Array(buffer);
}

export async function fetchAutomations(): Promise<AutomationsPayload> {
  return apiFetch<AutomationsPayload>('/api/automations');
}

export async function saveAutomationConfig(payload: {
  webhookUrl?: string;
  notifyOnAnalysis: boolean;
  staleReminderEnabled: boolean;
  reminderDays: number;
}): Promise<AutomationsPayload> {
  return apiFetch<AutomationsPayload>('/api/automations', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function runReminderAutomationNow(): Promise<{
  run: AutomationRun;
  runs: AutomationRun[];
  qualifyingDecks: AutomationMatchedDeck[];
}> {
  return apiFetch<{
    run: AutomationRun;
    runs: AutomationRun[];
    qualifyingDecks: AutomationMatchedDeck[];
  }>('/api/automations/run-reminders', {
    method: 'POST',
  });
}

export async function sendTestWebhook(): Promise<{
  run: AutomationRun;
  runs: AutomationRun[];
}> {
  return apiFetch<{ run: AutomationRun; runs: AutomationRun[] }>(
    '/api/automations/test-webhook',
    { method: 'POST' }
  );
}

