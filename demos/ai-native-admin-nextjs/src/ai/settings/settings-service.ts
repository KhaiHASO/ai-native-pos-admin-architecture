import { getDb } from '@/infrastructure/database/db';
import { ensureSeeded } from '@/infrastructure/database/seed';
import type { AppSettings, DemoUser, PolicyMode, RBACRole } from '@/types/ai';

export function getAppSettings(): AppSettings {
  ensureSeeded();
  const db = getDb();
  const rows = db.prepare('SELECT key, value FROM app_settings').all() as Array<{ key: string; value: string }>;
  const map = new Map(rows.map((r) => [r.key, r.value]));

  const policyMode = (map.get('policy_mode') || 'balanced') as PolicyMode;
  return {
    policy_mode: ['safe', 'balanced', 'advanced'].includes(policyMode) ? policyMode : 'balanced',
    active_model: map.get('active_model') || process.env.DEEPSEEK_MODEL || 'deepseek-flash',
    kill_switch: map.get('kill_switch') === 'true',
    mock_mode: map.get('mock_mode') === 'true',
    proactive_auto_run: map.get('proactive_auto_run') !== 'false',
  };
}

export function updateAppSettings(patch: Partial<AppSettings>): AppSettings {
  ensureSeeded();
  const db = getDb();
  const stmt = db.prepare('INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)');

  if (patch.policy_mode !== undefined) stmt.run('policy_mode', patch.policy_mode);
  if (patch.active_model !== undefined) stmt.run('active_model', patch.active_model);
  if (patch.kill_switch !== undefined) stmt.run('kill_switch', String(patch.kill_switch));
  if (patch.mock_mode !== undefined) stmt.run('mock_mode', String(patch.mock_mode));
  if (patch.proactive_auto_run !== undefined) stmt.run('proactive_auto_run', String(patch.proactive_auto_run));

  return getAppSettings();
}

export function listDemoUsers(): DemoUser[] {
  ensureSeeded();
  const db = getDb();
  const rows = db.prepare('SELECT * FROM users').all() as Array<{
    id: string;
    name: string;
    email: string;
    role: string;
    tenant_id: string;
    permissions_json: string;
    description: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    email: r.email,
    role: r.role as RBACRole,
    tenant_id: r.tenant_id,
    permissions: JSON.parse(r.permissions_json) as string[],
    description: r.description,
  }));
}

export function resolveUserById(userId: string): DemoUser {
  const users = listDemoUsers();
  return users.find((u) => u.id === userId) ?? users[0];
}
