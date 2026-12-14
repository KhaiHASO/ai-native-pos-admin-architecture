<?php
declare(strict_types=1);

namespace App\AI;

use App\Core\Database;

final class TextToSql
{
    private const SEMANTIC_LAYER = <<<TXT
SQLite Schema - AI-Native Coffee POS:
1. menu_items(id, name, category, price_m_vnd, cost_vnd, has_sizes, taste_tags, available)
2. ingredients(id, name, unit, stock_qty, min_stock_qty, unit_cost_vnd, supplier)
3. recipes(menu_item_id, ingredient_id, qty_per_m)
4. orders(id, order_number, order_type ['dine_in'|'takeaway'], table_label, customer_id, subtotal_vnd, discount_vnd, total_vnd, payment_method, status ['confirmed'|'completed'|'cancelled'], kds_status, source, created_at)
5. order_items(order_id, menu_item_id, item_name, size, quantity, ice, sugar_percent, unit_price_vnd, line_total_vnd)
6. customers(id, name, phone, tier ['VIP'|'Member'], points, total_spent_vnd)

Business Rules:
- Doanh thu thực tính đơn status != 'cancelled'.
- Hôm nay: substr(created_at, 1, 10) = date('now', 'localtime').
- Lợi nhuận gộp món = price_m_vnd - cost_vnd.
TXT;

    public static function validateReadOnly(string $sql): string
    {
        $clean = trim(rtrim(trim($sql), ';'));
        if ($clean === '') {
            throw new \InvalidArgumentException('Câu SQL rỗng');
        }
        if (str_contains($clean, ';')) {
            throw new \InvalidArgumentException('Chỉ cho phép 1 câu SELECT duy nhất');
        }
        if (!preg_match('/^(SELECT|WITH)\b/i', $clean)) {
            throw new \InvalidArgumentException('Text-to-SQL chỉ cho phép câu lệnh SELECT/WITH');
        }
        if (preg_match('/\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|REPLACE|PRAGMA|ATTACH|DETACH|VACUUM)\b/i', $clean)) {
            throw new \InvalidArgumentException('Từ khóa SQL bị chặn bởi lớp bảo mật chỉ đọc');
        }
        if (!preg_match('/\bLIMIT\s+\d+/i', $clean)) {
            $clean .= ' LIMIT 50';
        }
        return $clean;
    }

    public static function query(string $question): array
    {
        $llm = DeepSeekClient::chat([
            'response_format' => 'json_object',
            'temperature' => 0.1,
            'messages' => [
                [
                    'role' => 'system',
                    'content' => "Bạn là AI Data Query (Text-to-SQL) cho hệ thống POS Quán Cà Phê SQLite.\n" . self::SEMANTIC_LAYER . "\nTrả về JSON: {\"sql\": \"SELECT ...\", \"explanation\": \"Giải thích ngắn\"}",
                ],
                ['role' => 'user', 'content' => $question],
            ],
        ]);

        if ($llm['mode'] === 'offline_fallback') {
            $sql = "SELECT item_name, SUM(quantity) as so_ly, SUM(line_total_vnd) as doanh_thu_vnd FROM order_items oi JOIN orders o ON oi.order_id = o.id WHERE o.status != 'cancelled' GROUP BY item_name ORDER BY doanh_thu_vnd DESC LIMIT 50";
            $explanation = 'Thống kê doanh thu theo từng món (Offline SQL fallback).';
        } else {
            $parsed = json_decode($llm['content'], true) ?: [];
            $sql = self::validateReadOnly((string) ($parsed['sql'] ?? ''));
            $explanation = (string) ($parsed['explanation'] ?? 'Truy vấn thành công.');
        }

        $safeSql = self::validateReadOnly($sql);
        $rows = Database::pdo()->query($safeSql)->fetchAll();

        return [
            'question' => $question,
            'sql' => $safeSql,
            'explanation' => $explanation,
            'columns' => !empty($rows) ? array_keys($rows[0]) : [],
            'rows' => $rows,
        ];
    }
}
