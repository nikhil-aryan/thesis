export type FitStatus = 'matches' | 'unclear' | 'outside_focus';

export type FactFlag = 'none' | 'missing' | 'unreadable' | 'conflicting' | 'visual_only';

export type DeckLanguage = 'en' | 'es';

export type JobState =
  | 'queued'
  | 'validating'
  | 'extracting'
  | 'evaluating'
  | 'completed'
  | 'failed';

export type AppRoute =
  | { name: 'sign-in'; returnTo?: string }
  | { name: 'profile' }
  | { name: 'workspace' }
  | { name: 'thesis' }
  | { name: 'upload' }
  | { name: 'review'; reviewId: string }
  | { name: 'data' };

export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  fundName: string;
  jobTitle: string;
  updatedAt: string;
}

export interface MagicLinkChallenge {
  token: string;
  email: string;
  createdAt: string;
  expiresAt: string;
  isFirstSignIn: boolean;
}

export interface AuthSession {
  sessionToken: string;
  user: UserProfile;
}

export interface ThesisSelections {
  stage: string;
  sector: string;
  geography: string;
}

export interface FundThesis {
  id: string;
  ownerId: string;
  selections: ThesisSelections;
  guidance: string;
  version: number;
  updatedAt: string;
}

export interface ThesisSnapshot {
  thesisId: string;
  version: number;
  selections: ThesisSelections;
  guidance: string;
  capturedAt: string;
}

export interface FactItem {
  key: 'company' | 'sector' | 'stage' | 'headquarters' | 'traction' | 'team' | 'funding_ask';
  label: string;
  value: string;
  currency?: string;
  period?: string;
  page: number | null;
  excerpt: string;
  flag: FactFlag;
  flagReason?: string;
}

export interface CriterionAssessment {
  id: 'stage' | 'sector' | 'geography' | 'guidance';
  label: string;
  status: FitStatus;
  reason: string;
  evidence: string;
  page: number | null;
  needsReevaluation?: boolean;
}

export interface DiligenceQuestion {
  id: string;
  question: string;
  context: string;
  page: number | null;
}

export interface ReviewOutput {
  summary: string;
  facts: FactItem[];
  criteria: CriterionAssessment[];
  questions: DiligenceQuestion[];
  analystNotes: string;
}

export interface ReviewRevision {
  revisionNumber: number;
  savedAt: string;
  authorLabel: string;
  note: string;
}

export interface DeckRecord {
  id: string;
  ownerId: string;
  filename: string;
  sizeBytes: number;
  pages: number;
  language: DeckLanguage;
  uploadedAt: string;
  permissionAcknowledgedAt: string;
  deletionState: 'active' | 'pending_cleanup' | 'deleted';
  deletionRequestedAt?: string;
  reviewId: string;
  isSample?: boolean;
}

export interface ReviewRecord {
  id: string;
  deckId: string;
  ownerId: string;
  filename: string;
  language: DeckLanguage;
  pages: number;
  createdAt: string;
  updatedAt: string;
  revision: number;
  lastSavedBy: string;
  lastSavedAt: string;
  thesisSnapshot: ThesisSnapshot;
  modelVersion: string;
  promptVersion: string;
  originalAiOutput: ReviewOutput;
  savedOutput: ReviewOutput;
  revisions: ReviewRevision[];
  status: 'processing' | 'ready' | 'failed';
  errorMessage?: string;
  isSample?: boolean;
}

export interface AnalysisJob {
  id: string;
  reviewId: string;
  deckId: string;
  ownerId: string;
  state: JobState;
  stageLabel: string;
  startedAt: string;
  updatedAt: string;
  attempts: number;
  maxAttempts: number;
  errorMessage?: string;
}

export interface WorkspacePayload {
  profile: UserProfile;
  thesis: FundThesis | null;
  decks: DeckRecord[];
  reviews: ReviewRecord[];
  jobs: AnalysisJob[];
}

export interface AutomationConfig {
  webhookUrl: string;
  notifyOnAnalysis: boolean;
  staleReminderEnabled: boolean;
  reminderDays: number;
  updatedAt: string;
}

export interface AutomationMatchedDeck {
  deckId: string;
  reviewId: string;
  companyName: string;
  reason: string;
  questionsCount: number;
  unclearCount: number;
}

export interface AutomationRun {
  id: string;
  rule: 'on_analysis_complete' | 'stale_deal_reminder' | 'test_webhook';
  trigger: 'auto_analysis' | 'scheduled_cron' | 'manual_check' | 'test';
  triggeredAt: string;
  status: 'delivered' | 'logged' | 'failed';
  httpStatus?: number;
  summary: string;
  matchedCount: number;
  matchedDecks: AutomationMatchedDeck[];
  errorMessage?: string;
}

export interface AutomationsPayload {
  config: AutomationConfig;
  runs: AutomationRun[];
  qualifyingDecks: AutomationMatchedDeck[];
}

