# Open work

The [feature overview](../README.md#features) describes what the application supports. The [product scope](../PROJECT_PLAN.md) defines the constraints on changes.

## Approved direction

The Folio interface is implemented across the tracker, reviewed intake, optional guidance and public pages. Protected staging and isolated recovery support a controlled pilot once the owner approves the release and the production checks pass. Production migration and deployment remain pending.

## Known limitations

- Legacy and imported archives have no previous stage. Older analyses have unknown provenance until regeneration. Neither can be reconstructed reliably.
- Import receipts reconcile for 24 hours. Successful imports prune up to 100 expired records for that owner. Inactive accounts can retain expired rows indefinitely. A physical deletion deadline would require a separate retention decision.
- CSV export uses the active or archived view from the Jobs menu. XLSX also respects search, filters and sort. XLSX import is still an idea.
- Without a working shared Redis store, sign-in and URL import throttling applies per process. The [AI quota](schema.md#ai-usage) uses PostgreSQL independently.

## Verification gaps

- Confirm the latest protected host has an exact Google redirect registration before live account testing. Keep the previous working callback. In the next human walkthrough, observe whether people open jobs from the whole card and find the separate Actions menu, dates and review corrections unaided.

- Monitor large lists and 500-row review pauses during the pilot. Paired hosted requests with 800 and 400 active jobs passed. Measure peak traffic, slow-device long tasks, sustained memory and tail latency before widening access.
- Verify the deployed framework and proxy against the qualified Next.js 16.5.2 inputs. Monitor framework, Prisma tooling, HTML parsing and ExcelJS advisories on both release lines. Reassess before using MySQL, additional DOM helpers or workbook intake.
- Prove isolation, a current backup restore, [migration and recovery](schema.md#upgrade-and-recovery), canonical Google sign-in and stale submissions across the actual routing change. Retain synthetic account isolation evidence. Check live cancellation and switching when available, external posting retrieval with approved fixtures and provider-dependent uploads before enabling AI. See [development and release checks](architecture.md#local-development).
- Local Chromium, Firefox and WebKit checks found that the six Base UI Export guards redirect focus immediately. Verify actual announcements, menu return, native controls, deletion and recovery with human screen-reader users and on physical iOS and Android devices. Run the consented usability study.
- Expand ownership and server-action coverage where paths still lack denial tests. Keep screenshots current when visible workflows change.

## Candidates for evaluation

These are options carried forward from earlier planning. Inclusion here does not authorize implementation.

| Area | Possible next step | Decision or evidence needed |
| --- | --- | --- |
| Jobs | Add deadline filters to the Jobs list | Check for remaining search needs with the combined agenda. |
| Import | Add a public source or XLSX review | Confirm a stable source contract or real workbook examples. Preserve validation and review. |
| Analysis | Explore further changes to report content | Compare representative postings while preserving freshness and eligibility checks. |
| Preparation | Explore evidence-based tailoring, cover letters, outreach drafts, STAR stories, practice tracking or saved reports | Establish user value and decide what, if anything, to retain. Keep outreach manual. |
| Analytics | Explore weekly reviews, response rates, aging and source comparisons | Define metrics and check data sufficiency. Current status alone cannot reconstruct transitions. |
| Reliability | Improve accessibility, monitoring and regression coverage | Start from reproducible failures and avoid collecting private content. |

Earlier phase numbers in the [build log](build-log.md) refer to historical plans. Longer-range ideas such as a browser extension and broader discovery remain undecided.
