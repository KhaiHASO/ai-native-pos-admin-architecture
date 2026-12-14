# AI-Native Admin & Coffee POS Architecture (Full Specs + 2 Live Demos)

Kho lưu trữ hoàn chỉnh bộ **đặc tả kiến trúc AI-Native** (từ tư duy *Goal-Driven Admin* đến *AI-Native Coffee POS*) kèm **2 source code demo chạy thực tế** tích hợp **DeepSeek Platform** (`deepseek-flash` / `deepseek-v4-pro`) qua **Function Calling**, **Structured JSON Output**, **Generative UI**, **Text-to-SQL**, **Proactive Event Bus**, và **RBAC Policy Gateway**.

---

## Tổng quan Kiến trúc (Goal-Driven AI-Native)

Thay vì thiết kế phần mềm CRUD truyền thống rồi gắn thêm một ô chat phụ, kiến trúc **AI-Native** biến AI thành **lớp điều phối nghiệp vụ trung tâm**, giao tiếp an toàn với Backend qua Tool Gateway:

```mermaid
flowchart LR
    U["Người dùng / Khách hàng\n(Chat · Voice · Touch · Document)"]
    UI["3 Chế độ Giao diện\n(Kiosk Thuần · Máy POS · Admin Left-Nav + Right AI Copilot)"]
    BRAIN["AI Orchestrator\n(Intent · Context · Planner · Memory · RAG · Text-to-SQL)"]
    CTRL["Policy & Tool Gateway\n(Schema · RBAC · Safe/Balanced/Advanced · Kill Switch · Audit)"]
    BIZ["Business Services + SQLite\n(Orders · Menu · BOM Inventory · KDS · Reports · Events)"]

    U --> UI
    UI -->|REST / SSE| BRAIN
    BRAIN -->|Structured Tool Calls| CTRL
    CTRL --> BIZ
    BIZ -->|Proactive Events| BRAIN
    BRAIN -->|Generative UI + Markdown| UI
```

### 5 Nguyên tắc cốt lõi
1. **Every Feature is a Tool** — Mọi chức năng nghiệp vụ đều có thể được AI gọi qua Tool Registry.
2. **Every Page is a Context** — Mỗi màn hình tự truyền ngữ cảnh trang, bản ghi và bộ lọc cho AI.
3. **Every Event is a Potential Trigger** — Biến động tồn kho, trễ đơn KDS hay hủy đơn bất thường tự kích hoạt quy trình xử lý.
4. **Every Action is Auditable** — Mọi lời gọi tool đều qua Policy Engine, kiểm tra phê duyệt và ghi Audit Log.
5. **AI không tự ý chạm Database** — AI quyết định *cần làm gì*, Backend quyết định *được phép làm hay không* và tính toàn bộ giá tiền/kho/thuế.

---

## Cấu trúc Kho Mã Nguồn

```text
ai-native-pos-admin-architecture/
├── README.md                                 # Tổng quan kiến trúc & hướng dẫn chạy
├── .gitignore                                # Chặn tuyệt đối .env, API key, DB, build artifacts
├── docs/
│   ├── 01-ai-native-admin-spec.md            # Đặc tả 12 Module, 7 UI Patterns, 8-State Lifecycle
│   └── 02-ai-native-coffee-pos-spec.md       # Đặc tả 15 Module, 17 Tools, Voice Order & 3 Layouts
└── demos/
    ├── ai-native-admin-nextjs/               # Demo 1: POSMart AI-Native Admin (Next.js 15 + TS + SQLite)
    │   ├── .env.example
    │   ├── DEMO_SAN_PHAM_POS_IMPORT.xlsx     # File Excel mẫu nhập sản phẩm tự động bằng AI
    │   ├── docs/LEARNING_GUIDE.md
    │   └── src/
    └── ai-native-coffee-pos-php/             # Demo 2: AI-Native Coffee POS (Full PHP 8 MVC + SQLite)
        ├── .env.example
        ├── app/                              # Core, Models, Services, AI (7 classes), Controllers, Views
        ├── public/                           # Router, JS, 12 ảnh thật đồ uống & bánh
        └── storage/
```

---

## So sánh nhanh 2 Dự án Demo đi kèm

| Tiêu chí | Demo 1: POSMart AI-Native Admin | Demo 2: AI-Native Coffee POS |
|---|---|---|
| **Bài toán** | Trang Admin bán thiết bị máy POS (Sunmi, Xprinter, Zebra...) | Hệ thống POS Quán Cà Phê toàn diện (POS, Kiosk, KDS, Kho BOM, Manager) |
| **Stack** | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, `node:sqlite`, Recharts | **Full PHP 8 MVC thuần**, PDO SQLite, Tailwind CSS, Chart.js, Marked.js, Web Speech API |
| **Module AI** | 12 Module cốt lõi + Document-to-Product (`.docx`, `.pdf`, `.xlsx`) | 15 Module AI-Native + 17 Tools + BOM Deduction + Voice Order |
| **Giao diện** | 7 phương thức (⌘K Command Bar, Contextual Copilot, Inline AI, Generative Dashboard, SSE Tasks, Approval, Workflow Builder) | Tách **3 Layout độc lập (0 top header)**: Kiosk thuần (`/kiosk`), Máy POS (`/`) và Admin Sidebar trái + AI Copilot phải |
| **Đặc tả chi tiết** | [`docs/01-ai-native-admin-spec.md`](./docs/01-ai-native-admin-spec.md) | [`docs/02-ai-native-coffee-pos-spec.md`](./docs/02-ai-native-coffee-pos-spec.md) |

---

## Bảo mật API Key (Quan trọng)

- **Không bao giờ** hardcode API key trong source code hay commit các file `.env`, `.env.local` lên Git.
- Mỗi dự án đều có sẵn file mẫu `.env.example`. Trước khi chạy, hãy copy ra file môi trường cục bộ và điền API Key DeepSeek của bạn (lấy tại [DeepSeek Platform](https://platform.deepseek.com)).

---

## Hướng dẫn Chạy Nhanh

### Cách 1: Chạy Demo 2 — AI-Native Coffee POS (Full PHP 8 MVC)
Yêu cầu: **PHP >= 8.2** có sẵn extension `pdo_sqlite`, `curl`, `mbstring` (không cần cài Node hay MySQL).

```bash
cd demos/ai-native-coffee-pos-php
cp .env.example .env
# Mở .env và điền DEEPSEEK_API_KEY của bạn (nếu để trống, app vẫn chạy ở chế độ Fallback rule-based)

php -S 127.0.0.1:8081 -t public public/router.php
```

Truy cập các màn hình tách biệt:
- **Máy POS Thu ngân**: `http://127.0.0.1:8081/`
- **Self-Service Kiosk thuần**: `http://127.0.0.1:8081/kiosk`
- **Admin Dashboard**: `http://127.0.0.1:8081/manager` · `/inventory` · `/kds` · `/governance`

### Cách 2: Chạy Demo 1 — POSMart AI-Native Admin (Next.js 15)
Yêu cầu: **Node.js >= 22.5** (hỗ trợ sẵn `node:sqlite`).

```bash
cd demos/ai-native-admin-nextjs
cp .env.example .env.local
# Mở .env.local và điền DEEPSEEK_API_KEY của bạn

npm install
npm run dev
```

Mở trình duyệt tại: `http://localhost:3000` (xem thêm [`demos/ai-native-admin-nextjs/docs/LEARNING_GUIDE.md`](./demos/ai-native-admin-nextjs/docs/LEARNING_GUIDE.md)).

---

## Kịch bản kiểm thử nổi bật

1. **AI Voice Order (Coffee POS `/` & `/kiosk`)**: Nhập hoặc nói *"Cho em hai bạc xỉu size M, một ly ít đá, một ly không đá. Thêm một trà đào size L, giảm đường còn 50%. Khách uống tại quán."* -> AI tách 3 item có cấu trúc, Backend tự tính đúng `115.000đ` và đồng bộ giỏ hàng.
2. **AI Barista Tư vấn món**: Nhắn *"Tôi đang bị huyết áp cao, hãy đề xuất giúp tôi món phù hợp"* -> AI trả lời Markdown chi tiết + thẻ món kèm nút `+ Chọn` đúng size/đá/đường.
3. **Mở rộng khung Chat (`⤢ Mở rộng`)**: Bấm ở góc phải tiêu đề khung chat trên POS, Kiosk hoặc Admin để mở rộng khung chat sang `780px` khi đọc báo cáo/bảng SQL dài.
4. **Proactive Event Bus & BOM (`/inventory` & `/governance`)**: Kích hoạt sự kiện *Hết Đào ngâm* -> món *Trà đào cam sả* tự động bị khóa trên cả POS và Kiosk cho đến khi nhập kho lại.
5. **Nhập sản phẩm tự động từ Excel/Word/PDF (Next.js `/products`)**: Tải lên file `DEMO_SAN_PHAM_POS_IMPORT.xlsx` để AI parse cấu trúc và đề xuất thêm hàng loạt sản phẩm vào catalog.
