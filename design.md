# Design Notes

## Domain and assumptions

I modeled the domain around a `Report` document with nested `entries`, `metadata`, `attachments`, and `auditLog`. This satisfies the requirement for a resource with many fields and nested collections while keeping the domain easy to explain.

Required report fields:

- `businessKey`
- `title`
- `description`
- `status`
- `category`
- `severity`
- `ownerTeam`
- `dueDate`
- `tags`
- `metadata`
- `entries`

Optional fields:

- `publishedAt`
- `attachments`

Required entry fields:

- `title`
- `description`
- `priority`
- `status`
- `score`
- `owner`
- `dueDate`
- `tags`

## Schema and persistence

The persistence model is document-oriented and in-memory. Each report is stored as a single `ReportDocument`. This matches the challenge’s NoSQL-style requirement without needing real database setup.

If moved to production, the natural indexes would be:

- primary key on `id`
- unique key on `businessKey`
- secondary access on `status`, `severity`, and `ownerTeam`

## Authentication and authorization

Authentication uses JWTs signed with a local secret. Roles:

- `reader`
- `editor`
- `admin`

Authorization:

- `reader`: read reports and download attachments
- `editor`: create, update, and upload attachments
- `admin`: editor permissions plus approval-sensitive actions

## GET endpoint design

`GET /reports/:id` supports:

- rich hierarchical output
- `view=summary`
- selective inclusion through `include`
- nested entry pagination
- nested entry filtering and sorting
- computed metrics such as totals, average score, derived status, and next due date

## Update semantics and concurrency

`PUT /reports/:id` supports:

- `mode=merge` for partial semantics
- `mode=replace` for full semantics

Concurrency protection:

- request-body `version`
- optional `If-Match` header using the current ETag

Idempotency uses `Idempotency-Key` plus a payload hash. Same key plus same payload returns the cached result. Same key plus different payload returns a conflict.

## Custom business rule

Approved reports cannot be edited by an `editor` unless `reopenRequested=true` is included. That transition reopens the report into `in_review` and ensures the lifecycle rule is visible in the audit trail.

## File uploads and secure access

Uploads use multipart form data with MIME-type and size validation. Files are stored through a storage abstraction, and downloads use expiring signed tokens.

For production malware scanning, I would:

- write uploads to quarantine storage
- emit a scan event
- release files only after a clean result
- block and alert on malicious files

## Async side effects and failure handling

Creating a report enqueues an asynchronous notification job. Jobs retry with basic backoff and move to dead-letter state after the retry budget is exhausted. This demonstrates decoupling and recoverable failure handling.

## Observability

The service uses structured JSON logs and propagates a request ID in headers and error responses. Error payloads are normalized with:

- `code`
- `message`
- `details`
- `requestId`

## Code quality practices

- strict TypeScript
- Zod validation at the API boundary
- controller/service/repository separation
- explicit domain types
- centralized error handling
- input sanitization
- clean, explainable abstractions

If I continued this further, I would add automated integration tests, ESLint, and Prettier.

## Scaling considerations

The HTTP layer is stateless, so it can scale horizontally. The current stateful components are in-memory stores for reports, idempotency keys, jobs, and files. In production these would move to shared infrastructure such as a document database, Redis, a real queue, and object storage.
