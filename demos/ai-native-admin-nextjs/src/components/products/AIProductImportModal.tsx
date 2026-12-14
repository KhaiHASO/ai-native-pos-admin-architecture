'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  FileUp,
  Image as ImageIcon,
  Loader2,
  Microscope,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { useAIAdmin } from '../layout/AIAdminProvider';
import type { AITaskRecord } from '@/types/ai';
import type { ExtractedProductCandidate } from '@/ai/ingestion/product-extractor';

interface ImportResponse {
  parsed_summary: {
    filename: string;
    format: string;
    char_count: number;
    detected_urls: string[];
    detected_image_urls: string[];
    text_preview: string;
  };
  task: AITaskRecord;
  extracted_products: ExtractedProductCandidate[];
  gateway_status: 'preview_only' | 'executed' | 'awaiting_approval' | 'denied' | 'failed';
  approval_id?: string;
}

const SAMPLE_CARDS = [
  {
    key: 'xlsx',
    label: 'Thử file Excel (.xlsx)',
    href: '/samples/catalog_pos_mau.xlsx',
    desc: '8 thiết bị POS + link ảnh thật',
    badge: 'Excel',
  },
  {
    key: 'docx',
    label: 'Thử file Word (.docx)',
    href: '/samples/baogia_pos_mau.docx',
    desc: 'Báo giá nhà cung cấp + link ảnh',
    badge: 'Word',
  },
  {
    key: 'pdf',
    label: 'Thử file PDF (.pdf)',
    href: '/samples/catalog_pos_mau.pdf',
    desc: 'Catalog thiết bị POS + link ảnh',
    badge: 'PDF',
  },
] as const;

export function AIProductImportModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { currentUserId, settings, triggerRefresh, setXrayTask } = useAIAdmin();
  const [tab, setTab] = useState<'file' | 'text'>('file');
  const [mode, setMode] = useState<'auto_import' | 'preview_only'>('auto_import');
  const [rawText, setRawText] = useState(
    `Báo giá nhanh:\n1. Máy POS Sunmi D3 Pro (SKU: POS-SUNMI-D3PRO), Hãng: Sunmi, Danh mục: Máy POS Để Bàn, Giá bán: 13.800.000đ, Tồn kho: 7, Bảo hành 24 tháng.\nLink ảnh: https://images.unsplash.com/photo-1556740758-90de374c12ad?auto=format&fit=crop&w=400&q=80`
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ImportResponse | null>(null);
  const [editableProducts, setEditableProducts] = useState<ExtractedProductCandidate[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  async function runImportFormData(fd: FormData) {
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch('/api/ai/products/import', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Không thể xử lý tài liệu.');
        return;
      }
      setResult(data);
      setEditableProducts(data.extracted_products || []);
      triggerRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi kết nối');
    } finally {
      setLoading(false);
    }
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    fd.append('mode', mode);
    fd.append('user_id', currentUserId);
    await runImportFormData(fd);
    e.target.value = '';
  }

  async function handleRunSample(sampleKey: string) {
    const fd = new FormData();
    fd.append('sample', sampleKey);
    fd.append('mode', mode);
    fd.append('user_id', currentUserId);
    await runImportFormData(fd);
  }

  async function handleRunRawText() {
    if (!rawText.trim()) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch('/api/ai/products/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          raw_text: rawText,
          filename: 'van_ban_bao_gia.txt',
          mode,
          user_id: currentUserId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Lỗi trích xuất');
        return;
      }
      setResult(data);
      setEditableProducts(data.extracted_products || []);
      triggerRefresh();
    } finally {
      setLoading(false);
    }
  }

  async function handleConfirmSavePreview() {
    if (editableProducts.length === 0) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/ai/products/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filename: result?.parsed_summary.filename || 'preview_confirmed.json',
          mode: 'auto_import',
          user_id: currentUserId,
          confirmed_products: editableProducts,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Lỗi lưu sản phẩm');
        return;
      }
      setResult(data);
      triggerRefresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-gradient-to-r from-indigo-600 to-slate-900 px-5 py-4 text-white">
          <div>
            <div className="flex items-center gap-2 text-sm font-bold">
              <Sparkles className="h-4 w-4 text-amber-300" />
              <span>AI-Native Document-to-Product Ingestion (Word · PDF · Excel + Link Ảnh)</span>
            </div>
            <p className="mt-0.5 text-[11px] text-indigo-100">
              Tải file báo giá/catalog bất kỳ → AI tự bóc tách sản phẩm, giữ nguyên URL ảnh & đi qua Tool Gateway (Policy: <b>{settings.policy_mode}</b>).
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-200 hover:bg-white/15 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Controls Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setTab('file')}
                className={`rounded-lg px-3 py-1.5 font-semibold transition ${
                  tab === 'file' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                Upload Word / PDF / Excel
              </button>
              <button
                onClick={() => setTab('text')}
                className={`rounded-lg px-3 py-1.5 font-semibold transition ${
                  tab === 'text' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                Dán văn bản có link ảnh
              </button>
            </div>

            <div className="flex items-center gap-3">
              <label className="flex items-center gap-1.5 cursor-pointer font-medium text-slate-700">
                <input
                  type="radio"
                  name="import_mode"
                  checked={mode === 'auto_import'}
                  onChange={() => setMode('auto_import')}
                />
                <span>AI Tự động thêm ngay</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer font-medium text-slate-700">
                <input
                  type="radio"
                  name="import_mode"
                  checked={mode === 'preview_only'}
                  onChange={() => setMode('preview_only')}
                />
                <span>Trích xuất &amp; Xem trước</span>
              </label>
            </div>
          </div>

          {/* Input Zone */}
          {tab === 'file' ? (
            <div className="space-y-3">
              <input
                ref={fileRef}
                type="file"
                accept=".docx,.pdf,.xlsx,.xls,.csv,.txt,.md"
                onChange={handleFileSelect}
                className="hidden"
              />
              <div
                onClick={() => !loading && fileRef.current?.click()}
                className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-indigo-300 bg-indigo-50/40 px-4 py-6 text-center transition hover:border-indigo-500 hover:bg-indigo-50"
              >
                <FileUp className="h-7 w-7 text-indigo-600" />
                <div className="mt-2 text-xs font-bold text-slate-800">
                  Bấm để chọn file Word (.docx), PDF (.pdf), Excel (.xlsx / .csv)
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  Hỗ trợ bảng giá, catalog có chèn link ảnh sản phẩm (`https://...`) hoặc hyperlink trong ô Excel/Word/PDF.
                </div>
              </div>

              {/* 1-Click Real Sample Files */}
              <div>
                <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Hoặc test nhanh bằng file mẫu thật có sẵn link ảnh:
                </div>
                <div className="grid gap-2.5 sm:grid-cols-3">
                  {SAMPLE_CARDS.map((s) => (
                    <div
                      key={s.key}
                      className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-3 text-xs shadow-sm"
                    >
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="inline-flex items-center gap-1 font-bold text-slate-800">
                            {s.key === 'xlsx' ? (
                              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                            ) : (
                              <FileText className="h-3.5 w-3.5 text-indigo-600" />
                            )}
                            {s.badge}
                          </span>
                          <a
                            href={s.href}
                            download
                            className="inline-flex items-center gap-0.5 text-[10px] font-medium text-slate-500 hover:text-indigo-600"
                          >
                            <Download className="h-3 w-3" /> Tải xem
                          </a>
                        </div>
                        <div className="mt-1 text-[11px] text-slate-500">{s.desc}</div>
                      </div>
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => void handleRunSample(s.key)}
                        className="mt-2.5 w-full rounded-lg bg-indigo-50 px-2.5 py-1.5 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
                      >
                        {s.label}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              <textarea
                rows={5}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                className="w-full rounded-xl border border-slate-300 p-3 text-xs outline-none focus:border-indigo-500"
                placeholder="Dán nội dung báo giá Word/PDF/Email có kèm link ảnh sản phẩm..."
              />
              <button
                type="button"
                disabled={loading || !rawText.trim()}
                onClick={() => void handleRunRawText()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                <Sparkles className="h-4 w-4" />
                AI Trích xuất &amp; Xử lý
              </button>
            </div>
          )}

          {loading && (
            <div className="flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 p-3.5 text-xs font-medium text-indigo-800">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Đang đọc tài liệu, trích xuất link ảnh &amp; gọi DeepSeek bóc tách sản phẩm...</span>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs font-semibold text-rose-800">
              {error}
            </div>
          )}

          {/* Result Panel */}
          {result && (
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                  {result.gateway_status === 'executed' ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  ) : result.gateway_status === 'denied' || result.gateway_status === 'failed' ? (
                    <ShieldAlert className="h-4 w-4 text-rose-600" />
                  ) : (
                    <Sparkles className="h-4 w-4 text-indigo-600" />
                  )}
                  <span>
                    File: {result.parsed_summary.filename} ({result.parsed_summary.format.toUpperCase()}) ·{' '}
                    {editableProducts.length} sản phẩm · Trạng thái: {result.gateway_status}
                  </span>
                </div>

                <button
                  onClick={() => setXrayTask(result.task)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-indigo-50 hover:text-indigo-700"
                >
                  <Microscope className="h-3.5 w-3.5" />
                  Xem X-Ray Trace
                </button>
              </div>

              {result.gateway_status === 'awaiting_approval' && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
                  Đang ở chế độ <b>An toàn (Safe)</b> nên hệ thống tạm giữ danh sách sản phẩm tại{' '}
                  <Link href="/approvals" onClick={onClose} className="font-bold underline">
                    AI Approval Center
                  </Link>{' '}
                  để bạn phê duyệt trước khi ghi vào SQLite.
                </div>
              )}

              {result.gateway_status === 'denied' && (
                <div className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-800">
                  Hành động bị chặn bởi RBAC hoặc Prompt Injection Guard. Kiểm tra chi tiết trong X-Ray Trace hoặc Audit Log.
                </div>
              )}

              {/* Product Preview Grid with Image Rendering */}
              {editableProducts.length > 0 && (
                <div className="space-y-2.5">
                  {editableProducts.map((p, idx) => (
                    <div
                      key={`${p.sku}-${idx}`}
                      className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 sm:flex-row sm:items-center"
                    >
                      <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 flex items-center justify-center">
                        {p.image_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={p.image_url}
                            alt={p.name}
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).src = '/images/pos-terminal.svg';
                            }}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <ImageIcon className="h-6 w-6 text-slate-400" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1 space-y-1 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-[11px] font-bold text-indigo-700">
                            {p.sku}
                          </span>
                          <span className="font-bold text-slate-900">{p.name}</span>
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                            {p.brand} · {p.category}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600">
                          Giá bán: <b>{p.price_vnd.toLocaleString('vi-VN')} đ</b> · Tồn kho: <b>{p.stock}</b> · BH:{' '}
                          {p.warranty_months ?? 12}T
                        </div>
                        {p.image_url && (
                          <div className="truncate font-mono text-[10px] text-sky-700">
                            Ảnh: {p.image_url}
                          </div>
                        )}
                        {p.description && <div className="text-[11px] text-slate-500">{p.description}</div>}
                      </div>
                    </div>
                  ))}

                  {result.gateway_status === 'preview_only' && (
                    <div className="flex justify-end pt-1">
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => void handleConfirmSavePreview()}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        Xác nhận &amp; Thêm {editableProducts.length} sản phẩm vào Database
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
