-- Migration 000003: Operational tables for Backup & Restore Engine (ops schema)

CREATE TABLE IF NOT EXISTS ops.backup_policies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(100) NOT NULL UNIQUE,
  schedule_cron VARCHAR(100) NOT NULL,
  timezone VARCHAR(50) NOT NULL DEFAULT 'Asia/Kolkata',
  scope VARCHAR(50) NOT NULL CHECK (scope IN ('database_only', 'media_only', 'complete')),
  retention_days INT NOT NULL DEFAULT 30,
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ops.backup_destinations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider VARCHAR(30) NOT NULL CHECK (provider IN ('local', 'minio', 's3')),
  bucket_name VARCHAR(150) NOT NULL,
  prefix VARCHAR(255) NOT NULL DEFAULT 'backups',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ops.backup_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  policy_id UUID REFERENCES ops.backup_policies(id),
  scope VARCHAR(50) NOT NULL CHECK (scope IN ('database_only', 'media_only', 'complete')),
  status VARCHAR(30) NOT NULL DEFAULT 'QUEUED' CHECK (status IN ('QUEUED', 'SNAPSHOTTING', 'COPYING_FILES', 'VERIFYING', 'ENCRYPTING', 'COMPLETE', 'PARTIAL', 'FAILED', 'CANCELLED')),
  snapshot_timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  records_count INT NOT NULL DEFAULT 0,
  files_count INT NOT NULL DEFAULT 0,
  total_bytes BIGINT NOT NULL DEFAULT 0,
  manifest_sha256 VARCHAR(64),
  error_message TEXT,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_backup_runs_status ON ops.backup_runs(status);

CREATE TABLE IF NOT EXISTS ops.backup_artifacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id UUID NOT NULL REFERENCES ops.backup_runs(id) ON DELETE CASCADE,
  artifact_kind VARCHAR(50) NOT NULL CHECK (artifact_kind IN ('manifest', 'database_ndjson', 'database_sql', 'media_archive')),
  storage_path VARCHAR(500) NOT NULL,
  byte_size BIGINT NOT NULL,
  checksum_sha256 VARCHAR(64) NOT NULL,
  is_encrypted BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ops.backup_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id UUID NOT NULL REFERENCES ops.backup_runs(id) ON DELETE CASCADE,
  asset_id UUID,
  provider VARCHAR(30) NOT NULL,
  source_key VARCHAR(500) NOT NULL,
  byte_size BIGINT NOT NULL,
  checksum_sha256 VARCHAR(64),
  status VARCHAR(20) NOT NULL DEFAULT 'captured' CHECK (status IN ('captured', 'failed', 'missing')),
  error_detail TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ops.asset_backup_holds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id UUID NOT NULL REFERENCES ops.backup_runs(id) ON DELETE CASCADE,
  asset_id UUID NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ops.restore_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_run_id UUID REFERENCES ops.backup_runs(id),
  mode VARCHAR(50) NOT NULL CHECK (mode IN ('missing_records_only', 'selective_rollback', 'complete_isolated')),
  status VARCHAR(30) NOT NULL DEFAULT 'STAGED' CHECK (status IN ('STAGED', 'VALIDATING', 'PREVIEW_READY', 'APPROVED', 'APPLYING', 'COMPLETED', 'FAILED')),
  requested_by UUID NOT NULL,
  approved_by UUID,
  approved_at TIMESTAMPTZ,
  pre_restore_backup_run_id UUID REFERENCES ops.backup_runs(id),
  records_restored INT NOT NULL DEFAULT 0,
  files_restored INT NOT NULL DEFAULT 0,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS ops.restore_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restore_run_id UUID NOT NULL REFERENCES ops.restore_runs(id) ON DELETE CASCADE,
  entity_type VARCHAR(50) NOT NULL,
  source_id VARCHAR(100) NOT NULL,
  target_id UUID,
  action_taken VARCHAR(50) NOT NULL,
  outcome VARCHAR(20) NOT NULL CHECK (outcome IN ('success', 'skipped', 'conflict', 'failed')),
  detail TEXT
);

-- Application-wide durable write gate
CREATE TABLE IF NOT EXISTS ops.system_write_gate (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  is_locked BOOLEAN NOT NULL DEFAULT FALSE,
  reason VARCHAR(255),
  locked_by UUID,
  locked_at TIMESTAMPTZ,
  epoch BIGINT NOT NULL DEFAULT 1
);

INSERT INTO ops.system_write_gate (id, is_locked, reason, epoch)
VALUES (1, FALSE, 'System operational', 1)
ON CONFLICT (id) DO NOTHING;
