# Đặc Tả Kiến Trúc AI-Native Coffee POS (Hệ Thống Bán Hàng Quán Cà Phê Thông Minh)

> Tài liệu đặc tả kiến trúc **AI-Native Coffee POS**, nơi AI tham gia xuyên suốt quy trình vận hành quán cà phê — từ nhận order bằng giọng nói, tư vấn món thông minh, tối ưu hàng đợi pha chế KDS, trừ kho định mức BOM đến phân tích kinh doanh — đồng thời vẫn đảm bảo POS vận hành ổn định 100% khi ở **chế độ Offline Fallback**.

---

## 1. Sự khác biệt với POS Truyền thống

| Khía cạnh | POS Truyền thống | AI-Native Coffee POS |
|---|---|---|
| Lên đơn | Thu ngân tìm món, bấm từng size/topping | **AI Voice Order** tách đa món, size, đá, đường trong 1 câu |
| Tư vấn món | Nhân viên tự nhớ khẩu vị & giá | **AI Smart Menu** lọc theo khẩu vị, ngân sách, dị ứng |
| Upselling | Gợi ý cảm tính hoặc pop-up tĩnh | **Inline AI Upselling** phân tích giỏ hàng & lợi nhuận món |
| Pha chế KDS | Barista tự nhẩm thứ tự làm | **AI Barista Queue Optimizer** gom batch thông minh |
| Quản lý kho | Chỉ đếm số ly bán hoặc kiểm cuối ngày | **AI Inventory + BOM** trừ từng gram/ml theo size S/M/L & dự báo giờ hết |
| Điều hành | Chủ quán mở nhiều màn hình báo cáo | **AI Manager Copilot** dùng Function Calling + Text-to-SQL |
| Tự phục vụ | Kiosk bấm từng nút cứng nhắc | **Kiosk Thuần** có AI Barista trò chuyện trực tiếp |

---

## 2. Kiến trúc tổng thể & Giao tiếp hệ thống

```mermaid
flowchart LR
    K["Kiosk Thuần (/kiosk)\nKhách tự chọn & chat AI"]
    P["Máy POS (/)\nThu ngân · Shared Cart · AI Chat"]
    A["Admin Dashboard (/manager, /inventory, /kds, /governance)\nLeft Nav + Right AI Copilot"]

    ORCH["AI Orchestrator\n(Intent Router · Smart Menu · Voice Order · Manager)"]
    GW["Tool Gateway & Policy Engine\n(RBAC · Safe/Balanced/Advanced · Kill Switch · Audit)"]
    SVC["Business Services\n(Menu · Order · Inventory BOM · Barista KDS · Analytics)"]
    EB["Proactive Event Bus\n(Low Stock · Out of Stock · KDS Delay · Cancel Spike)"]
    DB[("SQLite Database\nMenu · BOM Recipes · Orders · Alerts · Audit")]

    K & P & A -->|REST JSON| ORCH
    ORCH -->|Tool Calls| GW
    GW --> SVC
    SVC <--> DB
    SVC -->|Emit Events| EB
    EB -->|Auto-Disable / Alerts / Draft PO| DB
```

### Quy tắc tách bạch vai trò AI vs Backend
- **AI chịu trách nhiệm**: Nhận diện ý định, tách món/size/đá/đường, giải thích lý do tư vấn, tóm tắt báo cáo, sinh truy vấn SQL chỉ đọc (`SELECT`).
- **Backend chịu trách nhiệm**: Tính giá bán chính xác theo size (`S: -5.000đ`, `M: chuẩn`, `L: +7.000đ`), áp khuyến mãi, tính thuế/tổng tiền, trừ kho BOM và thực thi phân quyền.

---

## 3. Đặc tả 15 Module & 17 Tool Cốt Lõi

### 15 Module AI-Native Coffee POS
1. **AI Order** (Voice/Text Order -> Giỏ hàng có cấu trúc)
2. **AI Menu Assistant** (RAG + Rule-based Filtering + Tư vấn dị ứng/sức khỏe)
3. **AI Upselling** (Gợi ý bánh/món ghép đôi theo giỏ hàng hiện tại)
4. **AI Smart Search** (Tìm kiếm theo mô tả hương vị, ngân sách)
5. **AI Barista (KDS)** (Hiển thị công thức BOM & tối ưu batch pha chế)
6. **AI Inventory (BOM)** (Định lượng theo size & dự báo số giờ còn lại)
7. **AI Purchasing** (Tạo đơn nhập nguyên liệu nháp khi dưới ngưỡng)
8. **AI Customer Memory** (Nhớ sở thích & cảnh báo dị ứng `dairy`, `peanut`...)
9. **AI Marketing** (Đề xuất chiến dịch theo khung giờ/nhóm khách)
10. **AI Analytics** (Text-to-SQL & phân tích biên lợi nhuận gộp từng món)
11. **AI Fraud Detection** (Phát hiện hủy đơn tiền mặt bất thường)
12. **AI Workforce** (Dự báo lượng khách 07h–17h & phân bổ nhân sự ca làm)
13. **AI Workflow** (Event-driven automation khi hết nguyên liệu/trễ đơn)
14. **AI Generative UI** (Render Markdown, Bảng, Thẻ món, Hóa đơn, Approval)
15. **AI Governance** (RBAC, Policy Mode, Prompt Injection Guard, Kill Switch, Audit)

### Tool Registry (17 Tools)
- **Menu**: `search_menu`, `get_product_details`, `check_availability`
- **Order**: `add_to_cart`, `update_cart_item`, `remove_cart_item`, `preview_order`, `request_order_confirmation`
- **Inventory & Purchasing**: `get_stock`, `forecast_inventory`, `draft_purchase_order`
- **Analytics**: `get_sales_report`, `get_product_margin`, `run_readonly_sql`
- **Customer & Promotion & Workflow**: `get_customer_preferences`, `get_valid_promotions`, `schedule_report`

---

## 4. Đặc tả AI Voice Ordering (Mục 4)

Ví dụ câu nói phức tạp tiếng Việt:
> *"Cho em hai bạc xỉu size M, một ly ít đá, một ly không đá. Thêm một trà đào size L, giảm đường còn 50%. Khách uống tại quán."*

```json
{
  "intent": "add_items_to_cart",
  "order_type": "dine_in",
  "items": [
    { "product_id": "BAC_XIU", "size": "M", "quantity": 1, "ice": "LESS", "sugar_percent": 100 },
    { "product_id": "BAC_XIU", "size": "M", "quantity": 1, "ice": "NONE", "sugar_percent": 100 },
    { "product_id": "TRA_DAO", "size": "L", "quantity": 1, "ice": "NORMAL", "sugar_percent": 50 }
  ],
  "requires_clarification": false
}
```
Backend đối chiếu bảng giá thực tế: `(35.000đ + 35.000đ + 47.000đ)` hoặc `115.000đ` theo cấu hình menu và cập nhật **Shared State** vào giỏ hàng POS.

---

## 5. Thiết kế 3 Giao Diện Tách Biệt (Không Header Menu)

Hệ thống loại bỏ hoàn toàn thanh `<header>` phía trên để tối ưu không gian cảm ứng và tách rõ nghiệp vụ:

1. **Kiosk Thuần (`/kiosk`)** (`layouts/kiosk.php`):
   - Màn hình khách tự phục vụ sạch sẽ, không có sidebar quản trị hay công tắc hệ thống.
   - Bố cục 3 cột: **Menu & Bộ lọc danh mục (`5 cols`) | Giỏ Kiosk `+/-` (`3 cols`) | Khung chat AI Barista Kiosk full dọc (`4 cols`)**.
2. **Máy POS Thu Ngân (`/`)** (`layouts/pos.php`):
   - Rail icon dọc gọn bên trái (`74px`: `POS`, `KDS`, `Kiosk`, `Admin`, `AI Log`, trạng thái AI).
   - 3 cột toàn màn hình: **Menu chạm (`5 cols`) | Giỏ hàng Shared State + Customer Memory + Inline Upsell (`3 cols`) | Khung chat AI Coffee Assistant full dọc (`4 cols`)**.
3. **Admin Dashboard (`/manager`, `/inventory`, `/kds`, `/governance`)** (`layouts/admin.php`):
   - **Sidebar điều hướng bên trái (`w-56`)**: Toàn bộ menu quản trị & cụm điều khiển Governance (`Role`, `Policy Mode`, `DeepSeek Model`, `Offline Mode`, `Kill Switch`, `Reset Demo Data`).
   - **Nội dung nghiệp vụ ở giữa (`flex-1`)**: Biểu đồ, bảng kho BOM, bảng KDS, nhật ký Audit.
   - **Khung chat AI Admin Copilot full dọc bên phải (`_admin_chat.php`, `420px–460px`)**: Tự nhận diện ngữ cảnh từng trang, lưu lịch sử qua `sessionStorage`, hỗ trợ **⤢ Mở rộng** khung chat tới `780px` để đọc bảng SQL & Markdown dài không bị cắt chữ.

---

> Chi tiết mã nguồn tham chiếu: [`demos/ai-native-coffee-pos-php/`](../demos/ai-native-coffee-pos-php/)
