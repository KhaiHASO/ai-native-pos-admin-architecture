<?php
declare(strict_types=1);

namespace App\Models;

use App\Core\Database;

final class Order
{
    public static function nextOrderNumber(): string
    {
        $pdo = Database::pdo();
        $cnt = (int) $pdo->query('SELECT COUNT(*) FROM orders')->fetchColumn();
        return sprintf('#%03d', 10 + $cnt + 1);
    }

    public static function create(array $orderData, array $items): array
    {
        $pdo = Database::pdo();
        $id = 'ORD-' . substr((string) round(microtime(true) * 1000), -6) . '-' . strtoupper(substr(bin2hex(random_bytes(2)), 0, 2));
        $orderNumber = self::nextOrderNumber();
        $now = date('Y-m-d H:i:s');

        $pdo->prepare('
            INSERT INTO orders (id, order_number, order_type, table_label, customer_id, subtotal_vnd, discount_vnd, total_vnd, payment_method, status, kds_status, created_by, source, note, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ')->execute([
            $id,
            $orderNumber,
            $orderData['order_type'] ?? 'dine_in',
            $orderData['table_label'] ?? 'Bàn 05',
            $orderData['customer_id'] ?? null,
            (int) $orderData['subtotal_vnd'],
            (int) ($orderData['discount_vnd'] ?? 0),
            (int) $orderData['total_vnd'],
            $orderData['payment_method'] ?? 'cash',
            $orderData['status'] ?? 'confirmed',
            $orderData['kds_status'] ?? 'queued',
            $orderData['created_by'] ?? 'cashier_01',
            $orderData['source'] ?? 'pos_touch',
            $orderData['note'] ?? null,
            $now,
            $now,
        ]);

        $oiStmt = $pdo->prepare('
            INSERT INTO order_items (order_id, menu_item_id, item_name, size, quantity, ice, sugar_percent, toppings_json, unit_price_vnd, line_total_vnd)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ');
        foreach ($items as $it) {
            $oiStmt->execute([
                $id,
                $it['menu_item_id'],
                $it['item_name'],
                $it['size'],
                (int) $it['quantity'],
                $it['ice'] ?? 'NORMAL',
                (int) ($it['sugar_percent'] ?? 100),
                json_encode($it['toppings'] ?? [], JSON_UNESCAPED_UNICODE),
                (int) $it['unit_price_vnd'],
                (int) $it['line_total_vnd'],
            ]);
        }

        return self::find($id);
    }

    public static function find(string $id): ?array
    {
        $pdo = Database::pdo();
        $stmt = $pdo->prepare('SELECT * FROM orders WHERE id = ? OR order_number = ?');
        $stmt->execute([$id, $id]);
        $row = $stmt->fetch();
        if (!$row) {
            return null;
        }
        return self::attachItems($row);
    }

    public static function listActiveKds(): array
    {
        $pdo = Database::pdo();
        $rows = $pdo->query("
            SELECT * FROM orders
            WHERE status = 'confirmed' AND kds_status IN ('queued', 'brewing', 'ready')
            ORDER BY created_at ASC
        ")->fetchAll();
        return array_map([self::class, 'attachItems'], $rows);
    }

    public static function listRecent(int $limit = 20): array
    {
        $pdo = Database::pdo();
        $stmt = $pdo->prepare('SELECT * FROM orders ORDER BY created_at DESC LIMIT ?');
        $stmt->execute([$limit]);
        $rows = $stmt->fetchAll();
        return array_map([self::class, 'attachItems'], $rows);
    }

    public static function updateKdsStatus(string $id, string $kdsStatus): ?array
    {
        $pdo = Database::pdo();
        $now = date('Y-m-d H:i:s');
        $orderStatus = $kdsStatus === 'completed' ? 'completed' : 'confirmed';
        $pdo->prepare('UPDATE orders SET kds_status = ?, status = ?, updated_at = ? WHERE id = ?')
            ->execute([$kdsStatus, $orderStatus, $now, $id]);
        return self::find($id);
    }

    private static function attachItems(array $row): array
    {
        $pdo = Database::pdo();
        $stmt = $pdo->prepare('SELECT * FROM order_items WHERE order_id = ?');
        $stmt->execute([$row['id']]);
        $items = $stmt->fetchAll();
        foreach ($items as &$it) {
            $it['quantity'] = (int) $it['quantity'];
            $it['sugar_percent'] = (int) $it['sugar_percent'];
            $it['unit_price_vnd'] = (int) $it['unit_price_vnd'];
            $it['line_total_vnd'] = (int) $it['line_total_vnd'];
            $it['toppings'] = json_decode((string) ($it['toppings_json'] ?? '[]'), true) ?: [];
            unset($it['toppings_json']);
        }
        $row['subtotal_vnd'] = (int) $row['subtotal_vnd'];
        $row['discount_vnd'] = (int) $row['discount_vnd'];
        $row['total_vnd'] = (int) $row['total_vnd'];
        $row['elapsed_minutes'] = max(0, (int) round((time() - strtotime((string) $row['created_at'])) / 60));
        $row['items'] = $items;
        return $row;
    }
}
