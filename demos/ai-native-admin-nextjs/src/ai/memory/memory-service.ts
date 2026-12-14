import { getDb } from '@/infrastructure/database/db';
import { ensureSeeded } from '@/infrastructure/database/seed';

export interface MemoryRecord {
  id: string;
  user_id: string;
  key: string;
  content: string;
  category: string;
  created_at: string;
}

export function listMemories(userId?: string): MemoryRecord[] {
  ensureSeeded();
  const db = getDb();
  if (userId) {
    return db
      .prepare("SELECT * FROM ai_memories WHERE user_id = ? OR user_id = 'admin_01' ORDER BY created_at DESC")
      .all(userId) as unknown as MemoryRecord[];
  }
  return db.prepare('SELECT * FROM ai_memories ORDER BY created_at DESC').all() as unknown as MemoryRecord[];
}

export function addMemory(userId: string, key: string, content: string, category = 'preference'): MemoryRecord {
  ensureSeeded();
  const db = getDb();
  const id = `MEM-${Date.now().toString().slice(-6)}`;
  const createdAt = new Date().toISOString();
  db.prepare('INSERT INTO ai_memories (id, user_id, key, content, category, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(
    id,
    userId,
    key,
    content,
    category,
    createdAt
  );
  return { id, user_id: userId, key, content, category, created_at: createdAt };
}

export function deleteMemory(id: string): void {
  ensureSeeded();
  const db = getDb();
  db.prepare('DELETE FROM ai_memories WHERE id = ?').run(id);
}

export function retrieveRelevantMemories(userId: string, _query: string): MemoryRecord[] {
  // Always return top 5 active organizational/user memories so AI honors rules consistently
  return listMemories(userId).slice(0, 5);
}
