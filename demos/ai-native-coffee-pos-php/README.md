# AI-Native Coffee POS (Full PHP 8 MVC)

Dự án demo **AI-Native Coffee POS** viết hoàn toàn bằng **PHP 8 MVC thuần + PDO SQLite + Tailwind CSS + Chart.js + Marked.js + Web Speech API (`vi-VN`) + DeepSeek Platform**, triển khai đầy đủ **15 module AI-Native**, **17 Tool chuẩn**, **12 ảnh đồ uống/bánh thật**, và **3 giao diện tách biệt hoàn toàn (không header menu)**.

## 1. Cấu hình biến môi trường & Chạy ngay

```bash
cd demos/ai-native-coffee-pos-php
cp .env.example .env
# Mở .env và điền DEEPSEEK_API_KEY=sk-... của bạn

php -S 127.0.0.1:8081 -t public public/router.php
```

Mở trình duyệt tại: `http://127.0.0.1:8081`

> **Lưu ý bảo mật**: File `.env` nằm trong `.gitignore` và không bao giờ được commit lên Git. Nếu không có Internet hoặc tắt AI, bật **Offline Mode** để kiểm chứng POS vẫn vận hành bình thường. File `storage/coffee_pos.sqlite` sẽ tự động tạo và seed dữ liệu mẫu ở lần truy cập đầu tiên.

## 2. Cấu trúc PHP MVC

```text
ai-native-coffee-pos-php/
├── .env.example
├── public/
│   ├── index.php                  # Front controller + PSR-4 autoloader + Route table
│   ├── router.php                 # Router cho PHP built-in server
│   └── assets/
│       ├── images/menu/*.jpg      # 12 ảnh thật đồ uống & bánh quán cà phê
│       └── js/pos-app.js          # Controller frontend & Shared Chat Helpers
├── app/
│   ├── Core/                      # Env, Database (PDO SQLite), Router, Controller, EventBus
│   ├── Models/                    # MenuItem, Ingredient, Order, Customer
│   ├── Services/                  # MenuService, OrderService, InventoryService, BaristaService, AnalyticsService
│   ├── AI/                        # DeepSeekClient, PolicyEngine, TextToSql, ToolRegistry, ToolGateway, Orchestrator, ProactiveEngine
│   ├── Controllers/               # PageController, ApiController, AiController
│   └── Views/
│       ├── layouts/               # _head.php, _admin_chat.php, kiosk.php, pos.php, admin.php
│       └── {pos,kiosk,kds,inventory,manager,governance}/index.php
└── storage/
    └── .gitkeep                   # coffee_pos.sqlite tự sinh khi chạy
```

## 3. Ba giao diện tách biệt & Khung Chat AI Full-Height

1. **Máy POS Thu ngân (`/`)** — `layouts/pos.php`: Thanh rail icon dọc bên trái (`74px`), 3 cột **Menu chạm | Giỏ hàng Shared State | AI Coffee Assistant full dọc bên phải** (kèm nút **⤢ Mở rộng**).
2. **Self-Service Kiosk thuần (`/kiosk`)** — `layouts/kiosk.php`: Không có header hay công cụ quản trị; khách tự chạm menu hoặc chat trực tiếp với **AI Barista Kiosk** bên phải để đặt món & tư vấn khẩu vị/sức khỏe.
3. **Admin Dashboard (`/manager`, `/inventory`, `/kds`, `/governance`)** — `layouts/admin.php`: Thanh điều hướng & bộ điều khiển **AI Governance Controls** bên trái (`Role`, `Policy Mode`, `DeepSeek Model`, `Offline Mode`, `Kill Switch`, `Reset Demo Data`), kết hợp khung **AI Admin Copilot full dọc bên phải** tự nhận diện ngữ cảnh từng trang và giữ lịch sử xuyên suốt phiên.

## 4. Kịch bản test nhanh
- **Voice / Chat Order**: *"Cho em hai bạc xỉu size M, một ly ít đá, một ly không đá. Thêm một trà đào size L, giảm đường còn 50%. Khách uống tại quán."* -> Tách đúng 3 dòng giỏ hàng, tính chuẩn `115.000đ`.
- **Tư vấn món**: *"Tôi đang bị huyết áp cao, hãy đề xuất giúp tôi món phù hợp"* -> Markdown đầy đủ + thẻ gợi ý kèm nút `+ Chọn`.
- **KDS & Kho BOM**: Hoàn thành pha chế ở `/kds` -> Tự trừ nguyên liệu (g, ml, cái) theo định mức size S/M/L ở `/inventory`.
- **Proactive & Governance (`/governance`)**: Kích hoạt *Hết Đào ngâm* -> Tự khóa món Trà Đào trên POS & Kiosk; duyệt đơn nhập nháp ở Approval Center & xem Audit Log.
