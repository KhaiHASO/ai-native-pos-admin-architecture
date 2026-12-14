# POSMart AI-Native Admin Demo (Next.js 15)

Dự án mẫu thực hành **toàn bộ 12 module cốt lõi** và **7 phương thức tương tác UI** của kiến trúc **AI-Native Admin** trên bài toán thực tế **Web bán hàng thiết bị POS (POSMart)** — máy POS Sunmi/iMin, máy in hóa đơn Xprinter, máy quét mã vạch Zebra/Honeywell, ngăn kéo đựng tiền và phần mềm POS Cloud.

## 1. Cấu hình biến môi trường & Chạy nhanh

```bash
cd demos/ai-native-admin-nextjs
cp .env.example .env.local
# Mở .env.local và điền DEEPSEEK_API_KEY=sk-... của bạn

npm install
npm run dev
```

Mở trình duyệt tại: `http://localhost:3000`

> **Lưu ý bảo mật**: File `.env.local` nằm trong `.gitignore` và không bao giờ được commit lên Git. Database SQLite (`data/pos_demo.db`) sẽ tự động khởi tạo và seed dữ liệu mẫu ở lần chạy đầu tiên.

## 2. Stack công nghệ sử dụng
- **Frontend**: Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, Recharts, Lucide Icons, Markdown Renderer tùy chỉnh
- **Backend & Database**: Next.js Route Handlers, Node built-in `node:sqlite`, Event Bus, SSE Stream
- **AI Platform**: DeepSeek API (`deepseek-flash` / `deepseek-v4-pro`) qua Tool Calling & Structured JSON Output
- **Document Ingestion**: Tự động parse **Word (`.docx`)**, **PDF (`.pdf`)**, **Excel (`.xlsx`)** có link ảnh (kèm file mẫu `DEMO_SAN_PHAM_POS_IMPORT.xlsx` và thư mục `public/samples/`)
- **Validation**: Zod Schema Registry

## 3. Bản đồ 12 Module AI-Native trong mã nguồn

| # | Module | File mã nguồn | Trang thực hành |
|---|---|---|---|
| 1 | AI Command Center | `src/ai/orchestrator/orchestrator.ts` | `⌘K` & Copilot |
| 2 | AI Context Engine | `src/ai/context/context-engine.ts` | `/products`, `/orders` |
| 3 | AI Tool Calling & Gateway | `src/ai/tools/registry.ts`, `src/ai/tools/gateway.ts` | Mọi thao tác AI |
| 4 | AI Agent (8-State Lifecycle) | `src/ai/agents/agent-runner.ts` | `/tasks` (SSE + X-Ray) |
| 5 | AI Planner | `src/ai/planner/planner.ts` | Copilot (Plan only) |
| 6 | AI Workflow Engine | `src/ai/workflows/workflow-engine.ts` | `/workflows` |
| 7 | AI Monitoring (Proactive) | `src/ai/monitoring/proactive-monitor.ts` | `/monitoring` |
| 8 | AI Data Query (Text-to-SQL) | `src/ai/data-query/text-to-sql.ts` | Copilot & X-Ray |
| 9 | AI Knowledge (RAG Hybrid) | `src/ai/knowledge/rag-service.ts` | `/knowledge` |
| 10 | AI Memory | `src/ai/memory/memory-service.ts` | `/knowledge` |
| 11 | AI Generative UI | `src/ai/generative-ui/schema-registry.ts`, `OutputRenderer.tsx` | `/dashboard` |
| 12 | AI Governance (RBAC/Policy/Rollback) | `src/ai/policies/policy-engine.ts`, `src/ai/audit/audit-service.ts` | `/approvals`, `/audit` |

## 4. Xem hướng dẫn thực hành chi tiết
Đọc file [`docs/LEARNING_GUIDE.md`](./docs/LEARNING_GUIDE.md) hoặc truy cập mục **Learning Lab** (`/lab`) ngay trong ứng dụng.
