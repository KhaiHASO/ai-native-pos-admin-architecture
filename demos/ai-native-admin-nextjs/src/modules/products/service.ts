import { getDb } from '@/infrastructure/database/db';
import { ensureSeeded } from '@/infrastructure/database/seed';
import { emitSystemEvent } from '@/infrastructure/events/event-bus';

export interface ProductRecord {
  id: string;
  sku: string;
  name: string;
  category: string;
  brand: string;
  price_vnd: number;
  cost_vnd: number;
  stock: number;
  min_stock: number;
  sold_30d: number;
  warranty_months: number;
  image_url: string | null;
  description: string | null;
  status: string;
  updated_at: string;
}

export interface CreateProductInput {
  sku: string;
  name: string;
  category: string;
  brand: string;
  price_vnd: number;
  cost_vnd?: number;
  stock: number;
  min_stock?: number;
  warranty_months?: number;
  image_url?: string | null;
  description?: string | null;
}

export function listProducts(filters?: { category?: string; search?: string; lowStockOnly?: boolean }): ProductRecord[] {
  ensureSeeded();
  const db = getDb();
  let query = 'SELECT * FROM products WHERE 1=1';
  const params: (string | number)[] = [];

  if (filters?.category) {
    query += ' AND category = ?';
    params.push(filters.category);
  }
  if (filters?.search) {
    query += ' AND (LOWER(name) LIKE ? OR LOWER(sku) LIKE ? OR LOWER(brand) LIKE ?)';
    const q = `%${filters.search.toLowerCase()}%`;
    params.push(q, q, q);
  }
  if (filters?.lowStockOnly) {
    query += ' AND stock <= min_stock';
  }
  query += ' ORDER BY updated_at DESC, (stock <= min_stock) DESC, sold_30d DESC';
  return db.prepare(query).all(...params) as unknown as ProductRecord[];
}

export function getProductById(productId: string): ProductRecord | null {
  ensureSeeded();
  const db = getDb();
  const row = db.prepare('SELECT * FROM products WHERE id = ? OR sku = ?').get(productId, productId) as unknown as
    | ProductRecord
    | undefined;
  return row ?? null;
}

export function findLowStockProducts(): Array<ProductRecord & { suggested_restock: number }> {
  ensureSeeded();
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM products WHERE stock <= min_stock ORDER BY stock ASC, sold_30d DESC')
    .all() as unknown as ProductRecord[];

  return rows.map((p) => {
    const rawQty = Math.max(5, Math.ceil(p.sold_30d * 1.2 - p.stock));
    const suggested = Math.ceil(rawQty / 5) * 5;
    return { ...p, suggested_restock: suggested };
  });
}

export function updateProductStock(
  productId: string,
  newStock: number,
  options?: { emitLowStockEvent?: boolean }
): { before: ProductRecord; after: ProductRecord } {
  ensureSeeded();
  const db = getDb();
  const before = getProductById(productId);
  if (!before) {
    throw new Error(`Không tìm thấy sản phẩm ${productId}`);
  }
  const safeStock = Math.max(0, Math.round(newStock));
  const now = new Date().toISOString();

  db.prepare('UPDATE products SET stock = ?, updated_at = ? WHERE id = ?').run(safeStock, now, before.id);
  const after = getProductById(before.id)!;

  if (options?.emitLowStockEvent !== false && after.stock <= after.min_stock) {
    emitSystemEvent('inventory.low_stock', 'inventory-service', {
      product_id: after.id,
      sku: after.sku,
      name: after.name,
      current_stock: after.stock,
      threshold: after.min_stock,
    });
  }

  return { before, after };
}

export function createRestockDraft(items: Array<{ product_id: string; quantity: number }>) {
  ensureSeeded();
  const resolved = items.map((item) => {
    const prod = getProductById(item.product_id);
    if (!prod) {
      throw new Error(`Không tìm thấy sản phẩm ${item.product_id}`);
    }
    return {
      product_id: prod.id,
      sku: prod.sku,
      name: prod.name,
      current_stock: prod.stock,
      order_qty: item.quantity,
      unit_cost_vnd: prod.cost_vnd,
      subtotal_vnd: prod.cost_vnd * item.quantity,
    };
  });

  const totalCost = resolved.reduce((sum, r) => sum + r.subtotal_vnd, 0);
  return {
    draft_id: `PO-DRAFT-${Date.now().toString().slice(-6)}`,
    status: 'draft',
    created_at: new Date().toISOString(),
    items: resolved,
    total_cost_vnd: totalCost,
  };
}

export function createProductsBatch(items: CreateProductInput[]): {
  created: ProductRecord[];
  updated: ProductRecord[];
  created_ids: string[];
  updated_before: ProductRecord[];
} {
  ensureSeeded();
  const db = getDb();
  const now = new Date().toISOString();
  const created: ProductRecord[] = [];
  const updated: ProductRecord[] = [];
  const createdIds: string[] = [];
  const updatedBefore: ProductRecord[] = [];

  for (const item of items) {
    const cleanSku = item.sku.trim().toUpperCase();
    const existing = db.prepare('SELECT * FROM products WHERE UPPER(sku) = ?').get(cleanSku) as unknown as
      | ProductRecord
      | undefined;

    const price = Math.max(0, Math.round(item.price_vnd));
    const cost = Math.max(0, Math.round(item.cost_vnd ?? price * 0.72));
    const stock = Math.max(0, Math.round(item.stock));
    const minStock = Math.max(0, Math.round(item.min_stock ?? 5));
    const warranty = Math.max(0, Math.round(item.warranty_months ?? 12));
    const imageUrl = item.image_url?.trim() || '/images/pos-terminal.svg';
    const description = item.description?.trim() || null;

    if (existing) {
      updatedBefore.push(existing);
      db.prepare(
        `UPDATE products
         SET name = ?, category = ?, brand = ?, price_vnd = ?, cost_vnd = ?, stock = ?,
             min_stock = ?, warranty_months = ?, image_url = ?, description = ?, updated_at = ?
         WHERE id = ?`
      ).run(
        item.name.trim(),
        item.category.trim(),
        item.brand.trim(),
        price,
        cost,
        stock,
        minStock,
        warranty,
        imageUrl,
        description,
        now,
        existing.id
      );
      updated.push(getProductById(existing.id)!);
    } else {
      const id = `P${Date.now().toString().slice(-5)}${Math.random().toString(36).slice(2, 4).toUpperCase()}`;
      db.prepare(
        `INSERT INTO products (id, sku, name, category, brand, price_vnd, cost_vnd, stock, min_stock, sold_30d, warranty_months, image_url, description, status, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, 'active', ?)`
      ).run(
        id,
        cleanSku,
        item.name.trim(),
        item.category.trim(),
        item.brand.trim(),
        price,
        cost,
        stock,
        minStock,
        warranty,
        imageUrl,
        description,
        now
      );
      createdIds.push(id);
      created.push(getProductById(id)!);
    }
  }

  return {
    created,
    updated,
    created_ids: createdIds,
    updated_before: updatedBefore,
  };
}
