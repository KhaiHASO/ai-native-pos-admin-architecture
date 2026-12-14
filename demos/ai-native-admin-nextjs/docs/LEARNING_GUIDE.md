# Cẩm Nang Thực Hành: Học Toàn Bộ Kỹ Thuật AI-Native Admin

Tài liệu này hướng dẫn từng bài lab thực tế trên dự án **POSMart AI-Native Admin**. Sau mỗi bài test, hãy bấm nút **X-Ray Trace** trên câu trả lời của Copilot để quan sát chính xác request chuẩn hóa, context, kế hoạch, SQL, RAG citations và policy decision.

---

## Bài Lab 1: Context Engine + Inline AI
1. Vào trang **Máy POS & Kho** (`/products`).
2. Tick chọn 2–3 dòng sản phẩm (ví dụ: *Máy POS Sunmi T2s* và *Máy In Bill Xprinter XP-N160II*).
3. Quan sát thanh Context màu tím ở đầu **AI Contextual Copilot** nhảy lên `Đã chọn: 2 bản ghi`.
4. Bấm **"Phân tích 2 sản phẩm đã chọn"**.
5. Mở **X-Ray Trace → Tab 1 (Input & Context)** để thấy Backend đã tự hydrate chi tiết 2 sản phẩm từ SQLite dựa trên `selected_records`.

## Bài Lab 2: Agent Multi-step + Human-in-the-Loop Approval
1. Vào `/orders` hoặc gõ trong Copilot:
   > *"Kiểm tra các đơn hàng quá hạn trên 48 giờ và gửi thông báo xin lỗi cho khách hàng"*
2. Quan sát AI Agent tự động:
   - Gọi `orders.find_overdue` (risk = `read` → chạy tự động).
   - Gọi `notifications.send_customer_bulk` (risk = `high` → Tool Gateway chặn lại và tạo yêu cầu tại **AI Approval Center**).
3. Vào `/approvals` (hoặc bấm trực tiếp trong Copilot) để xem **Before vs After**, chỉnh sửa nội dung tin nhắn nếu muốn, rồi bấm **Phê duyệt & Thực thi**.

## Bài Lab 3: Governance, RBAC, Policy Mode & Kill Switch
1. Trên Header, đổi **Role** từ `super_admin` sang `viewer`.
2. Vào `/products` và bấm **"Nhập +20 (Test Rollback)"** trên một sản phẩm.
3. Quan sát Policy Engine từ chối ngay lập tức (`denied_rbac`) vì role `viewer` không có quyền `products.update`.
4. Đổi lại `super_admin`, chuyển **Policy Mode** sang **An toàn (Safe)** và thử lại — lần này hệ thống không từ chối mà chuyển vào **Approval Center**.
5. Bật nút **Kill Switch** trên Header và hỏi AI bất kỳ thao tác ghi nào → mọi lời gọi tool đều bị khóa tức thì.

## Bài Lab 4: Audit Log & Hoàn tác (1-Click Rollback)
1. Ở chế độ `super_admin` + `Policy: Cân bằng`, cập nhật tồn kho một máy POS (ví dụ `P001` lên `28`).
2. Vào `/audit` → tìm dòng `products.update_stock`.
3. Kiểm tra cột `Before / After Snapshot` rồi bấm **Hoàn tác**.
4. Quay lại `/products` để xác nhận tồn kho đã khôi phục về số lượng ban đầu.

## Bài Lab 5: Text-to-SQL An Toàn
1. Hỏi Copilot:
   > *"Dùng SQL thống kê doanh thu và số lượng đơn theo từng trạng thái đơn hàng"*
2. Mở **X-Ray Trace → Tab 4 (RAG & Text-to-SQL)** để xem câu SQL `SELECT` do DeepSeek sinh ra đã được kiểm tra chỉ đọc (`LIMIT 50`, cấm `DELETE/UPDATE/DROP`) và tự động vẽ biểu đồ Recharts.

## Bài Lab 6: RAG Hybrid Search & Persistent Memory
1. Vào `/knowledge`, thử tìm *"bảo hành máy POS Sunmi T2s và đổi trả 30 ngày"* để xem điểm kết hợp `0.6 * BM25 + 0.4 * Semantic`.
2. Thêm một Memory mới (ví dụ: `shipping_note = "Luôn nhắc khách kiểm tra tem bảo hành khi nhận máy POS"`), sau đó hỏi Copilot về giao hàng để kiểm chứng AI tự động tuân thủ Memory.

## Bài Lab 7: Generative Dashboard & AI Workflow Builder
1. Vào `/dashboard`, nhập mô tả dashboard tùy ý và bấm **Xem Schema JSON** để học cách Frontend render bằng Component Registry an toàn (không `eval` JS).
2. Vào `/workflows`, nhập mô tả quy trình bằng Tiếng Việt, xem sơ đồ node tự sinh rồi bấm **Chạy ngay** để xem Rule Condition rẽ nhánh không tốn token LLM.

## Bài Lab 8: Proactive AI Monitoring & Prompt Injection Guard
1. Vào `/monitoring`, bấm các nút mô phỏng sự kiện (`Doanh thu giảm 38%`, `Đăng nhập bất thường`) để xem Event Bus kích hoạt Monitoring Agent tự động phân tích.
2. Vào `/lab`, bấm **Test Chặn Prompt Injection** và kiểm tra `/audit` để thấy log `blocked_prompt_injection`.
