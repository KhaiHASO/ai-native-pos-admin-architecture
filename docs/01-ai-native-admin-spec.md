# Đặc Tả Kiến Trúc Hệ Thống AI-Native Admin (Goal-Driven Admin)

> Tài liệu chuẩn hóa thiết kế hệ thống quản trị **AI-Native Admin** — nơi AI không chỉ là một cửa sổ chatbot gắn thêm mà là **lớp điều phối và thực thi nghiệp vụ trung tâm**, vận hành song song với Admin truyền thống (để kiểm soát thủ công khi cần).

---

## 1. Tư duy thiết kế: Admin truyền thống vs AI-Native Admin

| Tiêu chí | Admin Truyền Thống | AI-Native Admin |
|---|---|---|
| Điều hướng | Người dùng tìm menu chức năng | AI xác định tool/chức năng cần sử dụng |
| Lọc dữ liệu | Nhập tay điều kiện từng ô lọc | AI hiểu yêu cầu bằng ngôn ngữ tự nhiên |
| Thực thi | Người dùng thao tác từng bước | AI lập kế hoạch và thực thi nhiều bước |
| Báo cáo | Người dùng tự mở & kiểm tra biểu đồ | AI chủ động phát hiện bất thường & giải thích |
| Xử lý sự cố | Người dùng tự điều tra & xử lý | AI phân tích nguyên nhân, đề xuất/tự xử lý |
| Quy trình | Cấu hình quy trình cứng thủ công | AI hỗ trợ tạo & vận hành workflow từ văn bản |
| Mô hình tổng quát | Quản trị dựa trên **Menu (CRUD)** | Quản trị dựa trên **Mục tiêu (Goal-Driven)** |

### Năm nguyên tắc kiến trúc cốt lõi
1. **Every Feature is a Tool**: Mọi chức năng nghiệp vụ phù hợp đều được đăng ký thành AI Tool có schema rõ ràng.
2. **Every Page is a Context**: Mọi màn hình giao diện tự động truyền ngữ cảnh (route, bộ lọc, bản ghi đang chọn) cho AI.
3. **Every Event is a Potential Trigger**: Mọi sự kiện nghiệp vụ đều có thể kích hoạt tự động hóa chủ động (Proactive AI).
4. **Every Action is Auditable**: Mọi hành động AI đều đi qua Policy Engine, kiểm tra quyền và ghi Audit Log (có hỗ trợ Rollback).
5. **Every Goal is a Potential Workflow**: Mỗi yêu cầu lặp lại có thể chuyển hóa thành quy trình thực thi tự động.

---

## 2. Kiến trúc tổng thể 3 tầng

```mermaid
flowchart TB
    UI["Giao diện AI-Native Admin\n(Command Bar ⌘K · Copilot · Inline AI · Dashboard · Approval · Workflow)"]
    ORCH["AI Brain — Orchestrator\n(Intent · Context Engine · Planner · Memory · RAG · Monitoring)"]
    GW["AI Control — Tool Registry & Policy Gateway\n(Schema Validation · RBAC · Risk Level · Approval · Audit Log)"]
    SVC["AI Tools — Business Services\n(Users · Products · Orders · Reports · Document Ingestion)"]
    DB[("SQLite / PostgreSQL + Vector + Event Bus + Job Queue")]

    UI -->|REST API / Input Context| ORCH
    ORCH -->|Structured Tool Calls| GW
    GW -->|Authorized Execution| SVC
    SVC <--> DB
    GW -->|Audit & Events| DB
    ORCH -->|Generative UI JSON + SSE Stream| UI
```

- **AI Brain**: Hiểu yêu cầu, phân tích ngữ cảnh, lập kế hoạch và tổng hợp kết quả.
- **AI Tools**: Tập hợp các chức năng nghiệp vụ có kiểm soát schema mà AI được phép gọi.
- **AI Control**: Quyết định quyền hạn, phê duyệt (Human-in-the-loop), độ an toàn và tính toàn vẹn dữ liệu.
- **Nguyên tắc bất di bất dịch**: *AI quyết định cần làm gì, nhưng Backend và Policy Engine quyết định có được phép làm hay không.*

---

## 3. Đặc tả 12 Module Cốt Lõi & Input / Output

| # | Module | Kỹ thuật chính | Input | Output |
|---|---|---|---|---|
| 1 | **AI Command Center** | Intent Recognition, LLM | Văn bản, giọng nói, tài liệu | Ý định, mục tiêu, tham số chuẩn |
| 2 | **AI Context Engine** | Context Engineering | User ID, Route, Record IDs, Filters | Gói ngữ cảnh nghiệp vụ |
| 3 | **AI Tool Calling** | Function Calling, JSON Schema | Tên tool, tham số | Dữ liệu thực hoặc kết quả hành động |
| 4 | **AI Agent** | Agentic AI | Mục tiêu, kế hoạch, trạng thái | Kết quả thực thi nhiều bước |
| 5 | **AI Planner** | Planning, Task Decomposition | Mục tiêu, context, danh sách tools | DAG / Danh sách bước thực thi |
| 6 | **AI Workflow** | Event-driven Workflow Engine | Trigger, điều kiện, chuỗi hành động | Phiên thực thi tự động hóa |
| 7 | **AI Monitoring** | Anomaly Detection, Event Bus | Logs, metrics, business events | Cảnh báo bất thường & khuyến nghị |
| 8 | **AI Data Query** | Text-to-SQL (Read-only AST guard) | Câu hỏi tự nhiên tiếng Việt | Câu SQL an toàn, bảng, biểu đồ |
| 9 | **AI Knowledge** | RAG, Hybrid Search | Câu hỏi + tài liệu nội bộ | Câu trả lời có trích dẫn nguồn |
| 10 | **AI Memory** | Persistent Memory | Lịch sử tương tác, sở thích | Ngữ cảnh cá nhân hóa được phép lưu |
| 11 | **AI Generative UI** | Schema-driven UI Registry | Dữ liệu & mục tiêu hiển thị | JSON Render Spec (`table`, `chart`, `approval`...) |
| 12 | **AI Governance** | RBAC, Policy Engine, Audit, Rollback | Tool call, actor role, policy mode | `allow` / `require_approval` / `deny` + Audit Log |

---

## 4. Đặc tả Input (6 Nguồn) & Output (12 Kiểu Generative UI)

### 6 Nguồn Input Chuẩn
1. **Natural Language Input**: Câu lệnh, câu hỏi bằng văn bản hoặc giọng nói.
2. **UI Context Input**: Trang đang mở (`current_page`), các dòng đang tick (`selected_records`), bộ lọc (`active_filters`).
3. **Event Input**: Biến động tồn kho, lỗi API, đơn hàng trễ, tỷ lệ hủy tăng đột biến.
4. **Schedule Input**: Lịch định kỳ theo giờ/ca/ngày/tháng.
5. **Document Input**: File `.docx`, `.pdf`, `.xlsx`, hình ảnh để trích xuất dữ liệu (như nhập danh mục sản phẩm tự động).
6. **External Input**: Webhook, ERP/CRM hoặc MCP tools bên ngoài.

### 12 Kiểu Output Cấu Trúc (Generative UI)
Thay vì chỉ trả về chuỗi text đơn thuần, AI trả về JSON chứa mảng `outputs` để Frontend render bằng Component Registry an toàn (không `eval()` JS tùy ý):
- `text` (Markdown giàu định dạng), `table`, `chart`, `form`, `action`, `plan`, `report`, `alert`, `navigation`, `workflow`, `approval`, `file`.

---

## 5. Vòng đời AI Task (8 Trạng Thái) & Kiểm Soát An Toàn

```mermaid
stateDiagram-v2
    [*] --> PENDING
    PENDING --> PLANNING: Phân tích Context & Lập kế hoạch
    PLANNING --> AWAITING_APPROVAL: Hành động rủi ro cao / Chế độ Safe
    PLANNING --> RUNNING: Policy cho phép thực thi tự động
    AWAITING_APPROVAL --> RUNNING: Quản trị viên Phê duyệt
    AWAITING_APPROVAL --> CANCELLED: Từ chối / Hủy
    RUNNING --> VERIFYING: Hoàn tất gọi Tools
    VERIFYING --> COMPLETED: Kiểm chứng đạt mục tiêu
    VERIFYING --> FAILED: Lỗi hoặc vượt Retry
    RUNNING --> FAILED: Timeout / Policy Denied
```

### Các lớp bảo vệ bắt buộc
- **Xác minh quyền ở Backend**: Không tin role do Frontend gửi khống; mọi tool call đi qua `ToolGateway` kiểm tra `RBAC + Policy Mode (safe | balanced | advanced)`.
- **Prompt Injection Defense**: Quét các chuỗi độc hại trong tài liệu/email/prompt trước khi chuyển vào Planner.
- **Kill Switch & Circuit Breaker**: Công tắc dừng khẩn cấp toàn bộ Agent/Workflow bất cứ lúc nào.
- **Audit Log & Rollback**: Lưu `before_state`, `after_state`, `actor_id`, `tool_name`, chi phí/latency và hỗ trợ hoàn tác bản ghi khi cần.

---

## 6. Giao tiếp & API Chuẩn

| Endpoint | Chức năng |
|---|---|
| `POST /api/ai/tasks` | Tạo tác vụ AI mới kèm UI Context |
| `GET /api/ai/tasks/:id` & `/events` | Xem trạng thái & stream tiến độ qua SSE |
| `POST /api/ai/tasks/:id/cancel` | Hủy tác vụ đang chạy |
| `GET /api/ai/tools` | Lấy danh sách Tool khả dụng theo quyền hiện tại |
| `GET /api/ai/approvals` & `POST .../decision` | Quản lý & phê duyệt các tác vụ rủi ro |
| `POST /api/ai/products/import` | Nhập sản phẩm tự động từ Word / PDF / Excel |
| `GET /api/ai/audit` & `POST .../rollback` | Truy vết & hoàn tác thao tác của AI |
| `POST /api/ai/workflows` & `/run` | Biên dịch mô tả tự nhiên thành Workflow chạy thật |

---

> Chi tiết mã nguồn tham chiếu: [`demos/ai-native-admin-nextjs/`](../demos/ai-native-admin-nextjs/)
