<?php
declare(strict_types=1);

namespace App\Models;

use App\Core\Database;

final class Ingredient
{
    public static function all(): array
    {
        $pdo = Database::pdo();
        $rows = $pdo->query('SELECT * FROM ingredients ORDER BY (stock_qty <= min_stock_qty) DESC, name ASC')->fetchAll();
        return array_map(function ($r) {
            $r['stock_qty'] = (float) $r['stock_qty'];
            $r['min_stock_qty'] = (float) $r['min_stock_qty'];
            $r['unit_cost_vnd'] = (float) $r['unit_cost_vnd'];
            $r['is_low'] = $r['stock_qty'] <= $r['min_stock_qty'];
            return $r;
        }, $rows);
    }

    public static function find(string $id): ?array
    {
        $pdo = Database::pdo();
        $stmt = $pdo->prepare('SELECT * FROM ingredients WHERE id = ?');
        $stmt->execute([$id]);
        $r = $stmt->fetch();
        if (!$r) {
            return null;
        }
        $r['stock_qty'] = (float) $r['stock_qty'];
        $r['min_stock_qty'] = (float) $r['min_stock_qty'];
        $r['unit_cost_vnd'] = (float) $r['unit_cost_vnd'];
        return $r;
    }

    public static function findLowStock(): array
    {
        return array_values(array_filter(self::all(), fn ($i) => $i['stock_qty'] <= $i['min_stock_qty']));
    }

    public static function adjustStock(string $id, float $newQty): ?array
    {
        $pdo = Database::pdo();
        $safe = max(0.0, round($newQty, 2));
        $pdo->prepare('UPDATE ingredients SET stock_qty = ?, updated_at = ? WHERE id = ?')
            ->execute([$safe, date('c'), $id]);
        return self::find($id);
    }
}
