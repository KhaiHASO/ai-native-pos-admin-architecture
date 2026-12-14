<?php
declare(strict_types=1);

namespace App\Models;

use App\Core\Database;

final class MenuItem
{
    public static function all(bool $onlyAvailable = false): array
    {
        $pdo = Database::pdo();
        $sql = 'SELECT * FROM menu_items';
        if ($onlyAvailable) {
            $sql .= ' WHERE available = 1';
        }
        $sql .= ' ORDER BY category, price_m_vnd ASC';
        $rows = $pdo->query($sql)->fetchAll();
        return array_map([self::class, 'hydrate'], $rows);
    }

    public static function find(string $id): ?array
    {
        $pdo = Database::pdo();
        $stmt = $pdo->prepare('SELECT * FROM menu_items WHERE id = ?');
        $stmt->execute([$id]);
        $row = $stmt->fetch();
        return $row ? self::hydrate($row) : null;
    }

    public static function setAvailability(string $id, bool $available): void
    {
        $pdo = Database::pdo();
        $pdo->prepare('UPDATE menu_items SET available = ? WHERE id = ?')->execute([$available ? 1 : 0, $id]);
    }

    public static function getRecipe(string $menuItemId): array
    {
        $pdo = Database::pdo();
        $stmt = $pdo->prepare('
            SELECT r.ingredient_id, r.qty_per_m, i.name as ingredient_name, i.unit, i.stock_qty, i.min_stock_qty
            FROM recipes r
            JOIN ingredients i ON r.ingredient_id = i.id
            WHERE r.menu_item_id = ?
        ');
        $stmt->execute([$menuItemId]);
        return $stmt->fetchAll();
    }

    private static function hydrate(array $r): array
    {
        $r['price_m_vnd'] = (int) $r['price_m_vnd'];
        $r['cost_vnd'] = (int) $r['cost_vnd'];
        $r['has_sizes'] = (bool) $r['has_sizes'];
        $r['available'] = (bool) $r['available'];
        $r['allergens'] = json_decode((string) ($r['allergens_json'] ?? '[]'), true) ?: [];
        unset($r['allergens_json']);
        return $r;
    }
}
