import { NextResponse } from 'next/server';
import { listProducts, findLowStockProducts } from '@/modules/products/service';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const category = searchParams.get('category') || undefined;
  const search = searchParams.get('search') || undefined;
  const lowStockOnly = searchParams.get('lowStockOnly') === 'true';

  const products = listProducts({ category, search, lowStockOnly });
  const lowStock = findLowStockProducts();
  return NextResponse.json({ products, low_stock_count: lowStock.length });
}
