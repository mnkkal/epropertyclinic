import { getDb } from '../src/lib/db/client';
import { sql } from 'drizzle-orm';

async function main() {
  const db = await getDb();

  const statements = [
    `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'uq_users_phone') THEN ALTER TABLE app.users ADD CONSTRAINT uq_users_phone UNIQUE (phone); END IF; END $$`,
    `CREATE TABLE IF NOT EXISTS app.sessions (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES app.users(id) ON DELETE CASCADE,
      token_hash VARCHAR(64) NOT NULL UNIQUE,
      user_agent TEXT,
      ip_address VARCHAR(45),
      expires_at TIMESTAMPTZ NOT NULL,
      revoked_at TIMESTAMPTZ,
      last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`,
    `CREATE INDEX IF NOT EXISTS idx_sessions_user ON app.sessions(user_id)`,
    `CREATE INDEX IF NOT EXISTS idx_sessions_token_hash ON app.sessions(token_hash)`,
    `CREATE TABLE IF NOT EXISTS app.otp_challenges (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      phone VARCHAR(20) NOT NULL,
      verifier_hash VARCHAR(64) NOT NULL,
      attempts_count INTEGER NOT NULL DEFAULT 0,
      expires_at TIMESTAMPTZ NOT NULL,
      locked_until TIMESTAMPTZ,
      consumed_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`,
    `CREATE INDEX IF NOT EXISTS idx_otp_phone ON app.otp_challenges(phone)`,
    `CREATE TABLE IF NOT EXISTS app.staff_profiles (
      user_id UUID PRIMARY KEY REFERENCES app.users(id) ON DELETE CASCADE,
      staff_role VARCHAR(40) NOT NULL,
      credential_hash VARCHAR(255) NOT NULL,
      is_active BOOLEAN NOT NULL DEFAULT true,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`,
    `CREATE TABLE IF NOT EXISTS app.import_runs (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      source VARCHAR(50) NOT NULL,
      status VARCHAR(30) NOT NULL DEFAULT 'pending',
      manifest_checksum VARCHAR(64) NOT NULL,
      records_count INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      completed_at TIMESTAMPTZ
    )`,
    `CREATE TABLE IF NOT EXISTS app.import_records (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      run_id UUID NOT NULL REFERENCES app.import_runs(id) ON DELETE CASCADE,
      entity_type VARCHAR(50) NOT NULL,
      source_id VARCHAR(100) NOT NULL,
      target_id UUID,
      status VARCHAR(30) NOT NULL,
      details JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`,
    `CREATE INDEX IF NOT EXISTS idx_import_records_run ON app.import_records(run_id)`,
    `CREATE TABLE IF NOT EXISTS app.backup_runs (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      snapshot_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      destination_uri TEXT NOT NULL,
      checksum_sha256 VARCHAR(64) NOT NULL,
      status VARCHAR(30) NOT NULL DEFAULT 'completed',
      restore_tested_at TIMESTAMPTZ,
      restore_status VARCHAR(30),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`,
    `CREATE TABLE IF NOT EXISTS app.listing_counters (
      city_id UUID PRIMARY KEY REFERENCES app.cities(id) ON DELETE CASCADE,
      next_number INTEGER NOT NULL DEFAULT 1001,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`,
    `CREATE TABLE IF NOT EXISTS app.policy_versions (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      policy_type VARCHAR(50) NOT NULL,
      version VARCHAR(20) NOT NULL,
      content_hash VARCHAR(64) NOT NULL,
      published_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`,
    `CREATE TABLE IF NOT EXISTS app.consent_records (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES app.users(id) ON DELETE CASCADE,
      policy_version_id UUID REFERENCES app.policy_versions(id),
      ip_address VARCHAR(45),
      user_agent TEXT,
      accepted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`,
    `CREATE INDEX IF NOT EXISTS idx_consent_user ON app.consent_records(user_id)`,
    `CREATE TABLE IF NOT EXISTS app.grievances (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      ticket_number VARCHAR(30) NOT NULL UNIQUE,
      complainant_name VARCHAR(150) NOT NULL,
      complainant_phone VARCHAR(20) NOT NULL,
      complainant_email VARCHAR(255),
      category VARCHAR(50) NOT NULL,
      subject TEXT NOT NULL,
      description TEXT NOT NULL,
      status VARCHAR(30) NOT NULL DEFAULT 'open',
      ack_deadline TIMESTAMPTZ NOT NULL,
      resolution_deadline TIMESTAMPTZ NOT NULL,
      resolved_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`,
    `CREATE INDEX IF NOT EXISTS idx_grievances_ticket ON app.grievances(ticket_number)`,
    `CREATE INDEX IF NOT EXISTS idx_grievances_status ON app.grievances(status)`,
    `CREATE TABLE IF NOT EXISTS app.message_log (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      recipient_phone VARCHAR(20) NOT NULL,
      channel VARCHAR(20) NOT NULL,
      template_name VARCHAR(50),
      status VARCHAR(30) NOT NULL,
      provider_ref VARCHAR(100),
      cost_paise INTEGER NOT NULL DEFAULT 0,
      sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`,
    `CREATE INDEX IF NOT EXISTS idx_message_recipient ON app.message_log(recipient_phone)`,
    `CREATE TABLE IF NOT EXISTS app.contact_reveals (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      property_id UUID NOT NULL REFERENCES app.properties(id) ON DELETE CASCADE,
      tenant_id UUID REFERENCES app.users(id) ON DELETE SET NULL,
      tenant_phone VARCHAR(20) NOT NULL,
      landlord_id UUID REFERENCES app.users(id) ON DELETE SET NULL,
      landlord_phone VARCHAR(20) NOT NULL,
      channel VARCHAR(20) NOT NULL DEFAULT 'whatsapp',
      revealed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`,
    `CREATE INDEX IF NOT EXISTS idx_contact_reveals_tenant ON app.contact_reveals(tenant_phone)`,
    `CREATE INDEX IF NOT EXISTS idx_contact_reveals_property ON app.contact_reveals(property_id)`,
    `CREATE TABLE IF NOT EXISTS app.blocked_contacts (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      identifier VARCHAR(50) NOT NULL UNIQUE,
      block_type VARCHAR(20) NOT NULL DEFAULT 'phone',
      reason TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`
  ];

  for (const s of statements) {
    try {
      await db.execute(sql.raw(s));
    } catch (err: any) {
      console.error('Failed on statement:', s.slice(0, 40), err.message);
    }
  }

  const res = await db.execute(sql.raw("SELECT table_name FROM information_schema.tables WHERE table_schema = 'app' ORDER BY table_name"));
  console.log('App tables count:', res.rows.length);
  console.log('App tables:', res.rows.map((r: any) => r.table_name));
}

main().catch(console.error);
