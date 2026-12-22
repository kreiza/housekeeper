---
id: migrations
layer: area
summary: Review brief for schema and data migrations, covering reversibility, data safety, locking and deploy order
detect:
  paths: ["**/migrations/**", "**/Migrations/**", "**/alembic/**", "**/db/migrate/**", "**/db/migration/**", "**/db/changelog/**"]
---
## Review brief

Review every migration file and every model or schema change that should have produced one. The migration tool's own idioms live in its technology pack.

- **Downgrade path.**
  - The down step really reverses the up step.
  - If it can't (dropped data, lossy type change), it fails loudly with a comment saying why, and the PR says so.
  - An empty down step is a finding.
- **No data loss without an explicit backfill.**
  - Dropping or renaming a column or table, narrowing a type, or adding `NOT NULL` to a populated column needs a backfill step and a stated plan for existing rows.
  - Generated migrations often render a rename as drop + add, which loses the data. Use the tool's rename operation.
- **Generated output was reviewed, not committed raw.** Check for:
  - spurious drops (models the generator didn't see),
  - missing server defaults,
  - unnamed constraints,
  - enum and type changes it can't detect.
- **Lock impact on large tables.**
  - Indexes on populated tables are built without blocking writes (`CREATE INDEX CONCURRENTLY` on PostgreSQL, outside a transaction).
  - `NOT NULL` is staged: add the column nullable, backfill in batches, add `CHECK (...) NOT VALID`, `VALIDATE CONSTRAINT`, then `SET NOT NULL`.
  - FKs are added `NOT VALID` and validated separately.
  - Type changes that rewrite the table are called out.
  - A `lock_timeout` is set for DDL on hot tables.
- **Data migrations are separate from schema migrations.**
  - Backfills are batched, idempotent (safe to re-run) and don't import the application's current models. Use plain SQL or table stubs, because the models will change later.
  - Large backfills run as a job, not inside the deploy transaction.
- **Schema and code deploy order.** For each change, state which ships first.
  - *Expand* (add nullable columns or tables, new indexes) ships before the code that uses it.
  - *Contract* (drop columns, add constraints old code would violate) ships after no running code depends on the old shape.
  - Mid-rollout, old and new code both run against the new schema.
- **One linear history.** No branched or conflicting migration history. The new migration follows the current latest one.
- **Defaults and constraints live in the database** (server defaults, named `UNIQUE`/`CHECK`/FK), not only in application code.
- **Applied migrations are never edited.** Fix forward with a new migration.

## Sensitive paths

Init proposes these defaults. The project confirms or edits them in the area's reviewer. Add the migration tool's own folder when it has a different name.

- `**/migrations/**`, `**/Migrations/**` (most tools, EF Core)
- `**/alembic/**` (Python)
- `**/db/migrate/**` (Rails)
- `**/db/migration/**`, `**/db/changelog/**` (Flyway, Liquibase)
