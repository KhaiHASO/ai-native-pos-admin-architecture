'use client';

import React, { useEffect, useState } from 'react';
import { FileUp, Package, Sparkles, TrendingUp, Wrench } from 'lucide-react';
import { useAIAdmin } from '@/components/layout/AIAdminProvider';
import { AIProductImportModal } from '@/components/products/AIProductImportModal';

interface Product {
  id: string;
  sku: string;
  name: string;
  category: string;
  brand: string;
  price_vnd: number;
  stock: number;
  min_stock: number;
  sold_30d: number;
  warranty_months: number;
  image_url: string | null;
  description: string | null;
}

export default function ProductsPage() {
  const { setPageContext, sendToCopilot, refreshTick } = useAIAdmin();
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);

  useEffect(() => {
    fetch(`/api/products?lowStockOnly=${lowStockOnly}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => setProducts(d.products || []))
      .catch(() => {});
  }, [lowStockOnly, refreshTick]);

  useEffect(() => {
    setPageContext({
      current_page: '/products',
      active_filters: { lowStockOnly },
      selected_records: selectedIds.map((id) => {
        const p = products.find((item) => item.id === id);
        return { entity: 'product', id, label: p?.name };
      }),
    });
  }, [lowStockOnly, selectedIds, products, setPageContext]);

  function toggleSelect(id: string) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-bold text-slate-900">
            <Package className="h-5 w-5 text-indigo-600" />
            Sản phẩm Máy POS & Kho hàng (Inline AI)
          </h1>
          <p className="text-xs text-slate-500">
            Chọn nhiều dòng để gửi ngữ cảnh trực tiếp cho AI Context Engine, hoặc bấm nút Inline AI trên từng dòng.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={lowStockOnly}
              onChange={(e) => setLowStockOnly(e.target.checked)}
            />
            Chỉ hiện SKU sắp hết hàng
          </label>

          <button
            onClick={() => setImportModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700"
          >
            <FileUp className="h-3.5 w-3.5" />
            AI Nhập Sản Phẩm (Word / PDF / Excel)
          </button>

          {selectedIds.length > 0 && (
            <button
              onClick={() =>
                void sendToCopilot(
                  `Phân tích tồn kho, tốc độ bán 30 ngày và đề xuất số lượng nhập hàng cho ${selectedIds.length} sản phẩm POS đang được chọn.`,
                  { source: 'inline_ai' }
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow hover:bg-indigo-700"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Phân tích {selectedIds.length} sản phẩm đã chọn
            </button>
          )}
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-3 py-3 w-8">
                  <input
                    type="checkbox"
                    checked={products.length > 0 && selectedIds.length === products.length}
                    onChange={(e) =>
                      setSelectedIds(e.target.checked ? products.map((p) => p.id) : [])
                    }
                  />
                </th>
                <th className="px-3 py-3 font-semibold">SKU & Thiết bị POS</th>
                <th className="px-3 py-3 font-semibold">Giá bán</th>
                <th className="px-3 py-3 font-semibold">Tồn kho</th>
                <th className="px-3 py-3 font-semibold">Bán 30 ngày</th>
                <th className="px-3 py-3 font-semibold">AI Insight</th>
                <th className="px-3 py-3 font-semibold text-right">Inline AI Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {products.map((p) => {
                const isOut = p.stock === 0;
                const isLow = p.stock > 0 && p.stock <= p.min_stock;
                const selected = selectedIds.includes(p.id);
                return (
                  <tr key={p.id} className={selected ? 'bg-indigo-50/60' : 'hover:bg-slate-50'}>
                    <td className="px-3 py-3">
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() => toggleSelect(p.id)}
                      />
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-3">
                        <div className="h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={p.image_url || '/images/pos-terminal.svg'}
                            alt={p.name}
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).src = '/images/pos-terminal.svg';
                            }}
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900">{p.name}</div>
                          <div className="text-[11px] text-slate-500">
                            {p.sku} · {p.category} · BH {p.warranty_months}T
                          </div>
                          {p.description && (
                            <div className="mt-0.5 max-w-xs truncate text-[10px] text-slate-400">
                              {p.description}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3 font-medium text-slate-800">
                      {p.price_vnd.toLocaleString('vi-VN')} đ
                    </td>
                    <td className="px-3 py-3 font-bold">
                      <span className={isOut ? 'text-rose-600' : isLow ? 'text-amber-600' : 'text-slate-800'}>
                        {p.stock}
                      </span>
                      <span className="font-normal text-slate-400"> / min {p.min_stock}</span>
                    </td>
                    <td className="px-3 py-3 text-slate-700">{p.sold_30d}</td>
                    <td className="px-3 py-3">
                      {isOut ? (
                        <span className="inline-flex rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-800">
                          Hết hàng - Cần xử lý
                        </span>
                      ) : isLow ? (
                        <span className="inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                          Sắp hết hàng
                        </span>
                      ) : (
                        <span className="inline-flex rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                          Ổn định
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() =>
                            void sendToCopilot(
                              `Dự báo nhu cầu và tạo bản nháp phiếu nhập kho cho sản phẩm ${p.name} (${p.id}).`,
                              {
                                source: 'inline_ai',
                                extraContext: {
                                  current_page: '/products',
                                  selected_records: [{ entity: 'product', id: p.id, label: p.name }],
                                },
                              }
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100"
                        >
                          <TrendingUp className="h-3 w-3" />
                          Đề xuất nhập
                        </button>
                        <button
                          onClick={() =>
                            void sendToCopilot(
                              `Cập nhật tồn kho sản phẩm ${p.sku} (${p.id}) lên ${p.min_stock + 20} chiếc vì vừa nhập lô mới.`,
                              {
                                source: 'inline_ai',
                                extraContext: {
                                  current_page: '/products',
                                  selected_records: [{ entity: 'product', id: p.id, label: p.name }],
                                },
                              }
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                        >
                          <Wrench className="h-3 w-3" />
                          Nhập +20 (Test Rollback)
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <AIProductImportModal open={importModalOpen} onClose={() => setImportModalOpen(false)} />
    </div>
  );
}
