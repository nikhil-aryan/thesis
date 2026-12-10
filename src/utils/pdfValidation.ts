import type { FactItem, CriterionAssessment, FitStatus } from '../types/domain';

export const MAX_PDF_BYTES = 20 * 1024 * 1024; // 20 MB
export const MAX_PDF_PAGES = 40;
export const MAX_THESIS_GUIDANCE_CHARS = 1000;

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function isValidPdfHeader(bytes: Uint8Array): boolean {
  if (bytes.length < 5) return false;
  return (
    bytes[0] === 0x25 && // %
    bytes[1] === 0x50 && // P
    bytes[2] === 0x44 && // D
    bytes[3] === 0x46 && // F
    bytes[4] === 0x2d // -
  );
}

export function getFitStatusLabel(status: FitStatus): string {
  switch (status) {
    case 'matches':
      return 'Matches';
    case 'unclear':
      return 'Unclear';
    case 'outside_focus':
      return 'Outside Focus';
  }
}

export function countCriteriaStatuses(criteria: CriterionAssessment[]): {
  matches: number;
  unclear: number;
  outsideFocus: number;
  total: number;
} {
  let matches = 0;
  let unclear = 0;
  let outsideFocus = 0;
  for (const item of criteria) {
    if (item.status === 'matches') matches += 1;
    else if (item.status === 'outside_focus') outsideFocus += 1;
    else unclear += 1;
  }
  return {
    matches,
    unclear,
    outsideFocus,
    total: criteria.length,
  };
}

/**
 * Maps edited fact keys to the criterion IDs whose explanations depend on them.
 */
export function getAffectedCriteriaForFactKey(
  factKey: FactItem['key']
): CriterionAssessment['id'][] {
  switch (factKey) {
    case 'stage':
      return ['stage', 'guidance'];
    case 'sector':
      return ['sector', 'guidance'];
    case 'headquarters':
      return ['geography', 'guidance'];
    case 'company':
    case 'traction':
    case 'team':
    case 'funding_ask':
      return ['guidance'];
  }
}

export function validateReturnRoute(candidate: string | null | undefined): string {
  if (!candidate) return '/app';
  const trimmed = candidate.trim();
  if (!trimmed.startsWith('/app')) return '/app';
  if (trimmed.startsWith('//') || trimmed.includes('://')) return '/app';
  return trimmed;
}

export function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'VC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
