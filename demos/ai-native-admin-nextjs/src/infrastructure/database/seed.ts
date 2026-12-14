import { getDb } from './db';

function hoursAgo(h: number): string {
  return new Date(Date.now() - h * 3600 * 1000).toISOString();
}

function daysAgo(d: number): string {
  return new Date(Date.now() - d * 86400 * 1000).toISOString();
}

export function ensureSeeded(): void {
  const db = getDb();
  const countRow = db.prepare('SELECT COUNT(*) as cnt FROM products').get() as { cnt: number };
  if (countRow.cnt > 0) {
    return;
  }
  seedAll();
}

export function resetDatabase(): void {
  const db = getDb();
  db.exec(`
    DELETE FROM order_items;
    DELETE FROM orders;
    DELETE FROM products;
    DELETE FROM customers;
    DELETE FROM users;
    DELETE FROM knowledge_docs;
    DELETE FROM ai_tasks;
    DELETE FROM ai_approvals;
    DELETE FROM ai_audit_logs;
    DELETE FROM ai_workflow_runs;
    DELETE FROM ai_workflows;
    DELETE FROM ai_memories;
    DELETE FROM system_events;
    DELETE FROM ai_alerts;
    DELETE FROM app_settings;
  `);
  seedAll();
}

function seedAll(): void {
  const db = getDb();
  const now = new Date().toISOString();

  // 1. Settings
  const insertSetting = db.prepare('INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)');
  insertSetting.run('policy_mode', 'balanced');
  insertSetting.run('active_model', process.env.DEEPSEEK_MODEL || 'deepseek-flash');
  insertSetting.run('kill_switch', 'false');
  insertSetting.run('mock_mode', 'false');
  insertSetting.run('proactive_auto_run', 'true');

  // 2. Demo Users (4 RBAC Roles)
  const insertUser = db.prepare(`
    INSERT INTO users (id, name, email, role, tenant_id, permissions_json, description)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  insertUser.run(
    'admin_01',
    'Nguyễn Minh Quân (Super Admin)',
    'quan.admin@posmart.vn',
    'super_admin',
    'org_posmart',
    JSON.stringify(['*']),
    'Toàn quyền điều hành POSMart, có quyền duyệt giao dịch rủi ro cao, hủy đơn và rollback.'
  );
  insertUser.run(
    'ops_01',
    'Trần Thảo Vy (Ops Manager)',
    'vy.ops@posmart.vn',
    'ops_manager',
    'org_posmart',
    JSON.stringify([
      'orders.read',
      'orders.update',
      'products.read',
      'products.update',
      'customers.read',
      'reports.read',
      'knowledge.read',
      'notifications.internal',
      'workflows.write',
    ]),
    'Quản lý vận hành kho & đơn hàng. Không có quyền hủy đơn giá trị lớn hoặc gửi thông báo hàng loạt không duyệt.'
  );
  insertUser.run(
    'sales_01',
    'Lê Hoàng Nam (Sales Staff)',
    'nam.sales@posmart.vn',
    'sales_staff',
    'org_posmart',
    JSON.stringify([
      'orders.read',
      'products.read',
      'customers.read',
      'reports.read',
      'knowledge.read',
      'notifications.internal',
    ]),
    'Nhân viên kinh doanh máy POS. Chỉ được đọc dữ liệu, truy vấn báo cáo, tạo nháp nhập hàng.'
  );
  insertUser.run(
    'viewer_01',
    'Phạm Thu Hà (Auditor / Viewer)',
    'ha.viewer@posmart.vn',
    'viewer',
    'org_posmart',
    JSON.stringify(['orders.read', 'products.read', 'reports.read', 'knowledge.read']),
    'Tài khoản chỉ đọc dùng để kiểm tra phân quyền RBAC từ chối các thao tác ghi/sửa.'
  );

  // 3. POS Products (12 realistic POS hardware & software SKUs)
  const insertProduct = db.prepare(`
    INSERT INTO products (id, sku, name, category, brand, price_vnd, cost_vnd, stock, min_stock, sold_30d, warranty_months, image_url, description, status, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const products = [
    ['P001', 'POS-SUNMI-T2S', 'Máy POS Sunmi T2s 2 Màn Hình', 'Máy POS Để Bàn', 'Sunmi', 12900000, 9800000, 2, 8, 24, 24, '/images/pos-terminal.svg', 'Màn hình chính 15.6 inch + màn phụ khách hàng, tích hợp máy in nhiệt 80mm.', 'active'],
    ['P002', 'POS-SUNMI-V2P', 'Máy POS Cầm Tay Sunmi V2 Pro', 'Máy POS Cầm Tay', 'Sunmi', 4850000, 3600000, 18, 10, 41, 12, '/images/pos-handheld.svg', 'POS cầm tay Android tích hợp máy in bill 58mm và quét mã vạch 1D/2D.', 'active'],
    ['P003', 'POS-IMIN-D4P', 'Máy POS iMin D4 Pro (Core i3/Android)', 'Máy POS Để Bàn', 'iMin', 11500000, 8900000, 14, 6, 19, 24, '/images/pos-terminal.svg', 'Hiệu năng cao cho chuỗi siêu thị & nhà hàng, cắt giấy tự động.', 'active'],
    ['P004', 'POS-IMIN-SWAN1', 'Máy POS iMin Swan 1 Màn Hình Kép', 'Máy POS Để Bàn', 'iMin', 8900000, 6700000, 9, 5, 16, 18, '/images/pos-terminal.svg', 'Thiết kế siêu mỏng, màn hình 15.6 inch FHD sắc nét.', 'active'],
    ['P005', 'PRT-XP-N160II', 'Máy In Bill Nhiệt Xprinter XP-N160II (LAN/USB)', 'Máy In Hóa Đơn', 'Xprinter', 1450000, 980000, 0, 15, 68, 12, '/images/pos-printer.svg', 'Tốc độ in 160mm/s, cổng kết nối LAN + USB tiện lợi cho bếp và thu ngân.', 'active'],
    ['P006', 'PRT-XP-Q260', 'Máy In Hóa Đơn Xprinter XP-Q260 Tốc Độ Cao', 'Máy In Hóa Đơn', 'Xprinter', 2150000, 1520000, 22, 10, 33, 12, '/images/pos-printer.svg', 'Hỗ trợ USB + LAN + RS232, tốc độ 260mm/s bền bỉ.', 'active'],
    ['P007', 'SCN-ZEBRA-DS2208', 'Máy Quét Mã Vạch 2D Zebra DS2208', 'Máy Quét Mã Vạch', 'Zebra', 2490000, 1850000, 3, 10, 29, 24, '/images/pos-scanner.svg', 'Đọc nhanh mã QR, CCCD, mã vạch trên màn hình điện thoại.', 'active'],
    ['P008', 'SCN-HONEY-1470G', 'Máy Quét Mã Vạch Honeywell Voyager 1470g', 'Máy Quét Mã Vạch', 'Honeywell', 2790000, 2050000, 15, 8, 17, 24, '/images/pos-scanner.svg', 'Quét mã vạch 1D/2D bị mờ hoặc trầy xước cực nhạy.', 'active'],
    ['P009', 'DRW-JJ330', 'Ngăn Kéo Đựng Tiền Thu Ngân JJ-330 (5 Ngăn)', 'Phụ Kiện POS', 'JJTech', 950000, 610000, 28, 12, 37, 12, '/images/pos-accessory.svg', 'Kết nối RJ11 tự động mở khi in bill, thép sơn tĩnh điện.', 'active'],
    ['P010', 'SUP-K80-50', 'Thùng 50 Cuộn Giấy In Nhiệt K80x80mm', 'Vật Tư Tiêu Hao', 'POSMart', 680000, 430000, 45, 20, 95, 0, '/images/pos-printer.svg', 'Giấy in nhiệt chất lượng cao, bảo vệ đầu in, không bụi.', 'active'],
    ['P011', 'ACC-STAND-ALU', 'Chân Đế Xoay Hợp Kim Cho Máy POS & Tablet', 'Phụ Kiện POS', 'POSMart', 790000, 450000, 12, 8, 21, 12, '/images/pos-accessory.svg', 'Xoay 360 độ linh hoạt cho quầy thu ngân hiện đại.', 'active'],
    ['P012', 'SW-CLOUD-PRO-1Y', 'Gói Phần Mềm POS Cloud Pro (1 Năm / Chi Nhánh)', 'Phần Mềm POS', 'POSMart', 3600000, 600000, 999, 50, 52, 12, '/images/pos-terminal.svg', 'Quản lý bán hàng, kho, hóa đơn điện tử & báo cáo đa chi nhánh.', 'active'],
  ] as const;

  for (const p of products) {
    insertProduct.run(...p, now);
  }

  // 4. Customers
  const insertCustomer = db.prepare(`
    INSERT INTO customers (id, name, business_type, tier, phone, city, total_spent_vnd, orders_count, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const customers = [
    ['C001', 'Chuỗi Cà Phê Mộc Sài Gòn', 'F&B Chain', 'VIP', '0901234567', 'TP.HCM', 142500000, 11, daysAgo(120)],
    ['C002', 'Hệ Thống Siêu Thị MartPlus', 'Retail Chain', 'Enterprise', '0908889911', 'Hà Nội', 268000000, 18, daysAgo(210)],
    ['C003', 'Nhà Hàng Phở 24H Gourmet', 'Restaurant', 'VIP', '0912345678', 'TP.HCM', 74200000, 6, daysAgo(90)],
    ['C004', 'Trà Sữa Mây & Bakery', 'Cafe & Bakery', 'SMB', '0933445566', 'Đà Nẵng', 24600000, 3, daysAgo(45)],
    ['C005', 'Nhà Thuốc An Khang Thịnh', 'Pharmacy', 'Enterprise', '0988112233', 'Bình Dương', 96400000, 8, daysAgo(160)],
    ['C006', 'Cửa Hàng Tiện Lợi Mini24', 'Minimart', 'SMB', '0977554433', 'Cần Thơ', 18900000, 2, daysAgo(30)],
    ['C007', 'Bistro La Vie Quận 1', 'Restaurant', 'VIP', '0905678123', 'TP.HCM', 58700000, 5, daysAgo(75)],
    ['C008', 'Shop Thời Trang UrbanWear', 'Fashion Retail', 'SMB', '0919876543', 'Hà Nội', 15800000, 2, daysAgo(20)],
  ] as const;

  for (const c of customers) {
    insertCustomer.run(...c);
  }

  // 5. Orders + Items (16 orders, including 4 overdue > 48h!)
  const insertOrder = db.prepare(`
    INSERT INTO orders (id, order_code, customer_id, status, total_vnd, payment_method, payment_status, shipping_address, note, created_at, due_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertOrderItem = db.prepare(`
    INSERT INTO order_items (id, order_id, product_id, quantity, unit_price_vnd)
    VALUES (?, ?, ?, ?, ?)
  `);

  interface SeedOrder {
    id: string;
    code: string;
    customerId: string;
    status: string;
    paymentMethod: string;
    paymentStatus: string;
    address: string;
    note: string;
    createdAt: string;
    dueAt: string;
    items: Array<{ productId: string; qty: number; price: number }>;
  }

  const orders: SeedOrder[] = [
    // 4 OVERDUE ORDERS (> 48h old & still pending/processing)
    {
      id: 'O001',
      code: 'POS-2026-1001',
      customerId: 'C001',
      status: 'pending',
      paymentMethod: 'Chuyển khoản',
      paymentStatus: 'paid',
      address: '124 Nguyễn Huệ, Q.1, TP.HCM',
      note: 'Khách VIP cần lắp gấp cho chi nhánh mới, thiếu máy in XP-N160II',
      createdAt: hoursAgo(86),
      dueAt: hoursAgo(62),
      items: [
        { productId: 'P001', qty: 2, price: 12900000 },
        { productId: 'P005', qty: 2, price: 1450000 },
      ],
    },
    {
      id: 'O002',
      code: 'POS-2026-1002',
      customerId: 'C002',
      status: 'processing',
      paymentMethod: 'Công nợ 30 ngày',
      paymentStatus: 'paid',
      address: '88 Láng Hạ, Đống Đa, Hà Nội',
      note: 'Đơn triển khai 3 quầy thu ngân MartPlus - chờ máy quét Zebra',
      createdAt: hoursAgo(74),
      dueAt: hoursAgo(50),
      items: [
        { productId: 'P003', qty: 3, price: 11500000 },
        { productId: 'P007', qty: 3, price: 2490000 },
        { productId: 'P009', qty: 3, price: 950000 },
      ],
    },
    {
      id: 'O003',
      code: 'POS-2026-1003',
      customerId: 'C003',
      status: 'pending',
      paymentMethod: 'COD',
      paymentStatus: 'unpaid',
      address: '45 Phan Xích Long, Phú Nhuận, TP.HCM',
      note: 'Chưa xác nhận lịch kỹ thuật viên cài đặt phần mềm',
      createdAt: hoursAgo(96),
      dueAt: hoursAgo(72),
      items: [
        { productId: 'P004', qty: 1, price: 8900000 },
        { productId: 'P012', qty: 1, price: 3600000 },
      ],
    },
    {
      id: 'O004',
      code: 'POS-2026-1004',
      customerId: 'C005',
      status: 'processing',
      paymentMethod: 'Chuyển khoản',
      paymentStatus: 'paid',
      address: '19 Đại lộ Bình Dương, Thủ Dầu Một',
      note: 'Đang chờ đóng gói bổ sung cuộn giấy K80',
      createdAt: hoursAgo(65),
      dueAt: hoursAgo(52),
      items: [
        { productId: 'P002', qty: 2, price: 4850000 },
        { productId: 'P010', qty: 4, price: 680000 },
      ],
    },
    // Recent active orders
    {
      id: 'O005',
      code: 'POS-2026-1005',
      customerId: 'C007',
      status: 'shipping',
      paymentMethod: 'Chuyển khoản',
      paymentStatus: 'paid',
      address: '12 Lê Lợi, Q.1, TP.HCM',
      note: 'Đang giao hỏa tốc nội thành',
      createdAt: hoursAgo(18),
      dueAt: hoursAgo(-6),
      items: [
        { productId: 'P002', qty: 3, price: 4850000 },
        { productId: 'P006', qty: 2, price: 2150000 },
      ],
    },
    {
      id: 'O006',
      code: 'POS-2026-1006',
      customerId: 'C004',
      status: 'pending',
      paymentMethod: 'COD',
      paymentStatus: 'unpaid',
      address: '210 Trần Phú, Hải Châu, Đà Nẵng',
      note: 'Mới đặt hôm nay',
      createdAt: hoursAgo(6),
      dueAt: hoursAgo(-18),
      items: [
        { productId: 'P004', qty: 1, price: 8900000 },
        { productId: 'P009', qty: 1, price: 950000 },
      ],
    },
    // Completed orders across last 30 days
    {
      id: 'O007',
      code: 'POS-2026-0991',
      customerId: 'C002',
      status: 'completed',
      paymentMethod: 'Chuyển khoản',
      paymentStatus: 'paid',
      address: '88 Láng Hạ, Hà Nội',
      note: 'Đã nghiệm thu',
      createdAt: daysAgo(2),
      dueAt: daysAgo(1),
      items: [
        { productId: 'P001', qty: 4, price: 12900000 },
        { productId: 'P012', qty: 4, price: 3600000 },
      ],
    },
    {
      id: 'O008',
      code: 'POS-2026-0992',
      customerId: 'C001',
      status: 'completed',
      paymentMethod: 'Chuyển khoản',
      paymentStatus: 'paid',
      address: '124 Nguyễn Huệ, TP.HCM',
      note: 'Bàn giao đủ thiết bị',
      createdAt: daysAgo(4),
      dueAt: daysAgo(3),
      items: [
        { productId: 'P003', qty: 2, price: 11500000 },
        { productId: 'P006', qty: 2, price: 2150000 },
      ],
    },
    {
      id: 'O009',
      code: 'POS-2026-0993',
      customerId: 'C005',
      status: 'completed',
      paymentMethod: 'Chuyển khoản',
      paymentStatus: 'paid',
      address: '19 Đại lộ Bình Dương',
      note: 'Lắp đặt chuỗi nhà thuốc',
      createdAt: daysAgo(6),
      dueAt: daysAgo(5),
      items: [
        { productId: 'P008', qty: 5, price: 2790000 },
        { productId: 'P006', qty: 5, price: 2150000 },
      ],
    },
    {
      id: 'O010',
      code: 'POS-2026-0994',
      customerId: 'C006',
      status: 'cancelled',
      paymentMethod: 'COD',
      paymentStatus: 'refunded',
      address: '77 Mậu Thân, Cần Thơ',
      note: 'Khách đổi sang gói POS để bàn thay vì cầm tay',
      createdAt: daysAgo(7),
      dueAt: daysAgo(6),
      items: [{ productId: 'P002', qty: 2, price: 4850000 }],
    },
    {
      id: 'O011',
      code: 'POS-2026-0995',
      customerId: 'C003',
      status: 'completed',
      paymentMethod: 'Chuyển khoản',
      paymentStatus: 'paid',
      address: '45 Phan Xích Long, TP.HCM',
      note: 'Hoàn tất nhanh',
      createdAt: daysAgo(9),
      dueAt: daysAgo(8),
      items: [
        { productId: 'P001', qty: 2, price: 12900000 },
        { productId: 'P010', qty: 10, price: 680000 },
      ],
    },
    {
      id: 'O012',
      code: 'POS-2026-0996',
      customerId: 'C008',
      status: 'completed',
      paymentMethod: 'VNPay',
      paymentStatus: 'paid',
      address: '55 Bà Triệu, Hà Nội',
      note: 'Đã giao',
      createdAt: daysAgo(12),
      dueAt: daysAgo(11),
      items: [
        { productId: 'P004', qty: 1, price: 8900000 },
        { productId: 'P007', qty: 1, price: 2490000 },
        { productId: 'P009', qty: 1, price: 950000 },
      ],
    },
    {
      id: 'O013',
      code: 'POS-2026-0997',
      customerId: 'C007',
      status: 'completed',
      paymentMethod: 'Chuyển khoản',
      paymentStatus: 'paid',
      address: '12 Lê Lợi, TP.HCM',
      note: 'Triển khai bar & bếp',
      createdAt: daysAgo(15),
      dueAt: daysAgo(14),
      items: [
        { productId: 'P003', qty: 2, price: 11500000 },
        { productId: 'P011', qty: 2, price: 790000 },
      ],
    },
    {
      id: 'O014',
      code: 'POS-2026-0998',
      customerId: 'C001',
      status: 'completed',
      paymentMethod: 'Chuyển khoản',
      paymentStatus: 'paid',
      address: '124 Nguyễn Huệ, TP.HCM',
      note: 'Gia hạn phần mềm 10 chi nhánh',
      createdAt: daysAgo(19),
      dueAt: daysAgo(18),
      items: [{ productId: 'P012', qty: 10, price: 3600000 }],
    },
    {
      id: 'O015',
      code: 'POS-2026-0999',
      customerId: 'C002',
      status: 'cancelled',
      paymentMethod: 'Công nợ',
      paymentStatus: 'refunded',
      address: '88 Láng Hạ, Hà Nội',
      note: 'Tạo nhầm mã đơn trùng',
      createdAt: daysAgo(22),
      dueAt: daysAgo(21),
      items: [{ productId: 'P006', qty: 3, price: 2150000 }],
    },
    {
      id: 'O016',
      code: 'POS-2026-1000',
      customerId: 'C004',
      status: 'completed',
      paymentMethod: 'Chuyển khoản',
      paymentStatus: 'paid',
      address: '210 Trần Phú, Đà Nẵng',
      note: 'Khách hài lòng',
      createdAt: daysAgo(25),
      dueAt: daysAgo(24),
      items: [
        { productId: 'P002', qty: 2, price: 4850000 },
        { productId: 'P010', qty: 5, price: 680000 },
      ],
    },
  ];

  let itemIdx = 1;
  for (const ord of orders) {
    const total = ord.items.reduce((acc, it) => acc + it.qty * it.price, 0);
    insertOrder.run(
      ord.id,
      ord.code,
      ord.customerId,
      ord.status,
      total,
      ord.paymentMethod,
      ord.paymentStatus,
      ord.address,
      ord.note,
      ord.createdAt,
      ord.dueAt,
      ord.createdAt
    );
    for (const it of ord.items) {
      insertOrderItem.run(`OI-${itemIdx++}`, ord.id, it.productId, it.qty, it.price);
    }
  }

  // 6. Knowledge Docs (5 POS policies for RAG Hybrid Search)
  const insertDoc = db.prepare(`
    INSERT INTO knowledge_docs (id, title, category, content, created_at)
    VALUES (?, ?, ?, ?, ?)
  `);
  const docs = [
    [
      'DOC-001',
      'Chính sách bảo hành & đổi trả thiết bị POS',
      'Bảo hành',
      `Tất cả máy POS để bàn Sunmi T2s, iMin D4 Pro được bảo hành chính hãng 24 tháng tại trung tâm bảo hành POSMart (TP.HCM, Hà Nội, Đà Nẵng). Máy POS cầm tay Sunmi V2 Pro, máy in hóa đơn Xprinter và ngăn kéo đựng tiền bảo hành 12 tháng. Máy quét mã vạch Zebra và Honeywell bảo hành 24 tháng.
Chính sách 1 đổi 1 trong 30 ngày đầu nếu phát sinh lỗi phần cứng từ nhà sản xuất (mất nguồn, lỗi màn hình cảm ứng, lỗi đầu in nhiệt). Không bảo hành trong trường hợp rơi vỡ, vào nước hoặc sử dụng nguồn điện không đúng chuẩn.
Đối với khách hàng VIP và Enterprise, POSMart cung cấp máy POS dự phòng miễn phí trong thời gian chờ sửa chữa để không gián đoạn bán hàng.`,
    ],
    [
      'DOC-002',
      'Quy trình xử lý đơn hàng quá hạn trên 48 giờ',
      'Vận hành',
      `Đơn hàng được tính là quá hạn khi ở trạng thái 'pending' hoặc 'processing' quá 48 giờ kể từ thời điểm tạo đơn hoặc vượt quá thời hạn giao cam kết (due_at).
Bước 1: Kiểm tra nguyên nhân trễ (thiếu hàng tồn kho như máy in XP-N160II, chờ kỹ thuật viên cài đặt, hoặc chưa xác nhận thanh toán).
Bước 2: Ưu tiên xử lý các đơn của khách hàng VIP và Enterprise trước. Nếu thiếu phụ kiện nhỏ có thể tách giao trước máy POS chính.
Bước 3: Nếu trễ trên 48 giờ, nhân viên vận hành gửi thông báo xin lỗi kèm mã giảm 5% cho đơn vật tư K80 tiếp theo. Việc gửi thông báo hàng loạt cho khách hàng bên ngoài bắt buộc phải qua AI Approval Center phê duyệt.`,
    ],
    [
      'DOC-003',
      'Chính sách chiết khấu đại lý & khách hàng VIP / Enterprise',
      'Kinh doanh',
      `Phân hạng khách hàng tại POSMart:
- SMB: Doanh số tích lũy dưới 50 triệu VNĐ. Chiết khấu tiêu chuẩn 0%.
- VIP: Doanh số từ 50 triệu đến dưới 150 triệu VNĐ. Giảm 5% phần cứng POS, giảm 10% giấy in nhiệt K80 và miễn phí lắp đặt nội thành.
- Enterprise: Doanh số từ 150 triệu VNĐ trở lên hoặc chuỗi từ 5 chi nhánh. Giảm 8% toàn bộ máy POS để bàn, hỗ trợ công nợ 30 ngày và SLA kỹ thuật 4 giờ.`,
    ],
    [
      'DOC-004',
      'Quy chuẩn tồn kho an toàn & nhập hàng thiết bị POS',
      'Kho vận',
      `Mỗi SKU thiết bị POS có ngưỡng tồn kho tối thiểu (min_stock). Khi stock <= min_stock hoặc stock = 0, hệ thống phát sự kiện 'inventory.low_stock'.
Quy tắc nhập hàng đề xuất: Số lượng nhập đề xuất = (sold_30d * 1.2) - stock hiện tại, làm tròn lên bội số 5.
Ví dụ: Sunmi T2s bán 24 máy/30 ngày, tồn 2 máy -> cần nhập khoảng 25–30 máy. Xprinter XP-N160II bán chạy nhất (68 máy/30 ngày) đang hết hàng (stock = 0) cần ưu tiên nhập khẩn cấp 80 máy.`,
    ],
    [
      'DOC-005',
      'Chính sách quản trị AI & phân quyền thực thi (AI Governance)',
      'Bảo mật',
      `AI-Native Admin tuân thủ nguyên tắc: AI quyết định kế hoạch, nhưng Tool Gateway và RBAC kiểm soát quyền thực thi.
- Các tool chỉ đọc (read) được tự động chạy tùy theo quyền của role.
- Các tool thay đổi trạng thái vừa (cập nhật tồn kho, đổi trạng thái đơn) cho phép tự chạy ở chế độ Cân bằng, nhưng buộc phê duyệt ở chế độ An toàn.
- Các tool rủi ro cao (hủy đơn hàng, gửi thông báo hàng loạt ra khách hàng) luôn yêu cầu phê duyệt của con người (Human-in-the-loop) và hỗ trợ Hoàn tác (Rollback).
- Các hành động sửa chính sách bảo mật hoặc SQL ghi/xóa đều bị chặn tuyệt đối ở tầng Policy Engine.`,
    ],
  ] as const;

  for (const d of docs) {
    insertDoc.run(...d, now);
  }

  // 7. Starter AI Workflows
  const insertWf = db.prepare(`
    INSERT INTO ai_workflows (id, name, description, trigger_type, trigger_config_json, nodes_json, enabled, created_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertWf.run(
    'WF-001',
    'Kiểm tra đơn POS quá hạn mỗi sáng 08:00',
    'Mỗi ngày lúc 8 giờ sáng, truy vấn toàn bộ đơn hàng quá hạn > 48 giờ. Nếu có đơn trễ thì gửi cảnh báo cho bộ phận vận hành và ghi log.',
    'schedule',
    JSON.stringify({ cron: '0 8 * * *', label: '08:00 mỗi ngày' }),
    JSON.stringify([
      { id: 'n1', type: 'trigger', label: 'Trigger: 08:00 mỗi ngày', config: { cron: '0 8 * * *' }, next: 'n2' },
      {
        id: 'n2',
        type: 'tool_call',
        label: 'Truy vấn đơn hàng quá hạn > 48h',
        config: { tool: 'orders.find_overdue', args: { overdue_hours: 48 } },
        next: 'n3',
      },
      {
        id: 'n3',
        type: 'rule_condition',
        label: 'Có đơn quá hạn > 48h?',
        config: { field: 'count', operator: '>', value: 0 },
        next_true: 'n4',
        next_false: 'n6',
      },
      {
        id: 'n4',
        type: 'ai_analyze',
        label: 'AI phân tích nguyên nhân trễ & ưu tiên VIP',
        config: { prompt: 'Tóm tắt ngắn gọn các đơn hàng quá hạn và đề xuất thứ tự xử lý ưu tiên khách VIP.' },
        next: 'n5',
      },
      {
        id: 'n5',
        type: 'notify',
        label: 'Gửi thông báo bộ phận vận hành',
        config: { channel: 'ops-team', title: 'Cảnh báo đơn POS quá hạn > 48h' },
        next: 'n6',
      },
      { id: 'n6', type: 'end', label: 'Kết thúc & Ghi Audit Log', config: {} },
    ]),
    1,
    'admin_01',
    now
  );

  insertWf.run(
    'WF-002',
    'Phản ứng tự động khi tồn kho POS xuống thấp',
    'Khi nhận sự kiện inventory.low_stock, kiểm tra toàn bộ SKU dưới ngưỡng và tạo bản nháp phiếu nhập hàng.',
    'event',
    JSON.stringify({ event_type: 'inventory.low_stock' }),
    JSON.stringify([
      { id: 'n1', type: 'trigger', label: 'Event: inventory.low_stock', config: { event_type: 'inventory.low_stock' }, next: 'n2' },
      {
        id: 'n2',
        type: 'tool_call',
        label: 'Quét danh sách sản phẩm tồn kho thấp',
        config: { tool: 'products.find_low_stock', args: {} },
        next: 'n3',
      },
      {
        id: 'n3',
        type: 'rule_condition',
        label: 'Số SKU thiếu hàng > 0?',
        config: { field: 'count', operator: '>', value: 0 },
        next_true: 'n4',
        next_false: 'n5',
      },
      {
        id: 'n4',
        type: 'notify',
        label: 'Cảnh báo bộ phận Mua hàng POS',
        config: { channel: 'procurement', title: 'Phát hiện thiết bị POS sắp hết hàng' },
        next: 'n5',
      },
      { id: 'n5', type: 'end', label: 'Hoàn tất quy trình', config: {} },
    ]),
    1,
    'admin_01',
    now
  );

  insertWf.run(
    'WF-003',
    'Tổng hợp báo cáo doanh thu cuối tuần',
    'Thống kê doanh thu bán máy POS 7 ngày gần nhất và gửi báo cáo tổng quan cho ban giám đốc.',
    'schedule',
    JSON.stringify({ cron: '0 18 * * 0', label: '18:00 Chủ nhật hàng tuần' }),
    JSON.stringify([
      { id: 'n1', type: 'trigger', label: 'Trigger: 18:00 Chủ nhật', config: { cron: '0 18 * * 0' }, next: 'n2' },
      {
        id: 'n2',
        type: 'tool_call',
        label: 'Tổng hợp doanh thu 30 ngày',
        config: { tool: 'reports.revenue_summary', args: { days: 30 } },
        next: 'n3',
      },
      {
        id: 'n3',
        type: 'ai_analyze',
        label: 'AI viết nhận xét tăng trưởng máy POS',
        config: { prompt: 'Đánh giá doanh thu, nhóm máy POS bán chạy và tỷ lệ hủy đơn.' },
        next: 'n4',
      },
      { id: 'n4', type: 'end', label: 'Lưu báo cáo', config: {} },
    ]),
    1,
    'admin_01',
    now
  );

  // 8. Persistent Memories
  const insertMemory = db.prepare(`
    INSERT INTO ai_memories (id, user_id, key, content, category, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  insertMemory.run(
    'MEM-001',
    'admin_01',
    'currency_and_locale',
    'Luôn trả lời bằng Tiếng Việt rõ ràng, định dạng tiền tệ VNĐ (ví dụ 12.900.000 đ).',
    'preference',
    now
  );
  insertMemory.run(
    'MEM-002',
    'admin_01',
    'vip_priority',
    'Khi phân tích đơn hàng quá hạn, luôn ưu tiên khách hàng hạng Enterprise và VIP (như MartPlus, Cà Phê Mộc, Phở 24H) lên đầu.',
    'business_rule',
    now
  );
  insertMemory.run(
    'MEM-003',
    'admin_01',
    'approval_safety',
    'Không bao giờ gửi thông báo hàng loạt hoặc hủy đơn nếu chưa có phê duyệt từ Approval Center.',
    'governance',
    now
  );

  // 9. Initial Proactive Event & Alert so Overview looks alive immediately
  db.prepare(`
    INSERT INTO system_events (id, event_type, source, payload_json, processed, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    'EVT-INIT-01',
    'inventory.low_stock',
    'inventory-service',
    JSON.stringify({ product_id: 'P005', sku: 'PRT-XP-N160II', current_stock: 0, threshold: 15 }),
    1,
    hoursAgo(2)
  );

  db.prepare(`
    INSERT INTO ai_alerts (id, event_id, severity, title, analysis, recommended_action, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'ALT-INIT-01',
    'EVT-INIT-01',
    'critical',
    'Máy in bill Xprinter XP-N160II đã hết hàng (Stock = 0) & 2 SKU sắp hết',
    'Phát hiện Xprinter XP-N160II hết hàng hoàn toàn khiến đơn POS-2026-1001 của khách VIP Cà Phê Mộc bị kẹt > 48h. Ngoài ra Sunmi T2s (còn 2) và Zebra DS2208 (còn 3) đều dưới ngưỡng an toàn.',
    'Đề xuất tạo phiếu nhập khẩn cấp 80 máy XP-N160II, 25 máy Sunmi T2s và 25 máy quét Zebra DS2208.',
    'open',
    hoursAgo(2)
  );
}
