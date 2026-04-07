# Backend API Challenge Solution

This project implements a backend API in Node.js with TypeScript for a report-management domain. It is built to satisfy the challenge requirements around API quality, authentication, validation, idempotency, concurrency control, file uploads, async side effects, and explainability.

## Stack

- Node.js + TypeScript
- Express
- Zod
- Multer
- JWT
- In-memory document-style persistence

## Setup

```bash
npm install
npm run dev
```

The API runs on `http://localhost:3000`.

## Demo authentication

Generate demo JWTs:

```bash
npm run tokens
```

Roles:

- `reader`
- `editor`
- `admin`

Permissions:

- `reader` can fetch reports and download attachments
- `editor` can create reports, update reports, and upload attachments
- `admin` has editor permissions plus approval-level actions

## Custom business rule

Approved reports cannot be edited by a normal `editor` unless the update payload includes `reopenRequested: true`. When that happens, the report transitions back to `in_review` and the change is captured in the audit history.

## Required headers

- `Authorization: Bearer <jwt>`
- `Idempotency-Key: <unique-value>` for `POST /reports` and `PUT /reports/:id`
- `If-Match: "<version>"` for strict update concurrency

## Endpoints

### `GET /reports/:id`

Supports:

- `view=summary`
- `include=entries,attachments,metrics,metadata,audit`
- `page`
- `size`
- `entryStatus`
- `priority`
- `sortBy=updatedAt|createdAt|score|dueDate|priority`
- `sortOrder=asc|desc`

Example:

```bash
curl -H "Authorization: Bearer <reader-token>" "http://localhost:3000/reports/11111111-1111-4111-8111-111111111111?include=entries,metrics&entryStatus=open&sortBy=score&sortOrder=desc"
```

### `POST /reports`

Example:

```bash
curl -X POST "http://localhost:3000/reports" \
  -H "Authorization: Bearer <editor-token>" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: create-report-001" \
  -d '{
    "businessKey": "OPS_Q3_2026",
    "title": "Q3 Operations Readiness Report",
    "description": "Tracks Q3 readiness items across the operations team.",
    "status": "draft",
    "category": "Operations",
    "severity": "medium",
    "ownerTeam": "Platform Reliability",
    "dueDate": "2026-07-10T12:00:00.000Z",
    "publishedAt": "2026-04-04T12:00:00.000Z",
    "tags": ["ops", "q3"],
    "metadata": {
      "sourceSystem": "Jira",
      "region": "NA",
      "department": "Engineering",
      "costCenter": "ENG-42",
      "reviewerNotes": "Initial draft",
      "trend": "stable"
    },
    "entries": [
      {
        "title": "Close onboarding gaps",
        "description": "Document deployment ownership before the next release cycle.",
        "priority": "high",
        "status": "open",
        "score": 78,
        "owner": "Nina",
        "dueDate": "2026-05-01T10:00:00.000Z",
        "tags": ["release", "ownership"]
      }
    ]
  }'
```

### `PUT /reports/:id`

Supports `mode=merge` and `mode=replace`.

```bash
curl -X PUT "http://localhost:3000/reports/11111111-1111-4111-8111-111111111111?mode=merge" \
  -H "Authorization: Bearer <editor-token>" \
  -H "Content-Type: application/json" \
  -H 'If-Match: "1"' \
  -H "Idempotency-Key: update-report-001" \
  -d '{
    "version": 1,
    "title": "Q2 Operations Stability Report - Revised",
    "reopenRequested": false
  }'
```

### `POST /reports/:id/attachment`

Accepts multipart form data with the file field named `attachment`.

```bash
curl -X POST "http://localhost:3000/reports/11111111-1111-4111-8111-111111111111/attachment" \
  -H "Authorization: Bearer <editor-token>" \
  -F "attachment=@./example.pdf"
```

The response includes an expiring `downloadUrl`.

## Side effect strategy

Creating a report enqueues an in-memory notification job. Jobs retry with backoff up to three times. If the `businessKey` contains `deadletter`, the queue intentionally simulates repeated downstream failure so you can demonstrate dead-letter handling.

## Explicit answers to prompt questions

### Report fields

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

Optional report fields:

- `publishedAt`
- `attachments`

System-generated report fields:

- `id`
- `createdAt`
- `updatedAt`
- `createdBy`
- `updatedBy`
- `version`
- `auditLog`
- `sideEffect`

Required nested entry fields:

- `title`
- `description`
- `priority`
- `status`
- `score`
- `owner`
- `dueDate`
- `tags`

System-generated nested entry fields:

- `id`
- `createdAt`
- `updatedAt`

### Roles and permissions

- `reader`: can read reports and download attachments
- `editor`: can read reports, create reports, update reports, and upload attachments
- `admin`: all editor permissions plus approval-sensitive actions such as creating reports directly in `approved` state

### Download link validity and access

- Download links are valid for `15 minutes`
- A valid signed download token is required
- The download endpoint also requires authentication
- Authenticated `reader`, `editor`, and `admin` users may use the download link

### Payloads required by the business logic

Create report payload example:

```json
{
  "businessKey": "OPS_Q3_2026",
  "title": "Q3 Operations Readiness Report",
  "description": "Tracks Q3 readiness items across the operations team.",
  "status": "draft",
  "category": "Operations",
  "severity": "medium",
  "ownerTeam": "Platform Reliability",
  "dueDate": "2026-07-10T12:00:00.000Z",
  "publishedAt": "2026-04-04T12:00:00.000Z",
  "tags": ["ops", "q3"],
  "metadata": {
    "sourceSystem": "Jira",
    "region": "NA",
    "department": "Engineering",
    "costCenter": "ENG-42",
    "reviewerNotes": "Initial draft",
    "trend": "stable"
  },
  "entries": [
    {
      "title": "Close onboarding gaps",
      "description": "Document deployment ownership before the next release cycle.",
      "priority": "high",
      "status": "open",
      "score": 78,
      "owner": "Nina",
      "dueDate": "2026-05-01T10:00:00.000Z",
      "tags": ["release", "ownership"]
    }
  ]
}
```

Merge update payload example:

```json
{
  "version": 1,
  "title": "Q2 Operations Stability Report - Revised"
}
```

Approved report reopening payload example for an `editor`:

```json
{
  "version": 2,
  "reopenRequested": true,
  "title": "Updated title after reopening"
}
```

Attachment upload payload:

- `multipart/form-data`
- file field name must be `attachment`

## Extensions and next steps for production-grade evolution

- Replace the in-memory report store with a real document database such as MongoDB or DynamoDB
- Move idempotency records to Redis or another shared durable store for multi-instance safety
- Replace the in-memory job runner with a real queue such as BullMQ, RabbitMQ, or SQS
- Store attachments in object storage such as Amazon S3 instead of local disk
- Add malware scanning with a quarantine flow before making uploaded files downloadable
- Add automated integration tests for auth, validation, concurrency, idempotency, and file uploads
- Add ESLint, Prettier, and CI checks for stronger code quality enforcement
- Move secrets and runtime configuration into environment variables
- Add rate limiting, metrics dashboards, and alerting for production observability
- Integrate with a real identity provider if the system needs non-demo authentication

## Notes

- Persistence is intentionally in-memory because the prompt does not require a real database.
- Uploaded files are stored under `storage/uploads`.
- Production malware scanning is described in `design.md`.
