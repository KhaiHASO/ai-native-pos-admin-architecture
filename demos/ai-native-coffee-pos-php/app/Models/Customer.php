<?php
declare(strict_types=1);

namespace App\Models;

use App\Core\Database;

final class Customer
{
    public static function all(): array
    {
        $pdo = Database::pdo();
        $rows = $pdo->query('SELECT * FROM customers ORDER BY total_spent_vnd DESC')->fetchAll();
        return array_map([self::class, 'hydrate'], $rows);
    }

    public static function find(?string $id): ?array
    {
        if (!$id) {
            return null;
        }
        $pdo = Database::pdo();
        $stmt = $pdo->prepare('SELECT * FROM customers WHERE id = ?');
        $stmt->execute([$id]);
        $row = $stmt->fetch();
        return $row ? self::hydrate($row) : null;
    }

    private static function hydrate(array $r): array
    {
        $r['points'] = (int) $r['points'];
        $r['total_spent_vnd'] = (int) $r['total_spent_vnd'];
        $r['preferences'] = json_decode((string) ($r['preferences_json'] ?? '[]'), true) ?: [];
        $r['allergies'] = json_decode((string) ($r['allergies_json'] ?? '[]'), true) ?: [];
        unset($r['preferences_json'], $r['allergies_json']);
        return $r;
    }
}
