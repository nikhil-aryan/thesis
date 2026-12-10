import type { CriterionAssessment, DiligenceQuestion, FactItem } from '../types/domain';

export interface FollowUpEmailParams {
  companyName: string;
  filename: string;
  questions: DiligenceQuestion[];
  unclearCriteria: CriterionAssessment[];
  senderName?: string;
  fundName?: string;
  includePageRefs: boolean;
  includeContext: boolean;
  includeUnclearCriteria: boolean;
}

export function buildFounderFollowUpEmail(params: FollowUpEmailParams): {
  subject: string;
  body: string;
} {
  const cleanCompany = params.companyName.trim() || params.filename.replace(/\.pdf$/i, '');
  const sender = params.senderName?.trim() || '';
  const fund = params.fundName?.trim() || '';

  const subject = `Follow-up questions — ${cleanCompany} pitch deck`;

  const lines: string[] = [];
  lines.push(`Hi ${cleanCompany} team,`);
  lines.push('');
  lines.push(
    fund
      ? `Thank you for sharing your pitch deck with ${fund}. We completed an initial review and would love to clarify a few details ahead of our next conversation:`
      : 'Thank you for sharing your pitch deck. We completed an initial review and would love to clarify a few details ahead of our next conversation:'
  );
  lines.push('');

  const validQuestions = params.questions.filter((q) => q.question.trim().length > 0);
  if (validQuestions.length > 0) {
    validQuestions.forEach((q, idx) => {
      const pageTag = params.includePageRefs && q.page ? ` (Slide ${q.page})` : '';
      lines.push(`${idx + 1}. ${q.question.trim()}${pageTag}`);
      if (params.includeContext && q.context.trim()) {
        lines.push(`   Context: ${q.context.trim()}`);
      }
    });
  } else {
    lines.push('1. Could you share an updated breakdown of traction metrics, unit economics, and current round allocation?');
  }

  if (params.includeUnclearCriteria && params.unclearCriteria.length > 0) {
    lines.push('');
    lines.push('Additionally, we wanted to confirm a couple of mandate items that were unclear in the deck:');
    params.unclearCriteria.forEach((c) => {
      const pageTag = params.includePageRefs && c.page ? ` (Slide ${c.page})` : '';
      lines.push(`- ${c.label}: ${c.reason.trim()}${pageTag}`);
    });
  }

  lines.push('');
  lines.push('Happy to jump on a quick call or review any supplemental notes you can share by email.');
  lines.push('');
  lines.push('Best regards,');
  if (sender && fund) {
    lines.push(`${sender}`);
    lines.push(`${fund}`);
  } else if (sender) {
    lines.push(sender);
  } else if (fund) {
    lines.push(`${fund} Investment Team`);
  } else {
    lines.push('Investment Team');
  }

  return {
    subject,
    body: lines.join('\n'),
  };
}

function escapeCsvCell(value: string): string {
  const safe = value.replace(/\r?\n/g, ' ').trim();
  if (/[",]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildFactsCsv(facts: FactItem[]): string {
  const headers = ['Fact', 'Value', 'Currency', 'Period', 'Page', 'Flag', 'Excerpt'];
  const rows = facts.map((f) => [
    escapeCsvCell(f.label),
    escapeCsvCell(f.value),
    escapeCsvCell(f.currency || ''),
    escapeCsvCell(f.period || ''),
    f.page ? String(f.page) : '',
    escapeCsvCell(f.flag),
    escapeCsvCell(f.excerpt || ''),
  ]);
  return [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
}
