import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { DeckRecord, FundThesis, ReviewOutput, ReviewRecord } from '../types/domain';

export const DEFAULT_THESIS: FundThesis = {
  id: 'thesis-default',
  ownerId: 'demo-user',
  selections: {
    stage: 'Seed',
    sector: 'B2B Enterprise Software',
    geography: 'Europe (EU & UK)',
  },
  guidance:
    'Target initial ARR above EUR 250k or verifiable enterprise paid pilots, technical founding team, and clear capital efficiency. No hardware-heavy balance sheets.',
  version: 1,
  updatedAt: '2026-11-27T09:00:00.000Z',
};

interface SampleSlideSpec {
  pageNumber: number;
  heading: string;
  body: string[];
  callout?: string;
}

const SAMPLE_SLIDES: Record<string, SampleSlideSpec[]> = {
  'deck-rootline': [
    {
      pageNumber: 1,
      heading: 'Rootline Systems GmbH — Seed Financing Deck',
      body: [
        'Zero-trust cloud database pipeline orchestration for regulated EU enterprises.',
        'Headquarters: Berlin, Germany',
        'Round: EUR 2.5M Seed Financing | November 2026',
      ],
    },
    {
      pageNumber: 2,
      heading: 'The Operational Bottleneck in Schema Migrations',
      body: [
        'Enterprise engineering teams deploy code 40x daily, yet database schema changes remain manual.',
        'Rootline decouples state validation from CI/CD pipelines using a Rust verification core.',
      ],
    },
    {
      pageNumber: 3,
      heading: 'Founding & Engineering Pedigree',
      body: [
        'Elena Rostova, Co-Founder & CTO: 6 years at Datadog Berlin leading distributed telemetry.',
        'Lukas Weber, Co-Founder & CEO: Former VP Security Engineering at Scalable Capital.',
        'Team: 7 FTEs total (6 engineering, 1 customer solutions).',
      ],
    },
    {
      pageNumber: 4,
      heading: 'Commercial Traction & Retention (Q1–Q3 2026)',
      body: [
        'Contracted ARR: EUR 380,000 as of October 2026 across 14 mid-market B2B customers.',
        'Trailing 6-month growth: 18.4% MoM average; Net Burn: EUR 42,000 / month.',
        'Gross logo churn: 0% across Q1–Q3 cohorts; cohort chart visual indexed on slide.',
      ],
      callout: 'Visual chart note: Top 2 pilot LOIs represent EUR 60k pipeline expansion.',
    },
    {
      pageNumber: 5,
      heading: 'Seed Round Structure & Use of Funds',
      body: [
        'Raising EUR 2.5M Seed round (EUR 800k committed via existing angel syndicate note).',
        'Use of proceeds: 65% Rust core & SOC2 Type II readiness, 35% DACH/Benelux enterprise GTM.',
        'Note: Post-money valuation cap is not stated on this slide.',
      ],
    },
  ],
  'deck-canopy': [
    {
      pageNumber: 1,
      heading: 'Canopy Grid AS — Pre-Seed Overview',
      body: [
        'Distributed Virtual Power Plant firmware and edge sensor network for municipal utilities.',
        'Headquarters: Oslo, Norway',
        'Stage: Pre-Seed | EUR 800k Convertible Round',
      ],
    },
    {
      pageNumber: 2,
      heading: 'Hardware + Firmware Grid Stabilization Architecture',
      body: [
        'Combines proprietary sub-station telemetry hardware with automated tariff bidding software.',
        'Requires custom hardware installation at each regional battery operator node.',
      ],
    },
    {
      pageNumber: 3,
      heading: 'Founding Team',
      body: [
        'Dr. Arvid Lindqvist, CEO: PhD in Smart Grid Topology, former Grid Flexibility Lead at Vattenfall.',
        'Ingrid Solberg, CTO: Embedded firmware architect, 8 years industrial IoT.',
      ],
    },
    {
      pageNumber: 4,
      heading: 'Pilot Deployments & Early Revenue',
      body: [
        'EUR 45,000 ARR across 2 regional Nordic utility pilot deployments (FY 2026).',
        '3 additional Letters of Intent signed; commercial conversion timelines not disclosed.',
      ],
    },
    {
      pageNumber: 5,
      heading: 'Financing Ask',
      body: [
        'Seeking EUR 800k Pre-Seed SAFE at EUR 5.0M valuation cap.',
        'Funds cover 14 months of hardware certification and utility pilot onboarding.',
      ],
    },
  ],
  'deck-orbit': [
    {
      pageNumber: 1,
      heading: 'Orbit Health Inc. — Seed Clinical Triage Platform',
      body: [
        'Clinical workflow automation and cardiology telemetry software for hospital networks.',
        'Headquarters: Boston, MA (Delaware C-Corp) with clinical research partners in Zurich.',
        'Round: USD 3.5M Seed Financing',
      ],
    },
    {
      pageNumber: 2,
      heading: 'Hospital Workflow & Compliance Readiness',
      body: [
        'Automates post-acute patient intake synthesis inside EHR environments.',
        'Architecture built for HIPAA compliance; FDA 510(k) regulatory pathway noted as pending.',
      ],
    },
    {
      pageNumber: 3,
      heading: 'Clinical & Technical Founders',
      body: [
        'Prof. Mathieu Blanc, Co-Founder: Clinical AI Researcher.',
        'Dr. Claire Bennett, CEO: Former VP Clinical Operations at Boston Medical Informatics.',
      ],
    },
    {
      pageNumber: 4,
      heading: 'Commercial Traction & Cohort Metrics',
      body: [
        'USD 1,100,000 ARR across 14 pilot clinic deployments (trailing 12 months).',
        'Footnote conflict: Slide body states 142% NRR while footnote states 18% annual gross churn.',
      ],
      callout: 'Conflicting cohort footnote requires direct analyst verification.',
    },
    {
      pageNumber: 5,
      heading: 'Seed Round Details',
      body: [
        'Raising USD 3.5M Seed round at USD 16M cap.',
        'Target check size and lead investor status not yet finalized in deck.',
      ],
    },
  ],
};

export async function generateSampleDeckPdfBytes(deckId: string): Promise<Uint8Array> {
  const slides = SAMPLE_SLIDES[deckId] ?? SAMPLE_SLIDES['deck-rootline'];
  const pdfDoc = await PDFDocument.create();
  const serif = await pdfDoc.embedFont(StandardFonts.TimesRomanBold);
  const sans = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const sansBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const width = 720;
  const height = 450;

  for (const slide of slides) {
    const page = pdfDoc.addPage([width, height]);
    // Ivory slide canvas
    page.drawRectangle({
      x: 0,
      y: 0,
      width,
      height,
      color: rgb(0.957, 0.949, 0.914),
    });
    // Top forest accent strip
    page.drawRectangle({
      x: 0,
      y: height - 10,
      width,
      height: 10,
      color: rgb(0.063, 0.137, 0.102),
    });

    page.drawText(`ILLUSTRATIVE SAMPLE DECK  |  PAGE ${slide.pageNumber} OF ${slides.length}`, {
      x: 44,
      y: height - 42,
      size: 10,
      font: sansBold,
      color: rgb(0.28, 0.32, 0.28),
    });

    page.drawText(slide.heading, {
      x: 44,
      y: height - 86,
      size: 22,
      font: serif,
      color: rgb(0.063, 0.137, 0.102),
    });

    page.drawLine({
      start: { x: 44, y: height - 104 },
      end: { x: width - 44, y: height - 104 },
      thickness: 1,
      color: rgb(0.83, 0.81, 0.74),
    });

    let y = height - 144;
    for (const line of slide.body) {
      page.drawText(`- ${line}`, {
        x: 44,
        y,
        size: 13,
        font: sans,
        color: rgb(0.063, 0.137, 0.102),
        maxWidth: width - 88,
      });
      y -= 34;
    }

    if (slide.callout) {
      page.drawRectangle({
        x: 44,
        y: 58,
        width: width - 88,
        height: 44,
        color: rgb(0.98, 0.94, 0.85),
        borderColor: rgb(0.87, 0.75, 0.5),
        borderWidth: 1,
      });
      page.drawText(slide.callout, {
        x: 58,
        y: 75,
        size: 11,
        font: sansBold,
        color: rgb(0.46, 0.29, 0.0),
      });
    }
  }

  return pdfDoc.save();
}

export function buildSampleWorkspaceData(ownerId: string): {
  decks: DeckRecord[];
  reviews: ReviewRecord[];
} {
  const now = '2026-11-28T10:15:00.000Z';
  const snapshot = {
    thesisId: DEFAULT_THESIS.id,
    version: DEFAULT_THESIS.version,
    selections: { ...DEFAULT_THESIS.selections },
    guidance: DEFAULT_THESIS.guidance,
    capturedAt: now,
  };

  const rootlineOutput: ReviewOutput = {
    summary:
      'Rootline Systems builds zero-trust cloud database pipeline orchestration in Berlin. Stated Seed stage, European geography, B2B enterprise software focus, and EUR 380k ARR align with the active Seed thesis, while post-money valuation terms remain unstated in the deck.',
    facts: [
      {
        key: 'company',
        label: 'Company',
        value: 'Rootline Systems GmbH',
        page: 1,
        excerpt: 'Rootline Systems GmbH — Zero-trust cloud database pipeline orchestration.',
        flag: 'none',
      },
      {
        key: 'sector',
        label: 'Sector',
        value: 'B2B Enterprise Software (Developer Infrastructure)',
        page: 2,
        excerpt: 'Rootline decouples state validation from CI/CD pipelines using a Rust verification core.',
        flag: 'none',
      },
      {
        key: 'stage',
        label: 'Stage',
        value: 'Seed',
        page: 1,
        excerpt: 'Round: EUR 2.5M Seed Financing | November 2026',
        flag: 'none',
      },
      {
        key: 'headquarters',
        label: 'Headquarters',
        value: 'Berlin, Germany',
        page: 1,
        excerpt: 'Headquarters: Berlin, Germany',
        flag: 'none',
      },
      {
        key: 'traction',
        label: 'Traction',
        value: '380,000 ARR across 14 mid-market customers (18.4% MoM trailing 6m)',
        currency: 'EUR',
        period: 'As of Oct 2026 / Trailing 6m',
        page: 4,
        excerpt: 'Contracted ARR: EUR 380,000 as of October 2026 across 14 mid-market B2B customers.',
        flag: 'visual_only',
        flagReason: 'Cohort retention chart requires analyst visual verification against raw slide table.',
      },
      {
        key: 'team',
        label: 'Team',
        value: '7 FTEs; CTO ex-Datadog Berlin, CEO ex-VP Security at Scalable Capital',
        page: 3,
        excerpt: 'Elena Rostova, CTO: 6 years at Datadog Berlin. Lukas Weber, CEO: Former VP Security Engineering at Scalable Capital.',
        flag: 'none',
      },
      {
        key: 'funding_ask',
        label: 'Funding Ask',
        value: '2,500,000 Seed round (800,000 angel syndicate committed); valuation cap unstated',
        currency: 'EUR',
        period: 'Current Seed Round',
        page: 5,
        excerpt: 'Raising EUR 2.5M Seed round (EUR 800k committed). Post-money valuation cap is not stated on this slide.',
        flag: 'missing',
        flagReason: 'Valuation cap and pre-money pricing are omitted from slide 5.',
      },
    ],
    criteria: [
      {
        id: 'stage',
        label: 'Target Stage (Seed)',
        status: 'matches',
        reason: 'Deck explicitly states an active Seed financing round.',
        evidence: 'Round: EUR 2.5M Seed Financing | November 2026',
        page: 1,
      },
      {
        id: 'sector',
        label: 'Target Sector (B2B Enterprise Software)',
        status: 'matches',
        reason: 'Product delivers enterprise database CI/CD orchestration software without hardware requirements.',
        evidence: 'Zero-trust cloud database pipeline orchestration for regulated EU enterprises.',
        page: 1,
      },
      {
        id: 'geography',
        label: 'Target Geography (Europe EU & UK)',
        status: 'matches',
        reason: 'Headquarters are located in Berlin, Germany within the European mandate.',
        evidence: 'Headquarters: Berlin, Germany',
        page: 1,
      },
      {
        id: 'guidance',
        label: 'Written Guidance (ARR > EUR 250k, Technical Team, Capital Efficiency)',
        status: 'unclear',
        reason: 'EUR 380k ARR and technical team match guidance, but valuation terms are missing and top 2 pilot LOIs require confirmation as binding revenue.',
        evidence: 'Top 2 pilot LOIs represent EUR 60k pipeline expansion; valuation cap not stated.',
        page: 4,
      },
    ],
    questions: [
      {
        id: 'q-root-1',
        question: 'Are the two EUR 60k pilot LOIs binding annual contracts or non-binding trials?',
        context: 'Clarifies how much of the EUR 380k ARR figure is contracted vs. conditional pipeline.',
        page: 4,
      },
      {
        id: 'q-root-2',
        question: 'What is the target pre-money valuation or cap for the EUR 2.5M Seed round?',
        context: 'Valuation cap is omitted on the financing slide alongside the EUR 800k angel note.',
        page: 5,
      },
    ],
    analystNotes: '',
  };

  const canopyOutput: ReviewOutput = {
    summary:
      'Canopy Grid AS develops grid stabilization firmware paired with custom sub-station sensor hardware in Oslo. The deck is Pre-Seed with EUR 45k ARR and relies on proprietary hardware deployment, placing stage and guidance outside the current Seed B2B software thesis.',
    facts: [
      {
        key: 'company',
        label: 'Company',
        value: 'Canopy Grid AS',
        page: 1,
        excerpt: 'Canopy Grid AS — Distributed Virtual Power Plant firmware and edge sensor network.',
        flag: 'none',
      },
      {
        key: 'sector',
        label: 'Sector',
        value: 'Climate & Energy (Hardware-enabled Grid Firmware)',
        page: 2,
        excerpt: 'Combines proprietary sub-station telemetry hardware with automated tariff bidding software.',
        flag: 'none',
      },
      {
        key: 'stage',
        label: 'Stage',
        value: 'Pre-Seed',
        page: 1,
        excerpt: 'Stage: Pre-Seed | EUR 800k Convertible Round',
        flag: 'none',
      },
      {
        key: 'headquarters',
        label: 'Headquarters',
        value: 'Oslo, Norway',
        page: 1,
        excerpt: 'Headquarters: Oslo, Norway',
        flag: 'none',
      },
      {
        key: 'traction',
        label: 'Traction',
        value: '45,000 ARR across 2 regional Nordic utility pilots',
        currency: 'EUR',
        period: 'FY 2026',
        page: 4,
        excerpt: 'EUR 45,000 ARR across 2 regional Nordic utility pilot deployments (FY 2026).',
        flag: 'none',
      },
      {
        key: 'team',
        label: 'Team',
        value: 'Dr. Arvid Lindqvist (PhD Smart Grid, ex-Vattenfall) and Ingrid Solberg (Embedded IoT)',
        page: 3,
        excerpt: 'Dr. Arvid Lindqvist, CEO: PhD in Smart Grid Topology. Ingrid Solberg, CTO: Embedded firmware architect.',
        flag: 'none',
      },
      {
        key: 'funding_ask',
        label: 'Funding Ask',
        value: '800,000 Pre-Seed SAFE at 5,000,000 valuation cap',
        currency: 'EUR',
        period: 'Pre-Seed SAFE',
        page: 5,
        excerpt: 'Seeking EUR 800k Pre-Seed SAFE at EUR 5.0M valuation cap.',
        flag: 'none',
      },
    ],
    criteria: [
      {
        id: 'stage',
        label: 'Target Stage (Seed)',
        status: 'outside_focus',
        reason: 'Company is raising an EUR 800k Pre-Seed round rather than a Seed round.',
        evidence: 'Stage: Pre-Seed | EUR 800k Convertible Round',
        page: 1,
      },
      {
        id: 'sector',
        label: 'Target Sector (B2B Enterprise Software)',
        status: 'outside_focus',
        reason: 'Solution requires custom sub-station hardware installation alongside utility firmware.',
        evidence: 'Requires custom hardware installation at each regional battery operator node.',
        page: 2,
      },
      {
        id: 'geography',
        label: 'Target Geography (Europe EU & UK)',
        status: 'unclear',
        reason: 'Headquartered in Oslo, Norway (EEA/Nordics), which is outside strict EU/UK wording unless EEA is permitted.',
        evidence: 'Headquarters: Oslo, Norway',
        page: 1,
      },
      {
        id: 'guidance',
        label: 'Written Guidance (ARR > EUR 250k, Technical Team, Capital Efficiency)',
        status: 'outside_focus',
        reason: 'EUR 45k ARR is below the EUR 250k threshold and the model involves hardware manufacturing.',
        evidence: 'EUR 45,000 ARR across 2 regional Nordic utility pilot deployments.',
        page: 4,
      },
    ],
    questions: [
      {
        id: 'q-can-1',
        question: 'Can the firmware operate on third-party utility meters without Canopy proprietary hardware?',
        context: 'Assesses whether hardware capex can be unbundled from software delivery.',
        page: 2,
      },
    ],
    analystNotes: '',
  };

  const orbitOutput: ReviewOutput = {
    summary:
      'Orbit Health Inc. offers clinical intake and cardiology telemetry software from Boston (Delaware C-Corp) with USD 1.1M ARR. Stage matches Seed, but US incorporation falls outside European geography focus and conflicting retention footnotes require diligence.',
    facts: [
      {
        key: 'company',
        label: 'Company',
        value: 'Orbit Health Inc.',
        page: 1,
        excerpt: 'Orbit Health Inc. — Clinical workflow automation and cardiology telemetry software.',
        flag: 'none',
      },
      {
        key: 'sector',
        label: 'Sector',
        value: 'Digital Health (Clinical Workflow Software)',
        page: 2,
        excerpt: 'Automates post-acute patient intake synthesis inside EHR environments.',
        flag: 'none',
      },
      {
        key: 'stage',
        label: 'Stage',
        value: 'Seed',
        page: 1,
        excerpt: 'Round: USD 3.5M Seed Financing',
        flag: 'none',
      },
      {
        key: 'headquarters',
        label: 'Headquarters',
        value: 'Boston, MA, United States (Delaware C-Corp)',
        page: 1,
        excerpt: 'Headquarters: Boston, MA (Delaware C-Corp) with clinical research partners in Zurich.',
        flag: 'none',
      },
      {
        key: 'traction',
        label: 'Traction',
        value: '1,100,000 ARR across 14 pilot clinics; conflicting 142% NRR vs 18% gross churn footnote',
        currency: 'USD',
        period: 'Trailing 12 months',
        page: 4,
        excerpt: 'Slide body states 142% NRR while footnote states 18% annual gross churn.',
        flag: 'conflicting',
        flagReason: 'High annual gross churn (18%) alongside 142% NRR needs cohort-level reconciliation.',
      },
      {
        key: 'team',
        label: 'Team',
        value: 'Prof. Mathieu Blanc (Clinical AI) and Dr. Claire Bennett (ex-VP Clinical Ops)',
        page: 3,
        excerpt: 'Prof. Mathieu Blanc, Co-Founder. Dr. Claire Bennett, CEO.',
        flag: 'none',
      },
      {
        key: 'funding_ask',
        label: 'Funding Ask',
        value: '3,500,000 Seed round at 16,000,000 cap',
        currency: 'USD',
        period: 'Current Seed Round',
        page: 5,
        excerpt: 'Raising USD 3.5M Seed round at USD 16M cap. Lead investor status not yet finalized.',
        flag: 'none',
      },
    ],
    criteria: [
      {
        id: 'stage',
        label: 'Target Stage (Seed)',
        status: 'matches',
        reason: 'Deck states an active USD 3.5M Seed round.',
        evidence: 'Round: USD 3.5M Seed Financing',
        page: 1,
      },
      {
        id: 'sector',
        label: 'Target Sector (B2B Enterprise Software)',
        status: 'unclear',
        reason: 'Vertical healthcare EHR workflow software overlaps B2B SaaS, but relies on pending FDA 510(k) regulatory clearance.',
        evidence: 'Architecture built for HIPAA compliance; FDA 510(k) regulatory pathway noted as pending.',
        page: 2,
      },
      {
        id: 'geography',
        label: 'Target Geography (Europe EU & UK)',
        status: 'outside_focus',
        reason: 'Headquartered and incorporated in Boston / Delaware, outside the Europe (EU & UK) geography mandate.',
        evidence: 'Headquarters: Boston, MA (Delaware C-Corp)',
        page: 1,
      },
      {
        id: 'guidance',
        label: 'Written Guidance (ARR > EUR 250k, Technical Team, Capital Efficiency)',
        status: 'unclear',
        reason: 'USD 1.1M ARR exceeds threshold, but conflicting retention/churn footnote requires verification.',
        evidence: 'Slide body states 142% NRR while footnote states 18% annual gross churn.',
        page: 4,
      },
    ],
    questions: [
      {
        id: 'q-orb-1',
        question: 'How is 142% NRR reconciled against the 18% annual gross churn figure in slide 4 footnote?',
        context: 'Cohort expansion vs. logo churn discrepancy.',
        page: 4,
      },
      {
        id: 'q-orb-2',
        question: 'What is the status and expected timeline of the FDA 510(k) submission?',
        context: 'Regulatory gate cited as pending on slide 2.',
        page: 2,
      },
    ],
    analystNotes: '',
  };

  const decks: DeckRecord[] = [
    {
      id: 'deck-rootline',
      ownerId,
      filename: 'Rootline_Systems_Seed.pdf',
      sizeBytes: 1843200,
      pages: 5,
      language: 'en',
      uploadedAt: '2026-11-28T09:30:00.000Z',
      permissionAcknowledgedAt: '2026-11-28T09:29:45.000Z',
      deletionState: 'active',
      reviewId: 'rev-rootline',
      isSample: true,
    },
    {
      id: 'deck-canopy',
      ownerId,
      filename: 'Canopy_Grid_PreSeed.pdf',
      sizeBytes: 1412000,
      pages: 5,
      language: 'en',
      uploadedAt: '2026-11-27T16:10:00.000Z',
      permissionAcknowledgedAt: '2026-11-27T16:09:40.000Z',
      deletionState: 'active',
      reviewId: 'rev-canopy',
      isSample: true,
    },
    {
      id: 'deck-orbit',
      ownerId,
      filename: 'Orbit_Health_Deck.pdf',
      sizeBytes: 2184000,
      pages: 5,
      language: 'en',
      uploadedAt: '2026-11-26T14:40:00.000Z',
      permissionAcknowledgedAt: '2026-11-26T14:39:15.000Z',
      deletionState: 'active',
      reviewId: 'rev-orbit',
      isSample: true,
    },
  ];

  const reviews: ReviewRecord[] = [
    {
      id: 'rev-rootline',
      deckId: 'deck-rootline',
      ownerId,
      filename: 'Rootline_Systems_Seed.pdf',
      language: 'en',
      pages: 5,
      createdAt: now,
      updatedAt: now,
      revision: 1,
      lastSavedBy: 'Illustrative Sample',
      lastSavedAt: now,
      thesisSnapshot: snapshot,
      modelVersion: 'illustrative-sample-v1',
      promptVersion: 'thesis-screening-v1',
      originalAiOutput: rootlineOutput,
      savedOutput: structuredClone(rootlineOutput),
      revisions: [
        {
          revisionNumber: 1,
          savedAt: now,
          authorLabel: 'Illustrative Sample',
          note: 'Initial illustrative extraction and thesis alignment.',
        },
      ],
      status: 'ready',
      isSample: true,
    },
    {
      id: 'rev-canopy',
      deckId: 'deck-canopy',
      ownerId,
      filename: 'Canopy_Grid_PreSeed.pdf',
      language: 'en',
      pages: 5,
      createdAt: '2026-11-27T16:12:00.000Z',
      updatedAt: '2026-11-27T16:12:00.000Z',
      revision: 1,
      lastSavedBy: 'Illustrative Sample',
      lastSavedAt: '2026-11-27T16:12:00.000Z',
      thesisSnapshot: snapshot,
      modelVersion: 'illustrative-sample-v1',
      promptVersion: 'thesis-screening-v1',
      originalAiOutput: canopyOutput,
      savedOutput: structuredClone(canopyOutput),
      revisions: [
        {
          revisionNumber: 1,
          savedAt: '2026-11-27T16:12:00.000Z',
          authorLabel: 'Illustrative Sample',
          note: 'Initial illustrative extraction and thesis alignment.',
        },
      ],
      status: 'ready',
      isSample: true,
    },
    {
      id: 'rev-orbit',
      deckId: 'deck-orbit',
      ownerId,
      filename: 'Orbit_Health_Deck.pdf',
      language: 'en',
      pages: 5,
      createdAt: '2026-11-26T14:43:00.000Z',
      updatedAt: '2026-11-26T14:43:00.000Z',
      revision: 1,
      lastSavedBy: 'Illustrative Sample',
      lastSavedAt: '2026-11-26T14:43:00.000Z',
      thesisSnapshot: snapshot,
      modelVersion: 'illustrative-sample-v1',
      promptVersion: 'thesis-screening-v1',
      originalAiOutput: orbitOutput,
      savedOutput: structuredClone(orbitOutput),
      revisions: [
        {
          revisionNumber: 1,
          savedAt: '2026-11-26T14:43:00.000Z',
          authorLabel: 'Illustrative Sample',
          note: 'Initial illustrative extraction and thesis alignment.',
        },
      ],
      status: 'ready',
      isSample: true,
    },
  ];

  return { decks, reviews };
}
