import { eq } from 'drizzle-orm';
import { createPool, db, isDatabaseConfigured } from './index.ts';
import { users } from './schema.ts';

const INITIAL_ADMIN_EMAIL = (
  process.env.ADMIN_EMAIL || 'dhossen912@gmail.com'
)
  .trim()
  .toLowerCase();

const BOOTSTRAP_ADMIN_EMAILS = new Set(
  [INITIAL_ADMIN_EMAIL, 'dhossen912@gmail.com', 'md.delowarhossen.pathan@gmail.com'].filter(Boolean)
);
const BOOTSTRAP_ADMIN_UIDS = new Set(['6TjsK48mEIOD2Asv0hEyVBcTCNI3']);

export interface InMemoryUserRecord {
  id: number;
  uid: string;
  email: string;
  displayName: string | null;
  role: string;
  status: string;
  plan: string;
  creditsBalance: number;
  creditsUsed: number;
  monthlyDocLimit: number;
  permissionsJson: string[];
  lastLoginAt: string | null;
  createdAt: Date;
}

const inMemoryUsers = new Map<string, InMemoryUserRecord>([
  [
    '6TjsK48mEIOD2Asv0hEyVBcTCNI3',
    {
      id: 1,
      uid: '6TjsK48mEIOD2Asv0hEyVBcTCNI3',
      email: 'dhossen912@gmail.com',
      displayName: 'Delowar Hossen',
      role: 'super_admin',
      status: 'active',
      plan: 'enterprise',
      creditsBalance: 100000,
      creditsUsed: 0,
      monthlyDocLimit: 100000,
      permissionsJson: [],
      lastLoginAt: new Date().toISOString(),
      createdAt: new Date(),
    },
  ],
]);

export function getInMemoryUser(uid: string): InMemoryUserRecord | null {
  return inMemoryUsers.get(uid) ?? null;
}

export function listInMemoryUsers(): InMemoryUserRecord[] {
  return Array.from(inMemoryUsers.values());
}

export function updateInMemoryUser(
  uid: string,
  patch: Partial<InMemoryUserRecord>
): InMemoryUserRecord | null {
  const existing = inMemoryUsers.get(uid);
  if (!existing) return null;
  const updated = { ...existing, ...patch };
  inMemoryUsers.set(uid, updated);
  return updated;
}

let schemaReadyPromise: Promise<void> | null = null;

export async function ensureDbExtensions(): Promise<void> {
  if (!isDatabaseConfigured()) {
    return;
  }
  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      const pool = createPool();
      try {
        await pool.query('SELECT 1');
      } catch (err) {
        console.warn(
          'PostgreSQL not reachable — skipping DDL extensions:',
          err instanceof Error ? err.message : err
        );
        return;
      }
      try {
        const check = await pool.query(
          `SELECT COUNT(*)::int AS cnt FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('ai_providers','ai_usage_logs','audit_logs','notifications','billing_transactions','ai_prompts','api_keys','api_request_logs');`
        );
        const colCheck = await pool.query(
          `SELECT COUNT(*)::int AS cnt FROM information_schema.columns WHERE table_schema = 'public' AND ((table_name = 'users' AND column_name = 'role') OR (table_name = 'documents' AND column_name = 'priority'));`
        );
        if ((check.rows[0]?.cnt ?? 0) >= 8 && (colCheck.rows[0]?.cnt ?? 0) >= 2) {
          return;
        }
      } catch {
        // fall through to fallback DDL check
      }
      const statements = [
        `ALTER TABLE users ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'user';`,
        `ALTER TABLE users ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active';`,
        `ALTER TABLE users ADD COLUMN IF NOT EXISTS plan text NOT NULL DEFAULT 'starter';`,
        `ALTER TABLE users ADD COLUMN IF NOT EXISTS credits_balance integer NOT NULL DEFAULT 500;`,
        `ALTER TABLE users ADD COLUMN IF NOT EXISTS credits_used integer NOT NULL DEFAULT 0;`,
        `ALTER TABLE users ADD COLUMN IF NOT EXISTS monthly_doc_limit integer NOT NULL DEFAULT 500;`,
        `ALTER TABLE users ADD COLUMN IF NOT EXISTS permissions_json jsonb NOT NULL DEFAULT '[]'::jsonb;`,
        `ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at text;`,
        `ALTER TABLE documents ADD COLUMN IF NOT EXISTS priority integer NOT NULL DEFAULT 5;`,
        `ALTER TABLE documents ADD COLUMN IF NOT EXISTS retry_count integer NOT NULL DEFAULT 0;`,
        `CREATE TABLE IF NOT EXISTS ai_providers (
          id text PRIMARY KEY,
          name text NOT NULL,
          provider_type text NOT NULL,
          base_url text NOT NULL DEFAULT '',
          auth_type text NOT NULL DEFAULT 'bearer',
          custom_auth_header text,
          encrypted_api_key text,
          key_hint text,
          use_env_fallback boolean NOT NULL DEFAULT false,
          models_json jsonb NOT NULL DEFAULT '[]'::jsonb,
          default_model text NOT NULL,
          task_assignments_json jsonb NOT NULL DEFAULT '[]'::jsonb,
          parameters_json jsonb NOT NULL DEFAULT '{}'::jsonb,
          priority integer NOT NULL DEFAULT 10,
          is_primary boolean NOT NULL DEFAULT false,
          is_fallback boolean NOT NULL DEFAULT true,
          enabled boolean NOT NULL DEFAULT true,
          cost_per_1k_input_usd double precision NOT NULL DEFAULT 0.0002,
          cost_per_1k_output_usd double precision NOT NULL DEFAULT 0.0006,
          last_tested_at text,
          last_status text,
          created_at text NOT NULL DEFAULT now()::text,
          updated_at text NOT NULL DEFAULT now()::text
        );`,
        `CREATE TABLE IF NOT EXISTS ai_usage_logs (
          id text PRIMARY KEY,
          user_uid text,
          document_id text,
          provider_id text NOT NULL,
          provider_name text NOT NULL,
          model text NOT NULL,
          task_type text NOT NULL,
          input_tokens integer NOT NULL DEFAULT 0,
          output_tokens integer NOT NULL DEFAULT 0,
          latency_ms integer NOT NULL DEFAULT 0,
          estimated_cost_usd double precision NOT NULL DEFAULT 0,
          status text NOT NULL DEFAULT 'success',
          error_message text,
          created_at text NOT NULL DEFAULT now()::text
        );`,
        `CREATE TABLE IF NOT EXISTS audit_logs (
          id text PRIMARY KEY,
          actor_uid text,
          actor_email text,
          actor_role text,
          action text NOT NULL,
          category text NOT NULL,
          target_id text,
          details_json jsonb NOT NULL DEFAULT '{}'::jsonb,
          ip_address text,
          created_at text NOT NULL DEFAULT now()::text
        );`,
        `CREATE TABLE IF NOT EXISTS notifications (
          id text PRIMARY KEY,
          target_uid text,
          title text NOT NULL,
          message text NOT NULL,
          type text NOT NULL DEFAULT 'info',
          is_read boolean NOT NULL DEFAULT false,
          created_at text NOT NULL DEFAULT now()::text
        );`,
        `CREATE TABLE IF NOT EXISTS billing_transactions (
          id text PRIMARY KEY,
          user_uid text NOT NULL REFERENCES users(uid) ON DELETE CASCADE,
          plan_id text NOT NULL,
          billing_cycle text NOT NULL DEFAULT 'monthly',
          amount_usd double precision NOT NULL DEFAULT 0,
          currency text NOT NULL DEFAULT 'USD',
          credits_granted integer NOT NULL DEFAULT 0,
          status text NOT NULL DEFAULT 'paid',
          description text NOT NULL,
          created_at text NOT NULL DEFAULT now()::text
        );`,
        `CREATE TABLE IF NOT EXISTS ai_prompts (
          id text PRIMARY KEY,
          name text NOT NULL,
          task_type text NOT NULL DEFAULT 'extraction',
          document_type text NOT NULL DEFAULT 'invoice',
          version integer NOT NULL DEFAULT 1,
          system_prompt text NOT NULL,
          user_template text NOT NULL DEFAULT '',
          json_schema_json jsonb NOT NULL DEFAULT '{}'::jsonb,
          provider_id text,
          model text,
          is_active boolean NOT NULL DEFAULT true,
          created_by text,
          created_at text NOT NULL DEFAULT now()::text,
          updated_at text NOT NULL DEFAULT now()::text
        );`,
        `CREATE TABLE IF NOT EXISTS api_keys (
          id text PRIMARY KEY,
          name text NOT NULL,
          key_prefix text NOT NULL,
          key_hash text NOT NULL,
          scopes_json jsonb NOT NULL DEFAULT '[]'::jsonb,
          rate_limit_per_min integer NOT NULL DEFAULT 120,
          enabled boolean NOT NULL DEFAULT true,
          last_used_at text,
          created_by text,
          created_at text NOT NULL DEFAULT now()::text,
          revoked_at text
        );`,
        `CREATE TABLE IF NOT EXISTS api_request_logs (
          id text PRIMARY KEY,
          endpoint text NOT NULL,
          method text NOT NULL,
          status_code integer NOT NULL,
          latency_ms integer NOT NULL DEFAULT 0,
          actor_uid text,
          api_key_id text,
          error_message text,
          created_at text NOT NULL DEFAULT now()::text
        );`,
        `CREATE TABLE IF NOT EXISTS data_entry_jobs (
          id text PRIMARY KEY,
          user_uid text NOT NULL,
          name text NOT NULL,
          status text NOT NULL DEFAULT 'queued',
          total_files integer NOT NULL DEFAULT 1,
          completed_files integer NOT NULL DEFAULT 0,
          failed_files integer NOT NULL DEFAULT 0,
          review_required_files integer NOT NULL DEFAULT 0,
          total_pages integer NOT NULL DEFAULT 1,
          overall_confidence double precision NOT NULL DEFAULT 0,
          documents_json jsonb NOT NULL DEFAULT '[]'::jsonb,
          batch_stats_json jsonb NOT NULL DEFAULT '{}'::jsonb,
          created_at text NOT NULL DEFAULT now()::text,
          updated_at text NOT NULL DEFAULT now()::text
        );`,
      ];
      for (const sql of statements) {
        try {
          await pool.query(sql);
        } catch (err) {
          console.warn('DDL migration notice:', err instanceof Error ? err.message : err);
        }
      }
    })().catch((err) => {
      schemaReadyPromise = null;
      throw err;
    });
  }
  await schemaReadyPromise;
}

export function isInitialAdminEmail(
  email: string | null | undefined,
  uid?: string | null
): boolean {
  if (uid && BOOTSTRAP_ADMIN_UIDS.has(uid.trim())) return true;
  if (!email) return false;
  return BOOTSTRAP_ADMIN_EMAILS.has(email.trim().toLowerCase());
}

export async function getOrCreateUser(uid: string, email: string, displayName?: string | null) {
  const isBootstrapAdmin = isInitialAdminEmail(email, uid);
  const nowIso = new Date().toISOString();
  if (!isDatabaseConfigured()) {
    const existing = inMemoryUsers.get(uid);
    if (existing) {
      const updated: InMemoryUserRecord = {
        ...existing,
        email,
        displayName: displayName ?? existing.displayName,
        lastLoginAt: nowIso,
        ...(isBootstrapAdmin && existing.role !== 'super_admin'
          ? { role: 'super_admin', plan: 'enterprise', monthlyDocLimit: 100000 }
          : {}),
      };
      inMemoryUsers.set(uid, updated);
      return updated;
    }
    const created: InMemoryUserRecord = {
      id: inMemoryUsers.size + 1,
      uid,
      email,
      displayName: displayName ?? null,
      role: isBootstrapAdmin ? 'super_admin' : 'user',
      status: 'active',
      plan: isBootstrapAdmin ? 'enterprise' : 'starter',
      creditsBalance: isBootstrapAdmin ? 100000 : 500,
      creditsUsed: 0,
      monthlyDocLimit: isBootstrapAdmin ? 100000 : 500,
      permissionsJson: [],
      lastLoginAt: nowIso,
      createdAt: new Date(),
    };
    inMemoryUsers.set(uid, created);
    return created;
  }
  try {
    await ensureDbExtensions();

    const existing = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (existing[0]) {
      const updates: Record<string, unknown> = {
        email,
        displayName: displayName ?? existing[0].displayName,
        lastLoginAt: nowIso,
      };
      if (isBootstrapAdmin && existing[0].role !== 'super_admin') {
        updates.role = 'super_admin';
        updates.plan = 'enterprise';
        updates.monthlyDocLimit = 100000;
      }
      const updated = await db
        .update(users)
        .set(updates)
        .where(eq(users.uid, uid))
        .returning();
      return updated[0];
    }

    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName: displayName ?? null,
        role: isBootstrapAdmin ? 'super_admin' : 'user',
        status: 'active',
        plan: isBootstrapAdmin ? 'enterprise' : 'starter',
        creditsBalance: isBootstrapAdmin ? 100000 : 500,
        creditsUsed: 0,
        monthlyDocLimit: isBootstrapAdmin ? 100000 : 500,
        permissionsJson: [],
        lastLoginAt: nowIso,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          displayName: displayName ?? null,
          lastLoginAt: nowIso,
        },
      })
      .returning();

    return result[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}
