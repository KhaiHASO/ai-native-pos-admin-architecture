'use client';

import React, { useEffect, useState } from 'react';
import { Sparkles, Users } from 'lucide-react';
import { useAIAdmin } from '@/components/layout/AIAdminProvider';

interface Customer {
  id: string;
  name: string;
  business_type: string;
  tier: string;
  phone: string;
  city: string;
  total_spent_vnd: number;
  orders_count: number;
}

export default function CustomersPage() {
  const { setPageContext, sendToCopilot } = useAIAdmin();
  const [customers, setCustomers] = useState<Customer[]>([]);

  useEffect(() => {
    setPageContext({ current_page: '/customers', selected_records: [], active_filters: {} });
    fetch('/api/customers', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => setCustomers(d.customers || []))
      .catch(() => {});
  }, [setPageContext]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-bold text-slate-900">
            <Users className="h-5 w-5 text-indigo-600" />
            Khách hàng & Chuỗi bán lẻ POS
          </h1>
          <p className="text-xs text-slate-500">Quản lý khách hàng Enterprise, VIP và SMB sử dụng máy POS.</p>
        </div>
        <button
          onClick={() =>
            void sendToCopilot('Phân tích doanh thu theo hạng khách hàng VIP/Enterprise và chính sách chiết khấu áp dụng')
          }
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
        >
          <Sparkles className="h-3.5 w-3.5" />
          AI Phân tích khách VIP
        </button>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
            <tr>
              <th className="px-4 py-3 font-semibold">Khách hàng</th>
              <th className="px-4 py-3 font-semibold">Ngành hàng</th>
              <th className="px-4 py-3 font-semibold">Hạng</th>
              <th className="px-4 py-3 font-semibold">Khu vực</th>
              <th className="px-4 py-3 font-semibold">Số đơn</th>
              <th className="px-4 py-3 font-semibold">Tổng chi tiêu</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {customers.map((c) => (
              <tr key={c.id} className="hover:bg-slate-50">
                <td className="px-4 py-3">
                  <div className="font-bold text-slate-900">{c.name}</div>
                  <div className="text-[11px] text-slate-500">{c.phone}</div>
                </td>
                <td className="px-4 py-3 text-slate-700">{c.business_type}</td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                      c.tier === 'Enterprise'
                        ? 'bg-purple-100 text-purple-800'
                        : c.tier === 'VIP'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {c.tier}
                  </span>
                </td>
                <td className="px-4 py-3 text-slate-700">{c.city}</td>
                <td className="px-4 py-3 font-semibold">{c.orders_count}</td>
                <td className="px-4 py-3 font-bold text-slate-900">
                  {c.total_spent_vnd.toLocaleString('vi-VN')} đ
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
