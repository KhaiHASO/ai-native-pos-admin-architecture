<?php
declare(strict_types=1);

namespace App\Core;

use PDO;

final class Database
{
    private static ?PDO $pdo = null;

    public static function pdo(): PDO
    {
        if (self::$pdo === null) {
            $storageDir = dirname(__DIR__, 2) . '/storage';
            if (!is_dir($storageDir)) {
                mkdir($storageDir, 0775, true);
            }
            $dbPath = $storageDir . '/coffee_pos.sqlite';
            $pdo = new PDO('sqlite:' . $dbPath, null, null, [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            ]);
            $pdo->exec('PRAGMA journal_mode = WAL;');
            $pdo->exec('PRAGMA foreign_keys = ON;');
            $pdo->exec('PRAGMA busy_timeout = 5000;');
            self::$pdo = $pdo;
            self::initializeSchema($pdo);
            self::ensureSeeded($pdo);
        }
        return self::$pdo;
    }

    private static function initializeSchema(PDO $pdo): void
    {
        $pdo->exec("
            CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                role TEXT NOT NULL,
                permissions_json TEXT NOT NULL,
                description TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS menu_items (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                category TEXT NOT NULL,
                price_m_vnd INTEGER NOT NULL,
                cost_vnd INTEGER NOT NULL,
                has_sizes INTEGER NOT NULL DEFAULT 1,
                taste_tags TEXT NOT NULL,
                allergens_json TEXT NOT NULL DEFAULT '[]',
                image_url TEXT NOT NULL,
                available INTEGER NOT NULL DEFAULT 1,
                description TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS ingredients (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                unit TEXT NOT NULL,
                stock_qty REAL NOT NULL,
                min_stock_qty REAL NOT NULL,
                unit_cost_vnd REAL NOT NULL,
                supplier TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS recipes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                menu_item_id TEXT NOT NULL,
                ingredient_id TEXT NOT NULL,
                qty_per_m REAL NOT NULL,
                FOREIGN KEY (menu_item_id) REFERENCES menu_items(id) ON DELETE CASCADE,
                FOREIGN KEY (ingredient_id) REFERENCES ingredients(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS customers (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                phone TEXT NOT NULL,
                tier TEXT NOT NULL,
                points INTEGER NOT NULL DEFAULT 0,
                total_spent_vnd INTEGER NOT NULL DEFAULT 0,
                preferences_json TEXT NOT NULL DEFAULT '[]',
                allergies_json TEXT NOT NULL DEFAULT '[]'
            );

            CREATE TABLE IF NOT EXISTS promotions (
                id TEXT PRIMARY KEY,
                code TEXT NOT NULL,
                title TEXT NOT NULL,
                discount_type TEXT NOT NULL,
                discount_value INTEGER NOT NULL,
                rule_summary TEXT NOT NULL,
                active INTEGER NOT NULL DEFAULT 1
            );

            CREATE TABLE IF NOT EXISTS orders (
                id TEXT PRIMARY KEY,
                order_number TEXT NOT NULL,
                order_type TEXT NOT NULL,
                table_label TEXT,
                customer_id TEXT,
                subtotal_vnd INTEGER NOT NULL,
                discount_vnd INTEGER NOT NULL DEFAULT 0,
                total_vnd INTEGER NOT NULL,
                payment_method TEXT NOT NULL,
                status TEXT NOT NULL,
                kds_status TEXT NOT NULL,
                created_by TEXT NOT NULL,
                source TEXT NOT NULL DEFAULT 'pos_touch',
                note TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS order_items (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                order_id TEXT NOT NULL,
                menu_item_id TEXT NOT NULL,
                item_name TEXT NOT NULL,
                size TEXT NOT NULL,
                quantity INTEGER NOT NULL,
                ice TEXT NOT NULL DEFAULT 'NORMAL',
                sugar_percent INTEGER NOT NULL DEFAULT 100,
                toppings_json TEXT NOT NULL DEFAULT '[]',
                unit_price_vnd INTEGER NOT NULL,
                line_total_vnd INTEGER NOT NULL,
                FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS purchase_drafts (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                items_json TEXT NOT NULL,
                total_cost_vnd INTEGER NOT NULL,
                status TEXT NOT NULL DEFAULT 'draft',
                created_by TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS ai_approvals (
                id TEXT PRIMARY KEY,
                tool_name TEXT NOT NULL,
                arguments_json TEXT NOT NULL,
                actor_id TEXT NOT NULL,
                reason TEXT NOT NULL,
                risk_level TEXT NOT NULL,
                before_json TEXT,
                after_json TEXT,
                status TEXT NOT NULL DEFAULT 'pending',
                decided_by TEXT,
                decided_at TEXT,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS ai_audit_logs (
                id TEXT PRIMARY KEY,
                actor_id TEXT NOT NULL,
                source TEXT NOT NULL,
                tool_name TEXT NOT NULL,
                arguments_json TEXT NOT NULL,
                policy_decision TEXT NOT NULL,
                risk_level TEXT NOT NULL,
                result_summary TEXT,
                duration_ms INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS system_events (
                id TEXT PRIMARY KEY,
                event_type TEXT NOT NULL,
                source TEXT NOT NULL,
                payload_json TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS ai_alerts (
                id TEXT PRIMARY KEY,
                event_id TEXT,
                severity TEXT NOT NULL,
                title TEXT NOT NULL,
                analysis TEXT NOT NULL,
                recommended_action TEXT,
                status TEXT NOT NULL DEFAULT 'open',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS ai_workflows (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                trigger_type TEXT NOT NULL,
                condition_label TEXT NOT NULL,
                action_label TEXT NOT NULL,
                enabled INTEGER NOT NULL DEFAULT 1,
                last_run_at TEXT
            );

            CREATE TABLE IF NOT EXISTS app_settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );
        ");
    }

    public static function ensureSeeded(PDO $pdo): void
    {
        $cnt = (int) $pdo->query('SELECT COUNT(*) FROM menu_items')->fetchColumn();
        if ($cnt > 0) {
            return;
        }
        self::seedAll($pdo);
    }

    public static function resetDatabase(): void
    {
        $pdo = self::pdo();
        $pdo->exec("
            DELETE FROM order_items;
            DELETE FROM orders;
            DELETE FROM recipes;
            DELETE FROM menu_items;
            DELETE FROM ingredients;
            DELETE FROM customers;
            DELETE FROM promotions;
            DELETE FROM purchase_drafts;
            DELETE FROM ai_approvals;
            DELETE FROM ai_audit_logs;
            DELETE FROM system_events;
            DELETE FROM ai_alerts;
            DELETE FROM ai_workflows;
            DELETE FROM users;
            DELETE FROM app_settings;
        ");
        self::seedAll($pdo);
    }

    private static function seedAll(PDO $pdo): void
    {
        $now = date('c');

        // 1. Settings
        $st = $pdo->prepare('INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)');
        $st->execute(['policy_mode', 'balanced']);
        $st->execute(['active_model', Env::get('DEEPSEEK_MODEL', 'deepseek-flash')]);
        $st->execute(['kill_switch', 'false']);
        $st->execute(['ai_offline_mode', 'false']);

        // 2. RBAC Users
        $uStmt = $pdo->prepare('INSERT INTO users (id, name, role, permissions_json, description) VALUES (?, ?, ?, ?, ?)');
        $uStmt->execute(['owner_01', 'Minh Anh (Chủ quán)', 'owner', json_encode(['*']), 'Toàn quyền quản trị, duyệt đơn nhập hàng, báo cáo tài chính.']);
        $uStmt->execute(['cashier_01', 'Lan Chi (Thu ngân)', 'cashier', json_encode(['menu.read', 'order.create', 'order.confirm', 'customer.read', 'promo.read']), 'Nhận order giọng nói/cảm ứng, tư vấn menu, thanh toán.']);
        $uStmt->execute(['barista_01', 'Hoàng Tuấn (Barista)', 'barista', json_encode(['menu.read', 'kds.read', 'kds.update', 'inventory.read']), 'Xem hàng đợi KDS, pha chế và trừ định mức kho.']);
        $uStmt->execute(['kiosk_01', 'Khách tự gọi món (Kiosk)', 'kiosk_guest', json_encode(['menu.read', 'order.create', 'promo.read']), 'Quyền hạn chế cho khách tự order trên Kiosk, bị chặn xem báo cáo & nhập kho.']);

        // 3. Menu Items (12 authentic Vietnamese cafe items with real photos)
        $mStmt = $pdo->prepare('
            INSERT INTO menu_items (id, name, category, price_m_vnd, cost_vnd, has_sizes, taste_tags, allergens_json, image_url, available, description)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
        ');
        $menu = [
            ['CA_PHE_DEN', 'Cà phê đen đá', 'Cà phê', 25000, 7500, 1, 'đắng đậm, nguyên chất, ít ngọt, tỉnh táo, truyền thống', '["caffeine"]', '/assets/images/menu/ca-phe-den.jpg', 'Cà phê Robusta rang mộc Cầu Đất đậm đà, thơm nồng hậu vị.'],
            ['CA_PHE_SUA', 'Cà phê sữa đá', 'Cà phê', 30000, 10500, 1, 'đậm vừa, có sữa, ngọt béo, truyền thống, phin', '["caffeine","dairy"]', '/assets/images/menu/ca-phe-sua.jpg', 'Cà phê phin pha chậm kết hợp sữa đặc Ông Thọ ngọt béo cân bằng.'],
            ['BAC_XIU', 'Bạc xỉu', 'Cà phê', 35000, 11800, 1, 'ít đắng, nhiều sữa, ngọt dịu, nhẹ nhàng, dễ uống', '["caffeine","dairy"]', '/assets/images/menu/bac-xiu.jpg', 'Vị sữa tươi Dalatmilk & sữa đặc nổi bật, cà phê nhẹ thơm êm ái.'],
            ['LATTE', 'Latte nóng / đá', 'Cà phê', 42000, 14500, 1, 'ít đắng, có sữa, béo mịn, espresso, hậu vị nhẹ', '["caffeine","dairy"]', '/assets/images/menu/latte.jpg', 'Espresso Arabica hòa quyện cùng sữa tươi đánh bọt microfoam mịn màng.'],
            ['CA_PHE_TRUNG', 'Cà phê Trứng Hà Nội', 'Cà phê', 45000, 16000, 1, 'kem trứng, béo ngậy, đặc sản, ngọt thanh, cà phê phin', '["caffeine","egg","dairy"]', '/assets/images/menu/ca-phe-trung.jpg', 'Cà phê phin đậm phủ lớp kem trứng đánh bông mịn thơm lừng chuẩn phố cổ.'],
            ['COLD_BREW_CAM', 'Cold Brew Cam Sả', 'Cà phê', 48000, 16500, 1, 'thanh mát, trái cây, ít đắng, sảng khoái, không sữa', '["caffeine"]', '/assets/images/menu/cold-brew-cam.jpg', 'Cà phê Arabica ủ lạnh 16 tiếng hòa quyện cam vàng tươi và sả thơm.'],
            ['TRA_DAO', 'Trà đào cam sả', 'Trà trái cây', 40000, 13000, 1, 'trái cây, chua ngọt, thanh mát, không sữa, giải nhiệt', '[]', '/assets/images/menu/tra-dao.jpg', 'Trà đen Bảo Lộc ủ thơm dịu kết hợp đào miếng Kronos giòn ngọt và sả.'],
            ['TRA_VAI', 'Trà vải hoa hồng', 'Trà trái cây', 42000, 13500, 1, 'trái cây, thanh ngọt, không sữa, thơm hoa hồng, giải nhiệt', '[]', '/assets/images/menu/tra-vai.jpg', 'Trà Oolong hương hoa hồng ướp lạnh cùng trái vải thiều Lục Ngạn mọng nước.'],
            ['MATCHA_LATTE', 'Matcha Latte Uji', 'Trà sữa', 45000, 17000, 1, 'trà xanh nhật, béo sữa, ít caffeine, thơm ngậy', '["dairy"]', '/assets/images/menu/matcha-latte.jpg', 'Bột Matcha Uji Marukyu nguyên chất đánh mịn cùng sữa tươi thanh trùng.'],
            ['TRA_SUA_OOLONG', 'Trà sữa Oolong trân châu', 'Trà sữa', 42000, 14000, 1, 'trà sữa, béo thơm, rang nhẹ, trân châu', '["dairy"]', '/assets/images/menu/tra-sua-oolong.jpg', 'Trà Oolong nướng đậm hương kết hợp sữa béo và trân châu trắng giòn dai.'],
            ['CROISSANT', 'Croissant bơ Pháp', 'Bánh', 29000, 11000, 0, 'bánh ngọt, bơ pháp, giòn rụm, ăn sáng, hợp cà phê', '["gluten","dairy"]', '/assets/images/menu/croissant.jpg', 'Bánh sừng bò bơ Pháp nướng mới mỗi sáng, vỏ giòn ngàn lớp thơm bơ.'],
            ['TIRAMISU', 'Bánh Tiramisu Ý', 'Bánh', 39000, 15500, 0, 'bánh ngọt, cacao, mềm mịn, tráng miệng', '["gluten","dairy","egg"]', '/assets/images/menu/tiramisu.jpg', 'Bánh lạnh vị cà phê espresso, phô mai mascarpone và cacao Ý béo mịn.'],
        ];
        foreach ($menu as $m) {
            $mStmt->execute($m);
        }

        // 4. Ingredients (12 raw materials with real Vietnamese B2B suppliers)
        $iStmt = $pdo->prepare('INSERT INTO ingredients (id, name, unit, stock_qty, min_stock_qty, unit_cost_vnd, supplier, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
        $ingredients = [
            ['ING_COFFEE', 'Cà phê Cầu Đất rang mộc', 'g', 3200, 1200, 260, 'Nông Trại Cầu Đất (Đà Lạt)', $now],
            ['ING_CONDENSED_MILK', 'Sữa đặc Ông Thọ', 'ml', 1400, 1500, 55, 'Vinamilk B2B', $now],
            ['ING_FRESH_MILK', 'Sữa tươi thanh trùng Dalatmilk', 'ml', 4800, 2000, 38, 'Dalatmilk Official', $now],
            ['ING_EGG_CREAM', 'Lòng đỏ trứng & Kem béo pha chế', 'ml', 950, 400, 85, 'Ba Huân & Richs', $now],
            ['ING_BLACK_TEA', 'Cốt trà đen & Oolong Bảo Lộc', 'ml', 6500, 2000, 18, 'Trà Tâm Châu Bảo Lộc', $now],
            ['ING_PEACH', 'Đào ngâm Kronos & Syrup đào', 'g', 1100, 1000, 120, 'Kronos Greece Import', $now],
            ['ING_LYCHEE', 'Vải thiều ngâm Lục Ngạn', 'g', 1400, 600, 95, 'Thực Phẩm Á Châu', $now],
            ['ING_MATCHA', 'Bột Matcha Uji Marukyu Nhật', 'g', 520, 300, 1400, 'Uji Matcha Japan', $now],
            ['ING_SUGAR', 'Đường mía lỏng Biên Hòa', 'ml', 5000, 1500, 15, 'Biên Hòa Sugar', $now],
            ['ING_ICE', 'Đá viên tinh khiết', 'g', 22000, 8000, 2, 'Đá Sạch Sài Gòn', $now],
            ['ING_CROISSANT', 'Bánh Croissant bơ Pháp', 'cái', 18, 8, 11000, 'Lò Bánh Artisan Bakery', $now],
            ['ING_TIRAMISU', 'Bánh Tiramisu Ý', 'phần', 12, 5, 15500, 'Lò Bánh Artisan Bakery', $now],
        ];
        foreach ($ingredients as $ing) {
            $iStmt->execute($ing);
        }

        // 5. BOM Recipes (qty per M cup)
        $rStmt = $pdo->prepare('INSERT INTO recipes (menu_item_id, ingredient_id, qty_per_m) VALUES (?, ?, ?)');
        $recipes = [
            ['CA_PHE_DEN', 'ING_COFFEE', 22],
            ['CA_PHE_DEN', 'ING_SUGAR', 15],
            ['CA_PHE_DEN', 'ING_ICE', 160],
            ['CA_PHE_SUA', 'ING_COFFEE', 20],
            ['CA_PHE_SUA', 'ING_CONDENSED_MILK', 30],
            ['CA_PHE_SUA', 'ING_ICE', 160],
            ['BAC_XIU', 'ING_COFFEE', 12],
            ['BAC_XIU', 'ING_CONDENSED_MILK', 35],
            ['BAC_XIU', 'ING_FRESH_MILK', 90],
            ['BAC_XIU', 'ING_ICE', 150],
            ['LATTE', 'ING_COFFEE', 18],
            ['LATTE', 'ING_FRESH_MILK', 160],
            ['LATTE', 'ING_ICE', 120],
            ['CA_PHE_TRUNG', 'ING_COFFEE', 22],
            ['CA_PHE_TRUNG', 'ING_CONDENSED_MILK', 20],
            ['CA_PHE_TRUNG', 'ING_EGG_CREAM', 55],
            ['COLD_BREW_CAM', 'ING_COFFEE', 24],
            ['COLD_BREW_CAM', 'ING_SUGAR', 20],
            ['COLD_BREW_CAM', 'ING_ICE', 160],
            ['TRA_DAO', 'ING_BLACK_TEA', 150],
            ['TRA_DAO', 'ING_PEACH', 55],
            ['TRA_DAO', 'ING_SUGAR', 25],
            ['TRA_DAO', 'ING_ICE', 160],
            ['TRA_VAI', 'ING_BLACK_TEA', 150],
            ['TRA_VAI', 'ING_LYCHEE', 55],
            ['TRA_VAI', 'ING_SUGAR', 20],
            ['TRA_VAI', 'ING_ICE', 160],
            ['MATCHA_LATTE', 'ING_MATCHA', 6],
            ['MATCHA_LATTE', 'ING_FRESH_MILK', 160],
            ['MATCHA_LATTE', 'ING_SUGAR', 20],
            ['MATCHA_LATTE', 'ING_ICE', 140],
            ['TRA_SUA_OOLONG', 'ING_BLACK_TEA', 140],
            ['TRA_SUA_OOLONG', 'ING_FRESH_MILK', 80],
            ['TRA_SUA_OOLONG', 'ING_CONDENSED_MILK', 20],
            ['TRA_SUA_OOLONG', 'ING_ICE', 150],
            ['CROISSANT', 'ING_CROISSANT', 1],
            ['TIRAMISU', 'ING_TIRAMISU', 1],
        ];
        foreach ($recipes as $rec) {
            $rStmt->execute($rec);
        }

        // 6. Customers (Persistent Memory preferences & allergies)
        $cStmt = $pdo->prepare('INSERT INTO customers (id, name, phone, tier, points, total_spent_vnd, preferences_json, allergies_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
        $cStmt->execute(['CUST_01', 'Nguyễn Thảo Nhi', '0901234001', 'VIP', 340, 2850000, json_encode(['Thường uống Bạc xỉu ít đá', 'Giảm đường 50%']), json_encode([])]);
        $cStmt->execute(['CUST_02', 'Trần Quốc Bảo', '0908882002', 'VIP', 280, 2120000, json_encode(['Uống Cà phê đen không đường', 'Thích thêm Croissant buổi sáng']), json_encode(['lactose'])]);
        $cStmt->execute(['CUST_03', 'Lê Minh Khang', '0912333003', 'Member', 95, 680000, json_encode(['Thích Trà đào size L']), json_encode([])]);
        $cStmt->execute(['CUST_04', 'Phạm Ngọc Ánh', '0933444004', 'Member', 60, 420000, json_encode(['Tránh caffeine sau 15h']), json_encode(['egg'])]);

        // 7. Promotions
        $pStmt = $pdo->prepare('INSERT INTO promotions (id, code, title, discount_type, discount_value, rule_summary, active) VALUES (?, ?, ?, ?, ?, ?, 1)');
        $pStmt->execute(['PROMO_COMBO', 'COMBO_SANG', 'Combo Cà phê + Croissant', 'fixed', 10000, 'Giảm ngay 10.000đ khi mua kèm bánh Croissant và đồ uống cà phê']);
        $pStmt->execute(['PROMO_VIP10', 'VIP_10', 'Ưu đãi Thành viên VIP -10%', 'percent', 10, 'Giảm 10% tổng hóa đơn cho khách hàng hạng VIP']);
        $pStmt->execute(['PROMO_HAPPY', 'HAPPY_14H', 'Happy Hour Trà Trái Cây -15%', 'percent', 15, 'Giảm 15% khung giờ 14:00 - 16:00 mỗi ngày']);

        // 8. Historical Orders (Yesterday + Today) + 3 Active KDS Orders (#024, #025, #026)
        $oStmt = $pdo->prepare('
            INSERT INTO orders (id, order_number, order_type, table_label, customer_id, subtotal_vnd, discount_vnd, total_vnd, payment_method, status, kds_status, created_by, source, note, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ');
        $oiStmt = $pdo->prepare('
            INSERT INTO order_items (order_id, menu_item_id, item_name, size, quantity, ice, sugar_percent, toppings_json, unit_price_vnd, line_total_vnd)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ');

        $yesterday = date('Y-m-d', strtotime('-1 day'));
        $today = date('Y-m-d');

        $historical = [
            // Yesterday completed (8 orders)
            ['ORD-Y01', '#010', 'dine_in', 'Bàn 02', 'CUST_01', 'cash', 'completed', 'done', "$yesterday 08:15:00", [['BAC_XIU', 'Bạc xỉu', 'M', 2, 'LESS', 100, 35000], ['CROISSANT', 'Croissant', 'M', 1, 'NONE', 100, 29000]]],
            ['ORD-Y02', '#011', 'takeaway', 'Mang đi', 'CUST_02', 'qr_vnpay', 'completed', 'done', "$yesterday 08:40:00", [['CA_PHE_DEN', 'Cà phê đen', 'L', 2, 'NORMAL', 0, 30000]]],
            ['ORD-Y03', '#012', 'dine_in', 'Bàn 04', null, 'momo', 'completed', 'done', "$yesterday 09:30:00", [['CA_PHE_SUA', 'Cà phê sữa', 'M', 3, 'NORMAL', 100, 30000], ['LATTE', 'Latte', 'M', 1, 'NORMAL', 100, 42000]]],
            ['ORD-Y04', '#013', 'dine_in', 'Bàn 01', 'CUST_03', 'cash', 'completed', 'done', "$yesterday 11:10:00", [['TRA_DAO', 'Trà đào', 'L', 2, 'NORMAL', 70, 45000]]],
            ['ORD-Y05', '#014', 'takeaway', 'Mang đi', null, 'qr_vnpay', 'completed', 'done', "$yesterday 14:20:00", [['MATCHA_LATTE', 'Matcha Latte', 'M', 2, 'LESS', 50, 45000], ['TRA_SUA_OOLONG', 'Trà sữa Oolong', 'L', 1, 'NORMAL', 70, 47000]]],
            ['ORD-Y06', '#015', 'dine_in', 'Bàn 06', null, 'card', 'completed', 'done', "$yesterday 15:05:00", [['COLD_BREW_CAM', 'Cold Brew Cam Sả', 'M', 2, 'NORMAL', 100, 48000], ['TIRAMISU', 'Bánh Tiramisu', 'M', 2, 'NONE', 100, 39000]]],
            ['ORD-Y07', '#016', 'dine_in', 'Bàn 03', null, 'cash', 'completed', 'done', "$yesterday 16:30:00", [['CA_PHE_SUA', 'Cà phê sữa', 'M', 4, 'NORMAL', 100, 30000]]],
            ['ORD-Y08', '#017', 'takeaway', 'Mang đi', null, 'cash', 'cancelled', 'done', "$yesterday 17:15:00", [['BAC_XIU', 'Bạc xỉu', 'M', 1, 'NORMAL', 100, 35000]]],

            // Today completed + 3 anomalous cancellations for Fraud Detection demo
            ['ORD-T01', '#018', 'dine_in', 'Bàn 01', 'CUST_01', 'qr_vnpay', 'completed', 'done', "$today 07:35:00", [['BAC_XIU', 'Bạc xỉu', 'M', 2, 'LESS', 50, 35000], ['CROISSANT', 'Croissant', 'M', 2, 'NONE', 100, 29000]]],
            ['ORD-T02', '#019', 'takeaway', 'Mang đi', 'CUST_02', 'cash', 'completed', 'done', "$today 08:25:00", [['CA_PHE_DEN', 'Cà phê đen', 'M', 3, 'NORMAL', 0, 25000]]],
            ['ORD-T03', '#020', 'dine_in', 'Bàn 03', null, 'momo', 'completed', 'done', "$today 09:10:00", [['LATTE', 'Latte', 'M', 2, 'NORMAL', 100, 42000], ['CA_PHE_SUA', 'Cà phê sữa', 'L', 2, 'NORMAL', 100, 35000]]],
            ['ORD-T04', '#021', 'takeaway', 'Mang đi', null, 'cash', 'cancelled', 'done', "$today 09:45:00", [['CA_PHE_SUA', 'Cà phê sữa', 'M', 2, 'NORMAL', 100, 30000]]],
            ['ORD-T05', '#022', 'dine_in', 'Bàn 02', null, 'cash', 'cancelled', 'done', "$today 10:15:00", [['TRA_DAO', 'Trà đào', 'L', 2, 'NORMAL', 100, 45000]]],
            ['ORD-T06', '#023', 'takeaway', 'Mang đi', null, 'cash', 'cancelled', 'done', "$today 10:50:00", [['MATCHA_LATTE', 'Matcha Latte', 'M', 1, 'NORMAL', 100, 45000]]],
        ];

        foreach ($historical as $ord) {
            [$id, $num, $type, $tbl, $cid, $pay, $status, $kds, $ts, $items] = $ord;
            $sub = array_sum(array_map(fn ($it) => $it[3] * $it[6], $items));
            $oStmt->execute([$id, $num, $type, $tbl, $cid, $sub, 0, $sub, $pay, $status, $kds, 'cashier_01', 'pos_touch', $status === 'cancelled' ? 'Hủy đơn bất thường sau thu tiền mặt' : null, $ts, $ts]);
            foreach ($items as $it) {
                $oiStmt->execute([$id, $it[0], $it[1], $it[2], $it[3], $it[4], $it[5], '[]', $it[6], $it[3] * $it[6]]);
            }
        }

        // Active KDS Queue (#024, #025, #026 matching Section 8)
        $kds24Time = date('Y-m-d H:i:s', time() - 3 * 60);
        $kds25Time = date('Y-m-d H:i:s', time() - 6 * 60);
        $kds26Time = date('Y-m-d H:i:s', time() - 1 * 60);

        $activeKds = [
            ['ORD-K024', '#024', 'dine_in', 'Bàn 05', 'CUST_01', 'qr_vnpay', 'confirmed', 'brewing', $kds24Time, 'Ít đá · 50% đường', [['BAC_XIU', 'Bạc xỉu', 'M', 1, 'LESS', 100, 35000], ['TRA_DAO', 'Trà đào', 'L', 1, 'NORMAL', 50, 45000]]],
            ['ORD-K025', '#025', 'takeaway', 'Mang đi', null, 'cash', 'confirmed', 'queued', $kds25Time, 'Ưu tiên khách chờ mang đi', [['CA_PHE_SUA', 'Cà phê sữa', 'M', 2, 'NORMAL', 100, 30000], ['CA_PHE_DEN', 'Cà phê đen', 'M', 1, 'NORMAL', 100, 25000]]],
            ['ORD-K026', '#026', 'dine_in', 'Bàn 08', 'CUST_03', 'momo', 'confirmed', 'queued', $kds26Time, 'Khách ngồi tầng 2', [['MATCHA_LATTE', 'Matcha Latte', 'M', 1, 'NORMAL', 100, 45000], ['TRA_DAO', 'Trà đào', 'M', 1, 'NORMAL', 100, 40000]]],
        ];

        foreach ($activeKds as $ord) {
            [$id, $num, $type, $tbl, $cid, $pay, $status, $kds, $ts, $note, $items] = $ord;
            $sub = array_sum(array_map(fn ($it) => $it[3] * $it[6], $items));
            $oStmt->execute([$id, $num, $type, $tbl, $cid, $sub, 0, $sub, $pay, $status, $kds, 'cashier_01', 'ai_voice', $note, $ts, $ts]);
            foreach ($items as $it) {
                $oiStmt->execute([$id, $it[0], $it[1], $it[2], $it[3], $it[4], $it[5], '[]', $it[6], $it[3] * $it[6]]);
            }
        }

        // 9. Workflows (Section 13 Proactive Rules)
        $wStmt = $pdo->prepare('INSERT INTO ai_workflows (id, name, trigger_type, condition_label, action_label, enabled) VALUES (?, ?, ?, ?, ?, 1)');
        $wStmt->execute(['WF_KDS', 'Chuyển đơn xác nhận sang KDS', 'order.confirmed', 'Món hợp lệ & còn nguyên liệu', 'Đẩy sang KDS Barista & xếp hàng đợi']);
        $wStmt->execute(['WF_BOM', 'Trừ nguyên liệu tự động sau pha chế', 'drink.brewed', 'Hoàn thành pha ly trên KDS', 'Tính BOM theo size & trừ kho nguyên liệu']);
        $wStmt->execute(['WF_LOW_STOCK', 'Cảnh báo & Nháp đơn nhập nguyên liệu', 'inventory.low_stock', 'Tồn kho <= Ngưỡng tối thiểu', 'Tạo cảnh báo + Nháp PO chờ chủ quán duyệt']);
        $wStmt->execute(['WF_OUT_STOCK', 'Tự động khóa món hết nguyên liệu', 'inventory.out_of_stock', 'Nguyên liệu chính = 0', 'Vô hiệu hóa bán món liên quan trên POS & Kiosk']);
        $wStmt->execute(['WF_FRAUD', 'Phát hiện hủy đơn bất thường', 'orders.cancel_spike', 'Số đơn hủy trong ngày >= 3', 'Cảnh báo rủi ro thất thoát cho Chủ quán']);

        // 10. Initial Alert (Sữa đặc below min threshold 1400 < 1500)
        $pdo->prepare('INSERT INTO ai_alerts (id, event_id, severity, title, analysis, recommended_action, status, created_at) VALUES (?, NULL, ?, ?, ?, ?, ?, ?)')
            ->execute([
                'ALT-INIT-01',
                'warning',
                'Sữa đặc có đường sắp chạm ngưỡng an toàn (1.400ml / min 1.500ml)',
                'Lượng bán Bạc xỉu & Cà phê sữa buổi sáng tăng cao khiến Sữa đặc giảm dưới ngưỡng 1.500ml. Nếu tiếp tục tốc độ hiện tại sẽ thiếu trước khung giờ cao điểm 14h–16h.',
                'Bấm "AI Dự báo & Tạo đơn nhập nháp" tại trang Kho BOM để chuẩn bị nhập thêm 10.000ml.',
                'open',
                $now,
            ]);
    }
}
