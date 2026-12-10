# Thesis Screening - Group-agreed design

Adopted 2026-11-30. Reconstructed from pages 3 and 7-10 of [Deliverable 1](reference/group-agreed-2026-11-30/Thesis_Screening_Deliverable_1.pdf), confirmed by the user as the group's agreed reference. The original Markdown and its machine-readable tokens were referenced but not supplied. This file records only the values and rules visible in the PDF, without inventing missing tokens.

This is the planned working-prototype specification, paired with root `PRD.md`. The original landing implementation record is archived unchanged at `thesis-vc/DESIGN.md.bak`; the earlier Stitch class-demo target is at `thesis-vc/V1-DESIGN.md.bak`. The running app has not been changed.

## Visual system

| Role | Agreed value or rule |
| --- | --- |
| Canvas | `#F4F2E9` ivory |
| Task surfaces | `#FFFEF9` |
| Primary action | `#10231A` forest green with ivory text |
| Secondary text | `#5F6B5F`, darkened for contrast |
| Status | Green matches; amber unclear; brown outside focus; always include wording |
| Headings | EB Garamond |
| Controls and reading text | DM Sans, 14-16px operational text |
| Geometry | 2px badges; 4px controls; 8px panels |
| Interaction targets | Minimum 44px |

The supplied Stitch direction guides composition after contradictory tokens, screenshot mismatches, and unsupported generated claims are reconciled. The new group palette takes precedence over the earlier navy/cobalt and Libre Caslon target. Exact status colors, remaining type scales, shadows, spacing tokens, and focus colors are not specified in the supplied PDF.

## Screens and interactions

- **Sign-in:** email magic link; send/resend, pending, expired, and error states. First sign-in opens profile; returning users reopen their saved workspace.
- **Profile:** required display name; optional fund and job title; read-only verified email; initials instead of avatar upload. Save/cancel, unsaved and error states; persisted edits survive reauthentication.
- **Workspace:** saved deck filename, date, status, open-review and upload actions; explicit empty state and labeled deck cards.
- **Thesis:** structured stage, sector and geography inputs with selection or explicit Any; written guidance up to 1,000 characters; versioned criteria preview beside the inputs. Existing reviews retain their snapshot.
- **Upload:** actual file picker and summary, thesis snapshot, permitted-use acknowledgment, provider/retention notice, and analyze control. Server-side limits: one permitted English/Spanish PDF, 20 MB, 40 pages. Invalid/encrypted files fail before AI dispatch.
- **Review:** editable findings, criterion explanations, notes and questions on the left; original PDF with page, zoom and clickable citations on the right. Show saved revision, save/cancel, export and delete controls. Named processing stages, elapsed time and bounded retries represent actual job state.
- **Data and deletion:** actual provider, retention, backup and deletion disclosures. Confirm the named deck before deletion; revoke application access immediately and retry application cleanup within 24 hours.

Routes: `/sign-in`, `/app/profile`, `/app`, `/app/thesis`, `/app/upload`, `/app/reviews/:id`, `/app/data`. Header links reopen thesis, upload, disclosures, and profile. Private review deep links require authentication and validated internal return routes. Refresh resumes persisted status; thesis changes require explicit reanalysis of existing reviews.

## Evidence, corrections and export

Use matches, outside_focus, and unclear assessments with English explanations and supporting evidence or explicit missing-information reasons. Missing information never becomes a match. Numerical fit scores, investment recommendations and automatic rejection are outside v1.

Citations open the actual original 1-based PDF page. Preserve values, currencies, periods and evidence excerpts. Flag missing, unreadable and conflicting content. Visual-only evidence requires analyst verification; do not label company claims externally verified.

Preserve original AI output and author/time provenance for saved corrections. Mark affected explanations for re-evaluation without overwriting analyst edits. Failed saves retain input. Require save/discard before exporting unsaved edits. The English PDF brief reflects the latest saved revision, corrected findings, criteria, questions, filename/page references and revision identity.

## Responsive and accessible behavior

Below 900px, stack review panes and provide a named source jump. Below 600px, use an accessible navigation menu and labeled deck cards. Retain visible keyboard focus, field labels, status text, 44px controls, unsaved-change prompts and input after failed saves. Respect reduced motion. Show success only after the real operation succeeds.

## Sketch provenance and truthful content

PDF page 8 illustrates sign-in/profile, page 9 workspace plus thesis/upload sequence, and page 10 evidence review plus data/deletion. Thesis and upload are separate routes even though one board summarizes their sequence. All sketch data is illustrative. Elena Martín is a fictional persona hypothesis; the illustrative fund is not an endorsement. Sketches do not demonstrate a completed backend or measured performance.

The original standalone SVG/PNG assets are not included. Consult the preserved PDF for boards. Use actual provider and retention terms when implementation is configured; do not publish unmeasured accuracy, time-saving, verified-fund, or completed-deletion claims.

Landing update, 2026-11-30: the subsequently requested new landing page is implemented and published in `thesis-vc/`. Its implementation record is `thesis-vc/DESIGN.md`, deployment record `thesis-vc/DEPLOYMENT.md`. The full working prototype specified here remains planned.
