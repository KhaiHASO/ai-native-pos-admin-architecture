import { getDb } from '@/infrastructure/database/db';
import { ensureSeeded } from '@/infrastructure/database/seed';
import type { RAGCitation } from '@/types/ai';

export interface KnowledgeDoc {
  id: string;
  title: string;
  category: string;
  content: string;
  created_at: string;
}

function normalizeVietnamese(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(text: string): string[] {
  return normalizeVietnamese(text)
    .split(' ')
    .filter((w) => w.length >= 2);
}

function toBigrams(tokens: string[]): Set<string> {
  const set = new Set<string>(tokens);
  for (let i = 0; i < tokens.length - 1; i++) {
    set.add(`${tokens[i]}_${tokens[i + 1]}`);
  }
  return set;
}

export function listKnowledgeDocs(): KnowledgeDoc[] {
  ensureSeeded();
  const db = getDb();
  return db.prepare('SELECT * FROM knowledge_docs ORDER BY created_at DESC').all() as unknown as KnowledgeDoc[];
}

export function addKnowledgeDoc(title: string, category: string, content: string): KnowledgeDoc {
  ensureSeeded();
  const db = getDb();
  const id = `DOC-${Date.now().toString().slice(-6)}`;
  const createdAt = new Date().toISOString();
  db.prepare('INSERT INTO knowledge_docs (id, title, category, content, created_at) VALUES (?, ?, ?, ?, ?)').run(
    id,
    title,
    category,
    content,
    createdAt
  );
  return { id, title, category, content, created_at: createdAt };
}

/**
 * Hybrid Search (BM25-style keyword frequency + Bigram Cosine Similarity)
 * across chunked knowledge documents.
 */
export function hybridSearchKnowledge(query: string, topK = 3): RAGCitation[] {
  const docs = listKnowledgeDocs();
  const queryTokens = tokenize(query);
  if (queryTokens.length === 0) return [];

  const queryBigrams = toBigrams(queryTokens);

  interface ChunkCandidate {
    doc: KnowledgeDoc;
    chunkText: string;
    tokens: string[];
  }

  const chunks: ChunkCandidate[] = [];
  for (const doc of docs) {
    const paragraphs = doc.content
      .split(/\n+/)
      .map((p) => p.trim())
      .filter(Boolean);

    if (paragraphs.length === 0) {
      chunks.push({ doc, chunkText: doc.content, tokens: tokenize(`${doc.title} ${doc.content}`) });
    } else {
      for (const p of paragraphs) {
        chunks.push({ doc, chunkText: p, tokens: tokenize(`${doc.title} ${p}`) });
      }
    }
  }

  // Document frequency for IDF
  const df = new Map<string, number>();
  for (const qt of new Set(queryTokens)) {
    let count = 0;
    for (const c of chunks) {
      if (c.tokens.includes(qt)) count++;
    }
    df.set(qt, count);
  }

  const avgLen = chunks.reduce((s, c) => s + c.tokens.length, 0) / Math.max(1, chunks.length);
  const k1 = 1.5;
  const b = 0.75;

  const scored: RAGCitation[] = chunks.map((c) => {
    // 1. BM25 score
    let bm25 = 0;
    const tfMap = new Map<string, number>();
    for (const t of c.tokens) tfMap.set(t, (tfMap.get(t) ?? 0) + 1);

    for (const qt of queryTokens) {
      const tf = tfMap.get(qt) ?? 0;
      if (tf === 0) continue;
      const nDf = df.get(qt) ?? 0;
      const idf = Math.log(1 + (chunks.length - nDf + 0.5) / (nDf + 0.5));
      const denom = tf + k1 * (1 - b + (b * c.tokens.length) / Math.max(1, avgLen));
      bm25 += idf * ((tf * (k1 + 1)) / denom);
    }

    // 2. Semantic-proxy Bigram Cosine similarity
    const chunkBigrams = toBigrams(c.tokens);
    let overlap = 0;
    for (const bg of queryBigrams) {
      if (chunkBigrams.has(bg)) overlap++;
    }
    const cosine = overlap / Math.sqrt(Math.max(1, queryBigrams.size * chunkBigrams.size));

    const normBm25 = Math.min(1, bm25 / 6);
    const combined = Number((0.6 * normBm25 + 0.4 * cosine).toFixed(3));

    return {
      doc_id: c.doc.id,
      title: c.doc.title,
      category: c.doc.category,
      score: combined,
      bm25_score: Number(normBm25.toFixed(3)),
      semantic_score: Number(cosine.toFixed(3)),
      excerpt: c.chunkText,
    };
  });

  return scored
    .filter((s) => s.score > 0.05)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
}
