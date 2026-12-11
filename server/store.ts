import crypto from 'node:crypto';
import type {
  AnalysisJob,
  DeckLanguage,
  DeckRecord,
  FundThesis,
  ReviewOutput,
  ReviewRecord,
  ReviewRevision,
  ThesisSnapshot,
  UserProfile,
} from '../src/types/domain.ts';
import {
  DEFAULT_THESIS,
  buildSampleWorkspaceData,
  generateSampleDeckPdfBytes,
} from '../src/utils/sampleDecks.ts';
import {
  formatSupabaseError,
  getSupabaseAdmin,
} from './supabase.ts';

const EPHEMERAL_FALLBACK_KEY = crypto.randomBytes(32);
const deletedDeckIds = new Set<string>();

const DECKS_BUCKET = 'decks';
const SHARED_WORKSPACE_EMAIL = 'workspace@thesis-screening.local';

interface SessionPayload {
  userId: string;
  email: string;
  iat: number;
  exp: number;
}

function getSessionSigningKey(): Buffer {
  const secret = process.env.SESSION_SECRET || process.env.SUPABASE_SECRET_KEY;
  if (secret && secret.trim()) {
    return crypto.createHash('sha256').update(secret.trim()).digest();
  }
  return EPHEMERAL_FALLBACK_KEY;
}

function signSessionToken(userId: string, email: string): string {
  const now = Date.now();
  const payload: SessionPayload = {
    userId,
    email,
    iat: now,
    exp: now + 7 * 24 * 60 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSigningKey())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySignedSessionToken(token: string): SessionPayload | null {
  const dotIndex = token.indexOf('.');
  if (dotIndex <= 0) return null;
  const encoded = token.slice(0, dotIndex);
  const sig = token.slice(dotIndex + 1);
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSessionSigningKey())
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed?.userId || typeof parsed.exp !== 'number' || parsed.exp <= Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function hashPasscodeScrypt(passcode: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPasscodeScrypt(passcode: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(passcode, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function verifyEnvPasscode(submitted: string, configured: string): boolean {
  const a = crypto.createHash('sha256').update(submitted).digest();
  const b = crypto.createHash('sha256').update(configured).digest();
  return crypto.timingSafeEqual(a, b);
}

interface ProfileRow {
  id: string;
  email: string;
  display_name: string;
  fund_name: string;
  job_title: string;
  created_at: string;
  updated_at: string;
}

interface ThesisRow {
  id: string;
  owner_id: string;
  stage: string;
  sector: string;
  geography: string;
  guidance: string;
  version: number;
  created_at: string;
  updated_at: string;
}

interface DeckRow {
  id: string;
  owner_id: string;
  private_object_key: string;
  filename: string;
  file_hash: string | null;
  size_bytes: number;
  pages: number;
  language: DeckLanguage;
  permission_acknowledged_at: string;
  deletion_state: 'active' | 'pending_cleanup' | 'deleted';
  deletion_requested_at: string | null;
  created_at: string;
  updated_at: string;
}

interface ReviewRow {
  id: string;
  deck_id: string;
  owner_id: string;
  revision: number;
  thesis_snapshot: ThesisSnapshot;
  criteria: unknown;
  model_version: string;
  prompt_version: string;
  original_ai_output: ReviewOutput;
  saved_output: ReviewOutput;
  revisions: ReviewRevision[];
  status: 'processing' | 'ready' | 'failed';
  error_message: string | null;
  last_saved_by: string | null;
  last_saved_at: string | null;
  created_at: string;
  updated_at: string;
}

interface JobRow {
  id: string;
  review_id: string;
  deck_id: string;
  owner_id: string;
  state: AnalysisJob['state'];
  stage_label: string;
  attempts: number;
  max_attempts: number;
  lease_until: string | null;
  idempotency_key: string;
  error_message: string | null;
  started_at: string;
  updated_at: string;
}

function mapProfileRow(row: ProfileRow): UserProfile {
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name || '',
    fundName: row.fund_name || '',
    jobTitle: row.job_title || '',
    updatedAt: row.updated_at,
  };
}

function mapThesisRow(row: ThesisRow): FundThesis {
  return {
    id: row.id,
    ownerId: row.owner_id,
    selections: {
      stage: row.stage || 'Any',
      sector: row.sector || 'Any',
      geography: row.geography || 'Any',
    },
    guidance: row.guidance || '',
    version: row.version,
    updatedAt: row.updated_at,
  };
}

function mapDeckRow(row: DeckRow, reviewId: string): DeckRecord {
  return {
    id: row.id,
    ownerId: row.owner_id,
    filename: row.filename,
    sizeBytes: Number(row.size_bytes),
    pages: Number(row.pages),
    language: row.language === 'es' ? 'es' : 'en',
    uploadedAt: row.created_at,
    permissionAcknowledgedAt: row.permission_acknowledged_at,
    deletionState: row.deletion_state,
    deletionRequestedAt: row.deletion_requested_at ?? undefined,
    reviewId,
    isSample: row.private_object_key.startsWith('sample://'),
  };
}

function mapReviewRow(row: ReviewRow, deck: DeckRow): ReviewRecord {
  return {
    id: row.id,
    deckId: row.deck_id,
    ownerId: row.owner_id,
    filename: deck.filename,
    language: deck.language === 'es' ? 'es' : 'en',
    pages: Number(deck.pages),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    revision: row.revision,
    lastSavedBy: row.last_saved_by || 'AI Screening Pipeline',
    lastSavedAt: row.last_saved_at || row.updated_at,
    thesisSnapshot: row.thesis_snapshot,
    modelVersion: row.model_version,
    promptVersion: row.prompt_version,
    originalAiOutput: row.original_ai_output,
    savedOutput: row.saved_output,
    revisions: Array.isArray(row.revisions) ? row.revisions : [],
    status: row.status,
    errorMessage: row.error_message ?? undefined,
    isSample:
      deck.private_object_key.startsWith('sample://') ||
      row.model_version === 'illustrative-sample-v1',
  };
}

function mapJobRow(row: JobRow): AnalysisJob {
  return {
    id: row.id,
    reviewId: row.review_id,
    deckId: row.deck_id,
    ownerId: row.owner_id,
    state: row.state,
    stageLabel: row.stage_label,
    startedAt: row.started_at,
    updatedAt: row.updated_at,
    attempts: row.attempts,
    maxAttempts: row.max_attempts,
    errorMessage: row.error_message ?? undefined,
  };
}

async function findSharedWorkspaceAuthUser() {
  const admin = getSupabaseAdmin();
  const { data: listData, error: listErr } = await admin.auth.admin.listUsers({
    page: 1,
    perPage: 200,
  });
  if (listErr) {
    throw formatSupabaseError(listErr, 'listing workspace users');
  }
  const users = listData?.users || [];
  return (
    users.find((u) => (u.email || '').toLowerCase() === SHARED_WORKSPACE_EMAIL) || null
  );
}

async function getOrCreateSharedWorkspaceUser(): Promise<{
  userId: string;
  email: string;
  profile: UserProfile;
  claimedPasscodeHash: string | null;
}> {
  const admin = getSupabaseAdmin();
  let authUser = await findSharedWorkspaceAuthUser();

  if (!authUser) {
    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email: SHARED_WORKSPACE_EMAIL,
      email_confirm: true,
      app_metadata: { role: 'workspace' },
    });
    if (createErr || !created?.user) {
      authUser = await findSharedWorkspaceAuthUser();
      if (!authUser) {
        throw formatSupabaseError(createErr, 'creating shared workspace user');
      }
    } else {
      authUser = created.user;
    }
  }

  const userId = authUser.id;
  const email = (authUser.email || SHARED_WORKSPACE_EMAIL).toLowerCase();
  const claimedPasscodeHash =
    typeof authUser.app_metadata?.passcode_hash === 'string'
      ? authUser.app_metadata.passcode_hash
      : null;

  const { data: existingProfile, error: profSelectErr } = await admin
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();

  if (profSelectErr) {
    throw formatSupabaseError(profSelectErr, 'checking workspace profile');
  }

  let profileRow = existingProfile as ProfileRow | null;
  if (!profileRow) {
    const now = new Date().toISOString();
    const { data: insertedProfile, error: insertErr } = await admin
      .from('profiles')
      .upsert({
        id: userId,
        email,
        display_name: 'Investment Team',
        fund_name: 'Horizon Seed Partners',
        job_title: 'Screening Workspace',
        updated_at: now,
      })
      .select('*')
      .single();

    if (insertErr || !insertedProfile) {
      throw formatSupabaseError(insertErr, 'creating workspace profile');
    }
    profileRow = insertedProfile as ProfileRow;
  }

  await seedUserDefaults(userId);

  return {
    userId,
    email,
    profile: mapProfileRow(profileRow),
    claimedPasscodeHash,
  };
}

export async function getSharedWorkspaceOwnerId(): Promise<string> {
  const workspace = await getOrCreateSharedWorkspaceUser();
  return workspace.userId;
}

export async function getAccessGateStatus(): Promise<{
  passcodeConfigured: boolean;
  requiresSetup: boolean;
}> {
  const envPasscode = process.env.ACCESS_PASSCODE?.trim();
  if (envPasscode) {
    return { passcodeConfigured: true, requiresSetup: false };
  }
  const workspace = await getOrCreateSharedWorkspaceUser();
  const hasClaimed = Boolean(workspace.claimedPasscodeHash);
  return {
    passcodeConfigured: hasClaimed,
    requiresSetup: !hasClaimed,
  };
}

export async function claimWorkspacePasscode(passcodeRaw: string): Promise<
  | {
      ok: true;
      sessionToken: string;
      user: UserProfile;
    }
  | {
      ok: false;
      status: number;
      message: string;
    }
> {
  const passcode = passcodeRaw.trim();
  if (passcode.length < 4 || passcode.length > 64) {
    return {
      ok: false,
      status: 400,
      message: 'Access code must be between 4 and 64 characters.',
    };
  }

  if (process.env.ACCESS_PASSCODE?.trim()) {
    return {
      ok: false,
      status: 403,
      message: 'Workspace access code is already configured on the server.',
    };
  }

  const workspace = await getOrCreateSharedWorkspaceUser();
  if (workspace.claimedPasscodeHash) {
    return {
      ok: false,
      status: 403,
      message: 'Workspace access code has already been set. Enter the existing code to continue.',
    };
  }

  const admin = getSupabaseAdmin();
  const passcodeHash = hashPasscodeScrypt(passcode);
  const { error: updateErr } = await admin.auth.admin.updateUserById(workspace.userId, {
    app_metadata: {
      role: 'workspace',
      passcode_hash: passcodeHash,
    },
  });

  if (updateErr) {
    throw formatSupabaseError(updateErr, 'saving workspace access code');
  }

  return {
    ok: true,
    sessionToken: signSessionToken(workspace.userId, workspace.email),
    user: workspace.profile,
  };
}

export async function verifyWorkspacePasscode(passcodeRaw: string): Promise<
  | {
      ok: true;
      sessionToken: string;
      user: UserProfile;
    }
  | {
      ok: false;
      status: number;
      message: string;
    }
> {
  const passcode = passcodeRaw.trim();
  if (!passcode) {
    return {
      ok: false,
      status: 400,
      message: 'Enter the access code to unlock the workspace.',
    };
  }

  const workspace = await getOrCreateSharedWorkspaceUser();
  const envPasscode = process.env.ACCESS_PASSCODE?.trim();

  if (envPasscode) {
    if (!verifyEnvPasscode(passcode, envPasscode)) {
      return {
        ok: false,
        status: 401,
        message: 'Incorrect access code. Please try again.',
      };
    }
    return {
      ok: true,
      sessionToken: signSessionToken(workspace.userId, workspace.email),
      user: workspace.profile,
    };
  }

  if (!workspace.claimedPasscodeHash) {
    return {
      ok: false,
      status: 403,
      message: 'No access code has been configured yet. Set a workspace access code first.',
    };
  }

  if (!verifyPasscodeScrypt(passcode, workspace.claimedPasscodeHash)) {
    return {
      ok: false,
      status: 401,
      message: 'Incorrect access code. Please try again.',
    };
  }

  return {
    ok: true,
    sessionToken: signSessionToken(workspace.userId, workspace.email),
    user: workspace.profile,
  };
}

export async function verifyAccessToken(
  token: string | undefined
): Promise<{ userId: string; email: string } | null> {
  if (!token) return null;
  const signed = verifySignedSessionToken(token);
  if (signed) {
    return {
      userId: signed.userId,
      email: signed.email,
    };
  }
  const admin = getSupabaseAdmin();
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) return null;
  return {
    userId: data.user.id,
    email: data.user.email || '',
  };
}

export async function revokeSession(_token: string): Promise<void> {
  // Stateless Bearer tokens are dropped from client memory on lock/sign-out
}

export async function seedUserDefaults(userId: string): Promise<void> {
  const admin = getSupabaseAdmin();

  const { data: existingTheses, error: thErr } = await admin
    .from('theses')
    .select('id')
    .eq('owner_id', userId)
    .limit(1);

  if (thErr) {
    throw formatSupabaseError(thErr, 'checking user theses');
  }

  if (!existingTheses || existingTheses.length === 0) {
    const now = new Date().toISOString();
    const { error: insertThesisErr } = await admin.from('theses').insert({
      id: crypto.randomUUID(),
      owner_id: userId,
      stage: DEFAULT_THESIS.selections.stage,
      sector: DEFAULT_THESIS.selections.sector,
      geography: DEFAULT_THESIS.selections.geography,
      guidance: DEFAULT_THESIS.guidance,
      version: 1,
      created_at: now,
      updated_at: now,
    });
    if (insertThesisErr) {
      throw formatSupabaseError(insertThesisErr, 'seeding default thesis');
    }
  }

  const { data: existingDecks, error: dkErr } = await admin
    .from('decks')
    .select('id')
    .eq('owner_id', userId)
    .eq('deletion_state', 'active')
    .limit(1);

  if (dkErr) {
    throw formatSupabaseError(dkErr, 'checking user decks');
  }

  if (!existingDecks || existingDecks.length === 0) {
    await restoreSampleDecksForUser(userId);
  }
}

export async function restoreSampleDecksForUser(userId: string): Promise<void> {
  const admin = getSupabaseAdmin();
  const sample = buildSampleWorkspaceData(userId);

  const { data: activeDecks, error: listErr } = await admin
    .from('decks')
    .select('private_object_key')
    .eq('owner_id', userId)
    .eq('deletion_state', 'active');

  if (listErr) {
    throw formatSupabaseError(listErr, 'listing active decks');
  }

  const existingKeys = new Set(
    ((activeDecks as { private_object_key: string }[] | null) || []).map(
      (d) => d.private_object_key
    )
  );

  for (const deck of sample.decks) {
    const objectKey = `sample://${userId}/${deck.id}`;
    const legacyKey = `sample://${deck.id}`;
    if (existingKeys.has(objectKey) || existingKeys.has(legacyKey)) continue;

    const matchingReview = sample.reviews.find((r) => r.deckId === deck.id);
    if (!matchingReview) continue;

    const newDeckId = crypto.randomUUID();
    const newReviewId = crypto.randomUUID();
    deletedDeckIds.delete(newDeckId);

    const { error: deckInsertErr } = await admin.from('decks').insert({
      id: newDeckId,
      owner_id: userId,
      private_object_key: objectKey,
      filename: deck.filename,
      file_hash: `sample-${deck.id}`,
      size_bytes: deck.sizeBytes,
      pages: deck.pages,
      language: deck.language,
      permission_acknowledged_at: deck.permissionAcknowledgedAt,
      deletion_state: 'active',
      created_at: deck.uploadedAt,
      updated_at: deck.uploadedAt,
    });

    if (deckInsertErr) {
      throw formatSupabaseError(deckInsertErr, 'restoring sample deck');
    }

    const { error: reviewInsertErr } = await admin.from('reviews').insert({
      id: newReviewId,
      deck_id: newDeckId,
      owner_id: userId,
      revision: matchingReview.revision,
      thesis_snapshot: matchingReview.thesisSnapshot,
      criteria: matchingReview.originalAiOutput.criteria,
      model_version: matchingReview.modelVersion,
      prompt_version: matchingReview.promptVersion,
      original_ai_output: matchingReview.originalAiOutput,
      saved_output: matchingReview.savedOutput,
      revisions: matchingReview.revisions,
      status: 'ready',
      last_saved_by: matchingReview.lastSavedBy,
      last_saved_at: matchingReview.lastSavedAt,
      created_at: matchingReview.createdAt,
      updated_at: matchingReview.updatedAt,
    });

    if (reviewInsertErr) {
      throw formatSupabaseError(reviewInsertErr, 'restoring sample review');
    }
  }
}

export async function getUserProfile(userId: string): Promise<UserProfile | null> {
  const admin = getSupabaseAdmin();
  const { data, error } = await admin
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    throw formatSupabaseError(error, 'fetching user profile');
  }
  return data ? mapProfileRow(data as ProfileRow) : null;
}

export async function updateUserProfile(
  userId: string,
  patch: { displayName: string; fundName: string; jobTitle: string }
): Promise<UserProfile | null> {
  const admin = getSupabaseAdmin();
  const now = new Date().toISOString();
  const { data, error } = await admin
    .from('profiles')
    .update({
      display_name: patch.displayName.trim(),
      fund_name: patch.fundName.trim(),
      job_title: patch.jobTitle.trim(),
      updated_at: now,
    })
    .eq('id', userId)
    .select('*')
    .maybeSingle();

  if (error) {
    throw formatSupabaseError(error, 'updating user profile');
  }
  return data ? mapProfileRow(data as ProfileRow) : null;
}

export async function getUserThesis(userId: string): Promise<FundThesis | null> {
  const admin = getSupabaseAdmin();
  const { data, error } = await admin
    .from('theses')
    .select('*')
    .eq('owner_id', userId)
    .order('version', { ascending: false })
    .limit(1);

  if (error) {
    throw formatSupabaseError(error, 'fetching user thesis');
  }
  const rows = (data as ThesisRow[] | null) || [];
  return rows.length > 0 ? mapThesisRow(rows[0]) : null;
}

export async function saveUserThesis(
  userId: string,
  input: {
    selections: { stage: string; sector: string; geography: string };
    guidance: string;
  }
): Promise<FundThesis> {
  const admin = getSupabaseAdmin();
  const current = await getUserThesis(userId);
  const now = new Date().toISOString();

  if (current) {
    const { data, error } = await admin
      .from('theses')
      .update({
        stage: input.selections.stage || 'Any',
        sector: input.selections.sector || 'Any',
        geography: input.selections.geography || 'Any',
        guidance: input.guidance.slice(0, 1000),
        version: current.version + 1,
        updated_at: now,
      })
      .eq('id', current.id)
      .eq('owner_id', userId)
      .select('*')
      .single();

    if (error || !data) {
      throw formatSupabaseError(error, 'updating thesis');
    }
    return mapThesisRow(data as ThesisRow);
  }

  const { data, error } = await admin
    .from('theses')
    .insert({
      id: crypto.randomUUID(),
      owner_id: userId,
      stage: input.selections.stage || 'Any',
      sector: input.selections.sector || 'Any',
      geography: input.selections.geography || 'Any',
      guidance: input.guidance.slice(0, 1000),
      version: 1,
      created_at: now,
      updated_at: now,
    })
    .select('*')
    .single();

  if (error || !data) {
    throw formatSupabaseError(error, 'creating thesis');
  }
  return mapThesisRow(data as ThesisRow);
}

export async function getWorkspaceForUser(userId: string) {
  const admin = getSupabaseAdmin();

  const [profile, thesis, decksRes, reviewsRes, jobsRes] = await Promise.all([
    getUserProfile(userId),
    getUserThesis(userId),
    admin
      .from('decks')
      .select('*')
      .eq('owner_id', userId)
      .eq('deletion_state', 'active')
      .order('created_at', { ascending: false }),
    admin
      .from('reviews')
      .select('*')
      .eq('owner_id', userId)
      .order('updated_at', { ascending: false }),
    admin
      .from('jobs')
      .select('*')
      .eq('owner_id', userId)
      .order('started_at', { ascending: false }),
  ]);

  if (decksRes.error) throw formatSupabaseError(decksRes.error, 'fetching workspace decks');
  if (reviewsRes.error) throw formatSupabaseError(reviewsRes.error, 'fetching workspace reviews');
  if (jobsRes.error) throw formatSupabaseError(jobsRes.error, 'fetching workspace jobs');

  const deckRows = (decksRes.data as DeckRow[] | null) || [];
  const deckById = new Map(deckRows.map((d) => [d.id, d]));

  const reviewRows = ((reviewsRes.data as ReviewRow[] | null) || []).filter((r) =>
    deckById.has(r.deck_id)
  );
  const reviewIdByDeckId = new Map(reviewRows.map((r) => [r.deck_id, r.id]));

  const decks: DeckRecord[] = deckRows.map((d) =>
    mapDeckRow(d, reviewIdByDeckId.get(d.id) || '')
  );

  const reviews: ReviewRecord[] = reviewRows.map((r) => {
    const deck = deckById.get(r.deck_id)!;
    return mapReviewRow(r, deck);
  });

  const jobs: AnalysisJob[] = ((jobsRes.data as JobRow[] | null) || [])
    .filter((j) => deckById.has(j.deck_id))
    .map(mapJobRow);

  return { profile, thesis, decks, reviews, jobs };
}

export async function readDeckPdfFile(
  deckId: string,
  ownerId: string
): Promise<Uint8Array | null> {
  const admin = getSupabaseAdmin();
  const { data: deckData, error: deckErr } = await admin
    .from('decks')
    .select('*')
    .eq('id', deckId)
    .eq('owner_id', ownerId)
    .eq('deletion_state', 'active')
    .maybeSingle();

  if (deckErr) {
    throw formatSupabaseError(deckErr, 'reading deck metadata');
  }
  const deck = deckData as DeckRow | null;
  if (!deck) return null;

  if (deck.private_object_key.startsWith('sample://')) {
    const samplePath = deck.private_object_key.slice('sample://'.length);
    const sampleSlug = samplePath.includes('/') ? samplePath.split('/').pop()! : samplePath;
    return generateSampleDeckPdfBytes(sampleSlug);
  }

  const { data: blob, error: dlErr } = await admin.storage
    .from(DECKS_BUCKET)
    .download(deck.private_object_key);

  if (dlErr || !blob) return null;
  const arrayBuffer = await blob.arrayBuffer();
  return new Uint8Array(arrayBuffer);
}

export async function getDeckForOwner(
  deckId: string,
  ownerId: string
): Promise<DeckRecord | null> {
  const admin = getSupabaseAdmin();
  const { data: deckData, error: deckErr } = await admin
    .from('decks')
    .select('*')
    .eq('id', deckId)
    .eq('owner_id', ownerId)
    .eq('deletion_state', 'active')
    .maybeSingle();

  if (deckErr) throw formatSupabaseError(deckErr, 'fetching deck');
  const deck = deckData as DeckRow | null;
  if (!deck) return null;

  const { data: reviewData } = await admin
    .from('reviews')
    .select('id')
    .eq('deck_id', deckId)
    .eq('owner_id', ownerId)
    .maybeSingle();

  const reviewId = (reviewData as { id: string } | null)?.id || '';
  return mapDeckRow(deck, reviewId);
}

export async function getReviewForOwner(
  reviewId: string,
  ownerId: string
): Promise<ReviewRecord | null> {
  const admin = getSupabaseAdmin();
  const { data: reviewData, error: reviewErr } = await admin
    .from('reviews')
    .select('*')
    .eq('id', reviewId)
    .eq('owner_id', ownerId)
    .maybeSingle();

  if (reviewErr) throw formatSupabaseError(reviewErr, 'fetching review');
  const review = reviewData as ReviewRow | null;
  if (!review) return null;

  const { data: deckData, error: deckErr } = await admin
    .from('decks')
    .select('*')
    .eq('id', review.deck_id)
    .eq('owner_id', ownerId)
    .eq('deletion_state', 'active')
    .maybeSingle();

  if (deckErr) throw formatSupabaseError(deckErr, 'fetching deck for review');
  const deck = deckData as DeckRow | null;
  if (!deck) return null;

  return mapReviewRow(review, deck);
}

export async function getJobForOwner(
  jobId: string,
  ownerId: string
): Promise<AnalysisJob | null> {
  const admin = getSupabaseAdmin();
  const { data: jobData, error: jobErr } = await admin
    .from('jobs')
    .select('*')
    .eq('id', jobId)
    .eq('owner_id', ownerId)
    .maybeSingle();

  if (jobErr) throw formatSupabaseError(jobErr, 'fetching job');
  const job = jobData as JobRow | null;
  if (!job || deletedDeckIds.has(job.deck_id)) return null;

  const { data: deckData } = await admin
    .from('decks')
    .select('id')
    .eq('id', job.deck_id)
    .eq('deletion_state', 'active')
    .maybeSingle();
  if (!deckData) return null;

  return mapJobRow(job);
}

export async function getJobByReviewForOwner(
  reviewId: string,
  ownerId: string
): Promise<AnalysisJob | null> {
  const admin = getSupabaseAdmin();
  const { data, error } = await admin
    .from('jobs')
    .select('*')
    .eq('review_id', reviewId)
    .eq('owner_id', ownerId)
    .order('started_at', { ascending: false })
    .limit(1);

  if (error) throw formatSupabaseError(error, 'fetching review job');
  const rows = (data as JobRow[] | null) || [];
  if (rows.length === 0) return null;
  if (deletedDeckIds.has(rows[0].deck_id)) return null;
  return mapJobRow(rows[0]);
}

export async function isDeckDeleted(deckId: string): Promise<boolean> {
  if (deletedDeckIds.has(deckId)) return true;
  const admin = getSupabaseAdmin();
  const { data } = await admin
    .from('decks')
    .select('deletion_state')
    .eq('id', deckId)
    .maybeSingle();
  const row = data as { deletion_state?: string } | null;
  return !row || row.deletion_state !== 'active';
}

export async function createSignedDeckUploadUrl(ownerId: string): Promise<{
  deckId: string;
  objectKey: string;
  signedUrl: string;
}> {
  const admin = getSupabaseAdmin();
  const deckId = crypto.randomUUID();
  const objectKey = `${ownerId}/${deckId}.pdf`;
  const { data, error } = await admin.storage
    .from(DECKS_BUCKET)
    .createSignedUploadUrl(objectKey);

  if (error || !data?.signedUrl) {
    throw formatSupabaseError(error, 'creating signed PDF upload URL');
  }

  return {
    deckId,
    objectKey,
    signedUrl: data.signedUrl,
  };
}

export async function downloadStagedDeckPdf(objectKey: string): Promise<Uint8Array | null> {
  const admin = getSupabaseAdmin();
  const { data: blob, error } = await admin.storage.from(DECKS_BUCKET).download(objectKey);
  if (error || !blob) return null;
  const arrayBuffer = await blob.arrayBuffer();
  return new Uint8Array(arrayBuffer);
}

export async function removeStagedDeckPdf(objectKey: string): Promise<void> {
  const admin = getSupabaseAdmin();
  await admin.storage.from(DECKS_BUCKET).remove([objectKey]).catch(() => undefined);
}

export async function createDeckReviewAndJob(params: {
  ownerId: string;
  filename: string;
  sizeBytes: number;
  pages: number;
  language: 'en' | 'es';
  thesis: FundThesis;
  pdfBytes: Uint8Array;
  existingDeckId?: string;
  existingObjectKey?: string;
}): Promise<{ deck: DeckRecord; review: ReviewRecord; job: AnalysisJob }> {
  const admin = getSupabaseAdmin();
  const now = new Date().toISOString();
  const deckId = params.existingDeckId || crypto.randomUUID();
  const reviewId = crypto.randomUUID();
  const jobId = crypto.randomUUID();
  const objectKey = params.existingObjectKey || `${params.ownerId}/${deckId}.pdf`;
  const fileHash = crypto.createHash('sha256').update(params.pdfBytes).digest('hex');

  if (!params.existingObjectKey) {
    const { error: uploadErr } = await admin.storage
      .from(DECKS_BUCKET)
      .upload(objectKey, Buffer.from(params.pdfBytes), {
        contentType: 'application/pdf',
        upsert: false,
      });

    if (uploadErr) {
      throw formatSupabaseError(uploadErr, 'uploading PDF to private storage');
    }
  }

  const { data: deckRowData, error: deckInsertErr } = await admin
    .from('decks')
    .insert({
      id: deckId,
      owner_id: params.ownerId,
      private_object_key: objectKey,
      filename: params.filename,
      file_hash: fileHash,
      size_bytes: params.sizeBytes,
      pages: params.pages,
      language: params.language,
      permission_acknowledged_at: now,
      deletion_state: 'active',
      created_at: now,
      updated_at: now,
    })
    .select('*')
    .single();

  if (deckInsertErr || !deckRowData) {
    await admin.storage.from(DECKS_BUCKET).remove([objectKey]).catch(() => undefined);
    throw formatSupabaseError(deckInsertErr, 'creating deck record');
  }

  const deckRow = deckRowData as DeckRow;
  const emptyOutput: ReviewOutput = {
    summary: '',
    facts: [],
    criteria: [],
    questions: [],
    analystNotes: '',
  };

  const thesisSnapshot: ThesisSnapshot = {
    thesisId: params.thesis.id,
    version: params.thesis.version,
    selections: { ...params.thesis.selections },
    guidance: params.thesis.guidance,
    capturedAt: now,
  };

  const { data: reviewRowData, error: reviewInsertErr } = await admin
    .from('reviews')
    .insert({
      id: reviewId,
      deck_id: deckId,
      owner_id: params.ownerId,
      revision: 0,
      thesis_snapshot: thesisSnapshot,
      criteria: [],
      model_version: 'gemini-4-hydrogen',
      prompt_version: 'thesis-screening-v1',
      original_ai_output: emptyOutput,
      saved_output: emptyOutput,
      revisions: [],
      status: 'processing',
      last_saved_by: 'AI Screening Pipeline',
      last_saved_at: now,
      created_at: now,
      updated_at: now,
    })
    .select('*')
    .single();

  if (reviewInsertErr || !reviewRowData) {
    await admin.from('decks').delete().eq('id', deckId);
    await admin.storage.from(DECKS_BUCKET).remove([objectKey]).catch(() => undefined);
    throw formatSupabaseError(reviewInsertErr, 'creating review record');
  }

  const { data: jobRowData, error: jobInsertErr } = await admin
    .from('jobs')
    .insert({
      id: jobId,
      review_id: reviewId,
      deck_id: deckId,
      owner_id: params.ownerId,
      state: 'validating',
      stage_label: 'Validating PDF limits & permissions',
      attempts: 1,
      max_attempts: 2,
      idempotency_key: crypto.randomUUID(),
      started_at: now,
      updated_at: now,
    })
    .select('*')
    .single();

  if (jobInsertErr || !jobRowData) {
    throw formatSupabaseError(jobInsertErr, 'creating analysis job');
  }

  return {
    deck: mapDeckRow(deckRow, reviewId),
    review: mapReviewRow(reviewRowData as ReviewRow, deckRow),
    job: mapJobRow(jobRowData as JobRow),
  };
}

export async function updateJobState(
  jobId: string,
  patch: Partial<Pick<AnalysisJob, 'state' | 'stageLabel' | 'errorMessage' | 'attempts'>>
): Promise<void> {
  const admin = getSupabaseAdmin();
  const { data: existing } = await admin
    .from('jobs')
    .select('deck_id')
    .eq('id', jobId)
    .maybeSingle();

  const existingRow = existing as { deck_id: string } | null;
  if (!existingRow || (await isDeckDeleted(existingRow.deck_id))) return;

  const updatePayload: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };
  if (patch.state !== undefined) updatePayload.state = patch.state;
  if (patch.stageLabel !== undefined) updatePayload.stage_label = patch.stageLabel;
  if (patch.errorMessage !== undefined) updatePayload.error_message = patch.errorMessage;
  if (patch.attempts !== undefined) updatePayload.attempts = patch.attempts;

  await admin.from('jobs').update(updatePayload).eq('id', jobId);
}

export async function completeReviewWithAiResult(
  reviewId: string,
  deckId: string,
  output: ReviewRecord['originalAiOutput']
): Promise<boolean> {
  if (await isDeckDeleted(deckId)) {
    return false;
  }

  const admin = getSupabaseAdmin();
  const now = new Date().toISOString();
  const initialRevision: ReviewRevision = {
    revisionNumber: 1,
    savedAt: now,
    authorLabel: 'AI Screening Pipeline',
    note: 'Initial extraction and thesis fit evaluation.',
  };

  const { data, error } = await admin
    .from('reviews')
    .update({
      status: 'ready',
      revision: 1,
      last_saved_by: 'AI Screening Pipeline',
      last_saved_at: now,
      updated_at: now,
      error_message: null,
      criteria: output.criteria,
      original_ai_output: structuredClone(output),
      saved_output: structuredClone(output),
      revisions: [initialRevision],
    })
    .eq('id', reviewId)
    .eq('deck_id', deckId)
    .select('id')
    .maybeSingle();

  if (error || !data) return false;
  return true;
}

export async function failReviewJob(
  reviewId: string,
  jobId: string,
  errorMessage: string
): Promise<void> {
  const admin = getSupabaseAdmin();
  const { data: review } = await admin
    .from('reviews')
    .select('deck_id')
    .eq('id', reviewId)
    .maybeSingle();

  const row = review as { deck_id: string } | null;
  if (!row || (await isDeckDeleted(row.deck_id))) return;

  const now = new Date().toISOString();
  await Promise.all([
    admin
      .from('reviews')
      .update({
        status: 'failed',
        error_message: errorMessage,
        updated_at: now,
      })
      .eq('id', reviewId),
    admin
      .from('jobs')
      .update({
        state: 'failed',
        stage_label: 'Analysis failed',
        error_message: errorMessage,
        updated_at: now,
      })
      .eq('id', jobId),
  ]);
}

export async function saveReviewRevision(
  reviewId: string,
  ownerId: string,
  output: ReviewRecord['savedOutput'],
  authorLabel: string,
  note: string
): Promise<ReviewRecord | null> {
  const existing = await getReviewForOwner(reviewId, ownerId);
  if (!existing) return null;

  const admin = getSupabaseAdmin();
  const now = new Date().toISOString();
  const nextRevision = existing.revision + 1;
  const revisionEntry: ReviewRevision = {
    revisionNumber: nextRevision,
    savedAt: now,
    authorLabel,
    note: note || 'Analyst revision saved.',
  };

  const { data: updatedRow, error: updateErr } = await admin
    .from('reviews')
    .update({
      revision: nextRevision,
      last_saved_by: authorLabel,
      last_saved_at: now,
      updated_at: now,
      criteria: output.criteria,
      saved_output: structuredClone(output),
      revisions: [...existing.revisions, revisionEntry],
    })
    .eq('id', reviewId)
    .eq('owner_id', ownerId)
    .select('*')
    .single();

  if (updateErr || !updatedRow) {
    throw formatSupabaseError(updateErr, 'saving review revision');
  }

  const citations = output.facts
    .filter((f) => f.page !== null)
    .map((f) => ({ key: f.key, page: f.page }));

  await admin.from('corrections').insert({
    id: crypto.randomUUID(),
    review_id: reviewId,
    owner_id: ownerId,
    revision_number: nextRevision,
    field_path: 'saved_output',
    value: output,
    reason: note || 'Analyst revision saved.',
    citations,
    author_label: authorLabel,
    created_at: now,
  });

  const { data: deckData } = await admin
    .from('decks')
    .select('*')
    .eq('id', existing.deckId)
    .single();

  return mapReviewRow(updatedRow as ReviewRow, deckData as DeckRow);
}

export async function prepareReviewReanalysis(
  reviewId: string,
  ownerId: string,
  thesis: FundThesis
): Promise<{
  deck: DeckRecord;
  review: ReviewRecord;
  job: AnalysisJob;
  pdfBytes: Uint8Array;
} | null> {
  const review = await getReviewForOwner(reviewId, ownerId);
  if (!review) return null;
  const deck = await getDeckForOwner(review.deckId, ownerId);
  if (!deck) return null;
  const pdfBytes = await readDeckPdfFile(deck.id, ownerId);
  if (!pdfBytes) return null;

  const admin = getSupabaseAdmin();
  const now = new Date().toISOString();
  const jobId = crypto.randomUUID();
  const thesisSnapshot: ThesisSnapshot = {
    thesisId: thesis.id,
    version: thesis.version,
    selections: { ...thesis.selections },
    guidance: thesis.guidance,
    capturedAt: now,
  };

  const { data: updatedReviewRow, error: revErr } = await admin
    .from('reviews')
    .update({
      status: 'processing',
      error_message: null,
      updated_at: now,
      thesis_snapshot: thesisSnapshot,
    })
    .eq('id', reviewId)
    .eq('owner_id', ownerId)
    .select('*')
    .single();

  if (revErr || !updatedReviewRow) {
    throw formatSupabaseError(revErr, 'preparing review reanalysis');
  }

  const { data: jobRowData, error: jobErr } = await admin
    .from('jobs')
    .insert({
      id: jobId,
      review_id: reviewId,
      deck_id: deck.id,
      owner_id: ownerId,
      state: 'extracting',
      stage_label: 'Re-evaluating deck under updated thesis',
      attempts: 1,
      max_attempts: 2,
      idempotency_key: crypto.randomUUID(),
      started_at: now,
      updated_at: now,
    })
    .select('*')
    .single();

  if (jobErr || !jobRowData) {
    throw formatSupabaseError(jobErr, 'creating reanalysis job');
  }

  const { data: deckData } = await admin
    .from('decks')
    .select('*')
    .eq('id', deck.id)
    .single();

  return {
    deck,
    review: mapReviewRow(updatedReviewRow as ReviewRow, deckData as DeckRow),
    job: mapJobRow(jobRowData as JobRow),
    pdfBytes,
  };
}

export async function deleteDeckAndReviews(
  deckId: string,
  ownerId: string,
  confirmFilename: string
): Promise<{ ok: true } | { ok: false; message: string; status: number }> {
  const admin = getSupabaseAdmin();
  const { data: deckData, error: fetchErr } = await admin
    .from('decks')
    .select('*')
    .eq('id', deckId)
    .eq('owner_id', ownerId)
    .eq('deletion_state', 'active')
    .maybeSingle();

  if (fetchErr) {
    throw formatSupabaseError(fetchErr, 'verifying deck for deletion');
  }

  const deck = deckData as DeckRow | null;
  if (!deck) {
    return { ok: false, status: 404, message: 'Deck not found or already deleted.' };
  }

  if (deck.filename.trim() !== confirmFilename.trim()) {
    return {
      ok: false,
      status: 400,
      message: `Confirmation filename did not match "${deck.filename}".`,
    };
  }

  const now = new Date().toISOString();
  // Immediately mark deleted in memory + DB so in-flight jobs cannot resurrect
  deletedDeckIds.add(deckId);
  await admin
    .from('decks')
    .update({
      deletion_state: 'deleted',
      deletion_requested_at: now,
      updated_at: now,
    })
    .eq('id', deckId)
    .eq('owner_id', ownerId);

  if (!deck.private_object_key.startsWith('sample://')) {
    await admin.storage
      .from(DECKS_BUCKET)
      .remove([deck.private_object_key])
      .catch(() => undefined);
  }

  const { data: reviewRows } = await admin
    .from('reviews')
    .select('id')
    .eq('deck_id', deckId)
    .eq('owner_id', ownerId);

  const reviewIds = ((reviewRows as { id: string }[] | null) || []).map((r) => r.id);

  await admin.from('jobs').delete().eq('deck_id', deckId).eq('owner_id', ownerId);
  if (reviewIds.length > 0) {
    await admin.from('corrections').delete().in('review_id', reviewIds).eq('owner_id', ownerId);
    await admin.from('reviews').delete().in('id', reviewIds).eq('owner_id', ownerId);
  }
  await admin.from('decks').delete().eq('id', deckId).eq('owner_id', ownerId);

  return { ok: true };
}
