export const config = {
  port: 3000,
  jwtSecret: "medlaunch-demo-secret",
  downloadSecret: "medlaunch-download-secret",
  uploadDirectory: "storage/uploads",
  maxUploadBytes: 5 * 1024 * 1024,
  downloadTokenTtlSeconds: 15 * 60,
  requestIdHeader: "x-request-id",
  idempotencyHeader: "idempotency-key"
} as const;
