import { EventEmitter } from 'node:events';
import { getDb } from '../database/db';

export interface SystemEventRecord {
  id: string;
  event_type: string;
  source: string;
  payload: Record<string, unknown>;
  processed: boolean;
  created_at: string;
}

const globalForEvents = globalThis as unknown as {
  __posEventBus?: EventEmitter;
  __posEventListenersRegistered?: boolean;
};

export function getEventBus(): EventEmitter {
  if (!globalForEvents.__posEventBus) {
    globalForEvents.__posEventBus = new EventEmitter();
    globalForEvents.__posEventBus.setMaxListeners(50);
  }
  return globalForEvents.__posEventBus;
}

export function isMonitorRegistered(): boolean {
  return Boolean(globalForEvents.__posEventListenersRegistered);
}

export function markMonitorRegistered(): void {
  globalForEvents.__posEventListenersRegistered = true;
}

export function emitSystemEvent(
  eventType: string,
  source: string,
  payload: Record<string, unknown>
): SystemEventRecord {
  const db = getDb();
  const id = `EVT-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  const createdAt = new Date().toISOString();

  db.prepare(`
    INSERT INTO system_events (id, event_type, source, payload_json, processed, created_at)
    VALUES (?, ?, ?, ?, 0, ?)
  `).run(id, eventType, source, JSON.stringify(payload), createdAt);

  const record: SystemEventRecord = {
    id,
    event_type: eventType,
    source,
    payload,
    processed: false,
    created_at: createdAt,
  };

  getEventBus().emit('system_event', record);
  return record;
}

export function listSystemEvents(limit = 25): SystemEventRecord[] {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM system_events ORDER BY created_at DESC LIMIT ?')
    .all(limit) as Array<{
    id: string;
    event_type: string;
    source: string;
    payload_json: string;
    processed: number;
    created_at: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    event_type: r.event_type,
    source: r.source,
    payload: JSON.parse(r.payload_json),
    processed: Boolean(r.processed),
    created_at: r.created_at,
  }));
}
