'use client';

import React, { useEffect, useState } from 'react';
import { Mail, ShoppingCart, Sparkles, XOctagon } from 'lucide-react';
import { useAIAdmin } from '@/components/layout/AIAdminProvider';

interface Order {
  id: string;
  order_code: string;
  customer_name: string;
  customer_tier: string;
  status: string;
  total_vnd: number;
  payment_method: string;
  note: string | null;
  overdue_hours: number;
  created_at: string;
}

export default function OrdersPage() {
  const { setPageContext, sendToCopilot, refreshTick } = useAIAdmin();
  const [orders, setOrders] = useState<Order[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  useEffect(() => {
    fetch(`/api/orders?status=${statusFilter}&overdueOnly=${overdueOnly}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => setOrders(d.orders || []))
      .catch(() => {});
  }, [statusFilter, overdueOnly, refreshTick]);

  useEffect(() => {
    setPageContext({
      current_page: '/orders',
      active_filters: { status: statusFilter, overdueOnly },
      selected_records: selectedIds.map((id) => {
        const o = orders.find((item) => item.id === id);
        return { entity: 'order', id, label: o?.order_code };
      }),
    });
  }, [statusFilter, overdueOnly, selectedIds, orders, setPageContext]);

  function toggleSelect(id: string) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-bold text-slate-900">
            <ShoppingCart className="h-5 w-5 text-indigo-600" />
            Đơn hàng máy POS (Inline AI & Approval Test)
          </h1>
          <p className="text-xs text-slate-500">
            Các đơn trễ &gt; 48h được đánh dấu đỏ. Thử bấm gửi thông báo hoặc hủy đơn để kiểm chứng luồng AI Approval Center.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium"
          >
            <option value="all">Tất cả trạng thái</option>
            <option value="pending">Pending</option>
            <option value="processing">Processing</option>
            <option value="shipping">Shipping</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </select>

          <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={overdueOnly}
              onChange={(e) => setOverdueOnly(e.target.checked)}
            />
            Chỉ đơn quá hạn &gt; 48h
          </label>

          <button
            onClick={() =>
              void sendToCopilot(
                'Kiểm tra tất cả đơn hàng quá hạn trên 48 giờ và gửi thông báo xin lỗi cho các khách hàng đó',
                { source: 'inline_ai' }
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Xử lý đơn quá hạn &gt; 48h
          </button>
        </div>
      </div>

      {selectedIds.length > 0 && (
        <div className="flex items-center justify-between rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-xs">
          <span className="font-semibold text-indigo-900">
            Đang chọn {selectedIds.length} đơn hàng trong UI Context
          </span>
          <button
            onClick={() =>
              void sendToCopilot(
                `Phân tích chi tiết ${selectedIds.length} đơn hàng đang chọn và đề xuất thứ tự ưu tiên xử lý.`,
                { source: 'inline_ai' }
              )
            }
            className="rounded-lg bg-indigo-600 px-3 py-1 font-semibold text-white hover:bg-indigo-700"
          >
            Phân tích đơn đã chọn
          </button>
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-3 py-3 w-8"></th>
                <th className="px-3 py-3 font-semibold">Mã đơn & Khách hàng</th>
                <th className="px-3 py-3 font-semibold">Giá trị</th>
                <th className="px-3 py-3 font-semibold">Trạng thái</th>
                <th className="px-3 py-3 font-semibold">Ghi chú vận hành</th>
                <th className="px-3 py-3 font-semibold text-right">Inline AI Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {orders.map((o) => {
                const isOverdue = o.overdue_hours > 48;
                return (
                  <tr key={o.id} className={isOverdue ? 'bg-rose-50/40' : 'hover:bg-slate-50'}>
                    <td className="px-3 py-3">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(o.id)}
                        onChange={() => toggleSelect(o.id)}
                      />
                    </td>
                    <td className="px-3 py-3">
                      <div className="font-bold text-slate-900">{o.order_code}</div>
                      <div className="text-[11px] text-slate-600">
                        {o.customer_name}{' '}
                        <span className="rounded bg-indigo-50 px-1.5 py-0.5 font-semibold text-indigo-700">
                          {o.customer_tier}
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-3 font-semibold text-slate-800">
                      {o.total_vnd.toLocaleString('vi-VN')} đ
                    </td>
                    <td className="px-3 py-3">
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">
                        {o.status}
                      </span>
                      {isOverdue && (
                        <div className="mt-1 text-[11px] font-bold text-rose-600">
                          Quá hạn {o.overdue_hours} giờ
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3 max-w-xs text-slate-600">{o.note || '—'}</td>
                    <td className="px-3 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() =>
                            void sendToCopilot(
                              `Gửi thông báo cập nhật tiến độ cho khách hàng của đơn ${o.order_code} (${o.id}).`,
                              {
                                source: 'inline_ai',
                                extraContext: {
                                  current_page: '/orders',
                                  selected_records: [{ entity: 'order', id: o.id, label: o.order_code }],
                                },
                              }
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100"
                        >
                          <Mail className="h-3 w-3" />
                          Báo khách
                        </button>
                        {o.status !== 'cancelled' && (
                          <button
                            onClick={() =>
                              void sendToCopilot(
                                `Hủy đơn hàng ${o.order_code} (${o.id}) với lý do: Khách yêu cầu đổi cấu hình máy POS.`,
                                {
                                  source: 'inline_ai',
                                  extraContext: {
                                    current_page: '/orders',
                                    selected_records: [{ entity: 'order', id: o.id, label: o.order_code }],
                                  },
                                }
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50"
                          >
                            <XOctagon className="h-3 w-3" />
                            Hủy (Test Approval)
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
