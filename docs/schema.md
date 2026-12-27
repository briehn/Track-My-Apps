# Data model and ownership

[Prisma schema](../prisma/schema.prisma) defines the current models, fields, enums, indexes and relations. [Migrations](../prisma/migrations/) record database changes. This guide explains how the application uses them.

## Ownership and deletion

| Record | Ownership and lifetime |
| --- | --- |
| `User`, `Account`, `Session`, `VerificationToken` | Auth.js uses the Prisma adapter. Product records belong to the internal user ID. Account and session rows cascade with that user. Verification tokens have no user foreign key. |
| `UserProfile` | Optional, unique per user. Stores approved career fields and optional resume text. The schema has no file attachment or separate suggestion history. |
| `Job` | One user's application. An archive retains related data and can hold one previous status. [Deletion](../src/features/jobs/actions.ts) requires explicit confirmation and an owner-scoped write. |
| `Note`, `JobContact` | Each belongs to a user and a job. Contact outreach state, last contact and follow-up dates are independent of application dates. |
| `ImportReceipt` | The key combines user, operation and row. A receipt stores the request digest, created IDs keyed by source line and expiry. User deletion cascades. Job deletion leaves replay protection intact. |
| `JobAnalysis` | Optional, unique by job ID. Access follows the owned job. Reanalysis updates the same record and its server-only source digest. |
| `JobAnalysisRun`, `JobMatchRun` | User and job references identify usage history. These rows do not contain the generated reports. |

Foreign keys independently check that the user and job exist. They cannot guarantee the job belongs to that user. Derive the owner from the session, verify the parent before insertion and scope child access to both. See [contact scope](../src/features/contacts/queries.ts) and [note actions](../src/features/notes/actions.ts).

Deleting a job cascades to notes, contacts, analysis and both job run tables. It leaves per-user quotas intact. Deleting a user also cascades to the profile, jobs and usage records. Revisit cascades before introducing sharing or retention requirements.

[Import receipts](../prisma/migrations/20261226000000_add_import_receipt/migration.sql) are additive and require no backfill. The review authorizes writes for 30 minutes. Matching receipts can reconcile results for 24 hours. Expired receipts are ignored. Each new import transaction that commits for that owner prunes up to 100 expired rows, potentially once per successful bulk line. Lookups and full replays do not prune. Inactive owners can retain expired rows indefinitely. They contain no source text. Expand the schema before switching writers and drain old writers. On downgrade disable incompatible confirmations, retain the table and preserve newer edits.

## Domain rules

- [Job forms](../src/features/jobs/schemas.ts) require a company and title, each containing a letter from any script. Salary bounds are nonnegative integers. The minimum cannot exceed the maximum. New and changed deadlines, job and contact follow-ups and last-contact days use UTC midnight. Unchanged historical timestamps keep their stored precision and display their UTC day. Job, profile and contact links use [HTTP or HTTPS validation](../src/lib/url.ts). Importing a URL requires additional [network checks](architecture.md#imports-and-exports).
- Jobs start at `SAVED` by default. Only an ordinary change from another active stage into `APPLIED` sets a missing `appliedAt`. Imports and restores preserve the original value, including null. The active list includes every status except `ARCHIVED`, including `REJECTED`.
- [Archive history](../prisma/migrations/20261226010000_add_previous_status/migration.sql) adds nullable `Job.previousStatus`. PostgreSQL permits a value only on an archived row and excludes `ARCHIVED` as the prior stage. New archives capture the preceding stage. Restoration clears it. Imported archives and older archives with no history remain unknown.
- [Profile validation](../src/features/profiles/schemas.ts) allows an unselected target, predefined titles and Other with a required custom title, freeform location, a structured experience range, deduplicated work preferences and skills split on commas or newlines. [Contact validation](../src/features/contacts/schemas.ts) constrains contact types and outreach states. Contact details are entered manually.

## AI usage

[Policy](../src/features/ai-usage/policy.ts) assigns five actions to three daily allowances per user, including in development.

| Quota per UTC day | Actions | Result in the application |
| --- | --- | --- |
| `JOB_ANALYSIS` · 3 | Analyze a saved job description | [Analysis](../src/features/job-analysis/actions.ts) saves structured fields and a run with optional model and token metadata. |
| `CAREER_GUIDANCE` · 5 shared | [Match](../src/features/job-match/actions.ts) and [interview prep](../src/features/interview-prep/actions.ts) both need saved analysis. Match also requires a profile. | Reports are transient. Both actions record a `JobMatchRun` in production after checking the saved inputs again. |
| `PROFILE_EXTRACTION` · 3 shared | [Extract suggestions](../src/features/profiles/actions.ts) from saved resume text or an uploaded file | Users review and apply suggestions before saving a profile. |

[Analysis provenance](../prisma/migrations/20261226020000_add_analysis_source_hash/migration.sql) adds nullable `JobAnalysis.sourceDescriptionHash`. The [versioned SHA-256 digest](../src/features/job-analysis/staleness.ts) uses the normalized text sent for analysis. Missing and unsupported versions mean unknown. A changed or removed description makes a known result stale. Never infer a source from the current job or its update time.

[Quota enforcement](../src/features/ai-usage/quota.ts) uses PostgreSQL transactions. Before the provider call, reserve a unit on `AiUsageDaily` (unique by user, quota and UTC day), claim the user's single `AiUsageConcurrency` slot and create a pending `AiUsageReservation`. The reservation records feature and lifecycle metadata only.

Completion consumes the unit and frees the slot. Release refunds the unit on generation failure. Only pending reservations can settle. The [client](../src/features/ai-usage/openai-client.ts) disables retries and uses a 30-second timeout. A later reservation attempt for the same user reclaims expired 60-second leases. Quota settlement precedes the analysis save, so a persistence failure can still consume a unit.

## Upgrade and recovery

Drain incompatible writers before enabling the new behavior. Apply the two additive migrations in order after the receipt migration, verify migration status, the archive check and row counts, then enable clients generated from the expanded schema. Neither column has a default or backfill. If interrupted, inspect the migration ledger and actual columns before resuming. Each expansion is a single PostgreSQL statement.

Keep both columns, receipts and saved data during application rollback. Retain the guarded writers or freeze stage changes, analysis generation and incompatible import confirmations, including old server instances. A legacy writer can archive without history or replace analysis without updating the digest. The archive constraint alone cannot prevent these cases. Use read-only access for older code or limit its privileges to compatible operations. Resume only after verifying the writer versions. Never replace newer user edits with a pre-upgrade snapshot.
