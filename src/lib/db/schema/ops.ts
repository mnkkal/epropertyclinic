import {
  pgSchema,
  uuid,
  varchar,
  text,
  boolean,
  integer,
  bigint,
  timestamp,
  index,
} from 'drizzle-orm/pg-core';

export const opsSchema = pgSchema('ops');

export const backupPolicies = opsSchema.table('backup_policies', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 100 }).notNull().unique(),
  scheduleCron: varchar('schedule_cron', { length: 100 }).notNull(),
  timezone: varchar('timezone', { length: 50 }).notNull().default('Asia/Kolkata'),
  scope: varchar('scope', { length: 50 }).notNull(),
  retentionDays: integer('retention_days').notNull().default(30),
  isEnabled: boolean('is_enabled').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const backupDestinations = opsSchema.table('backup_destinations', {
  id: uuid('id').primaryKey().defaultRandom(),
  provider: varchar('provider', { length: 30 }).notNull(),
  bucketName: varchar('bucket_name', { length: 150 }).notNull(),
  prefix: varchar('prefix', { length: 255 }).notNull().default('backups'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const backupRuns = opsSchema.table(
  'backup_runs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    policyId: uuid('policy_id').references(() => backupPolicies.id),
    scope: varchar('scope', { length: 50 }).notNull(),
    status: varchar('status', { length: 30 }).notNull().default('QUEUED'),
    snapshotTimestamp: timestamp('snapshot_timestamp', { withTimezone: true }).notNull().defaultNow(),
    recordsCount: integer('records_count').notNull().default(0),
    filesCount: integer('files_count').notNull().default(0),
    totalBytes: bigint('total_bytes', { mode: 'number' }).notNull().default(0),
    manifestSha256: varchar('manifest_sha256', { length: 64 }),
    errorMessage: text('error_message'),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
  },
  (table) => [
    index('idx_backup_runs_status').on(table.status),
  ]
);

export const backupArtifacts = opsSchema.table('backup_artifacts', {
  id: uuid('id').primaryKey().defaultRandom(),
  runId: uuid('run_id').notNull().references(() => backupRuns.id, { onDelete: 'cascade' }),
  artifactKind: varchar('artifact_kind', { length: 50 }).notNull(),
  storagePath: varchar('storage_path', { length: 500 }).notNull(),
  byteSize: bigint('byte_size', { mode: 'number' }).notNull(),
  checksumSha256: varchar('checksum_sha256', { length: 64 }).notNull(),
  isEncrypted: boolean('is_encrypted').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const backupItems = opsSchema.table('backup_items', {
  id: uuid('id').primaryKey().defaultRandom(),
  runId: uuid('run_id').notNull().references(() => backupRuns.id, { onDelete: 'cascade' }),
  assetId: uuid('asset_id'),
  provider: varchar('provider', { length: 30 }).notNull(),
  sourceKey: varchar('source_key', { length: 500 }).notNull(),
  byteSize: bigint('byte_size', { mode: 'number' }).notNull(),
  checksumSha256: varchar('checksum_sha256', { length: 64 }),
  status: varchar('status', { length: 20 }).notNull().default('captured'),
  errorDetail: text('error_detail'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const assetBackupHolds = opsSchema.table('asset_backup_holds', {
  id: uuid('id').primaryKey().defaultRandom(),
  runId: uuid('run_id').notNull().references(() => backupRuns.id, { onDelete: 'cascade' }),
  assetId: uuid('asset_id').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const restoreRuns = opsSchema.table('restore_runs', {
  id: uuid('id').primaryKey().defaultRandom(),
  sourceRunId: uuid('source_run_id').references(() => backupRuns.id),
  mode: varchar('mode', { length: 50 }).notNull(),
  status: varchar('status', { length: 30 }).notNull().default('STAGED'),
  requestedBy: uuid('requested_by').notNull(),
  approvedBy: uuid('approved_by'),
  approvedAt: timestamp('approved_at', { withTimezone: true }),
  preRestoreBackupRunId: uuid('pre_restore_backup_run_id').references(() => backupRuns.id),
  recordsRestored: integer('records_restored').notNull().default(0),
  filesRestored: integer('files_restored').notNull().default(0),
  errorMessage: text('error_message'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  completedAt: timestamp('completed_at', { withTimezone: true }),
});

export const restoreItems = opsSchema.table('restore_items', {
  id: uuid('id').primaryKey().defaultRandom(),
  restoreRunId: uuid('restore_run_id').notNull().references(() => restoreRuns.id, { onDelete: 'cascade' }),
  entityType: varchar('entity_type', { length: 50 }).notNull(),
  sourceId: varchar('source_id', { length: 100 }).notNull(),
  targetId: uuid('target_id'),
  actionTaken: varchar('action_taken', { length: 50 }).notNull(),
  outcome: varchar('outcome', { length: 20 }).notNull(),
  detail: text('detail'),
});

export const systemWriteGate = opsSchema.table('system_write_gate', {
  id: integer('id').primaryKey().default(1),
  isLocked: boolean('is_locked').notNull().default(false),
  reason: varchar('reason', { length: 255 }),
  lockedBy: uuid('locked_by'),
  lockedAt: timestamp('locked_at', { withTimezone: true }),
  epoch: bigint('epoch', { mode: 'number' }).notNull().default(1),
});
