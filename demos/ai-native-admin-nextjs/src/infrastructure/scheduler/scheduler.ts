import { getDb } from '../database/db';

export interface ScheduledJobInfo {
  workflow_id: string;
  name: string;
  cron: string;
  label: string;
  enabled: boolean;
}

export function listScheduledJobs(): ScheduledJobInfo[] {
  const db = getDb();
  const rows = db
    .prepare("SELECT id, name, trigger_config_json, enabled FROM ai_workflows WHERE trigger_type = 'schedule'")
    .all() as Array<{
    id: string;
    name: string;
    trigger_config_json: string;
    enabled: number;
  }>;

  return rows.map((r) => {
    const cfg = JSON.parse(r.trigger_config_json || '{}') as { cron?: string; label?: string };
    return {
      workflow_id: r.id,
      name: r.name,
      cron: cfg.cron || '0 8 * * *',
      label: cfg.label || cfg.cron || 'Định kỳ',
      enabled: Boolean(r.enabled),
    };
  });
}
