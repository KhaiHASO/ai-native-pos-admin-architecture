<?php
declare(strict_types=1);

namespace App\Services;

use App\Core\Database;
use App\Core\EventBus;
use App\Models\Ingredient;
use App\Models\MenuItem;
use App\Models\Order;

final class InventoryService
{
    private const SIZE_SCALE = ['S' => 0.8, 'M' => 1.0, 'L' => 1.3];

    public static function simulateRecipeConsumption(string $menuItemId, int $cups, string $size = 'M'): array
    {
        $menu = MenuItem::find($menuItemId);
        if (!$menu) {
            return ['error' => 'Không tìm thấy món'];
        }
        $scale = self::SIZE_SCALE[strtoupper($size)] ?? 1.0;
        $recipe = MenuItem::getRecipe($menuItemId);
        $breakdown = [];
        $maxServable = 9999;

        foreach ($recipe as $r) {
            $perCup = round((float) $r['qty_per_m'] * $scale, 2);
            $used = round($perCup * $cups, 2);
            $stock = (float) $r['stock_qty'];
            $remaining = round($stock - $used, 2);
            if ($perCup > 0) {
                $maxServable = min($maxServable, (int) floor($stock / $perCup));
            }
            $breakdown[] = [
                'ingredient_id' => $r['ingredient_id'],
                'name' => $r['ingredient_name'],
                'unit' => $r['unit'],
                'per_cup' => $perCup,
                'used_qty' => $used,
                'current_stock' => $stock,
                'remaining_stock' => $remaining,
                'shortage' => $remaining < 0 ? abs($remaining) : 0,
            ];
        }

        return [
            'menu_item' => $menu,
            'cups' => $cups,
            'size' => strtoupper($size),
            'max_servable_cups' => $maxServable === 9999 ? 0 : $maxServable,
            'breakdown' => $breakdown,
        ];
    }

    public static function deductForOrder(string $orderId): array
    {
        $order = Order::find($orderId);
        if (!$order) {
            return [];
        }

        $deducted = [];
        $lowAlerts = [];
        $outAlerts = [];

        foreach ($order['items'] as $item) {
            $scale = self::SIZE_SCALE[strtoupper($item['size'])] ?? 1.0;
            $recipe = MenuItem::getRecipe($item['menu_item_id']);
            foreach ($recipe as $r) {
                $qtyToDeduct = round((float) $r['qty_per_m'] * $scale * (int) $item['quantity'], 2);
                $current = Ingredient::find($r['ingredient_id']);
                if (!$current) {
                    continue;
                }
                $newStock = max(0.0, round($current['stock_qty'] - $qtyToDeduct, 2));
                Ingredient::adjustStock($current['id'], $newStock);
                $deducted[] = [
                    'ingredient_id' => $current['id'],
                    'name' => $current['name'],
                    'deducted' => $qtyToDeduct,
                    'unit' => $current['unit'],
                    'remaining' => $newStock,
                ];

                if ($newStock <= 0.0) {
                    $outAlerts[] = $current;
                } elseif ($newStock <= $current['min_stock_qty']) {
                    $lowAlerts[] = $current;
                }
            }
        }

        // Sync menu availability & emit Proactive Events
        self::syncMenuAvailability();

        foreach ($outAlerts as $ing) {
            EventBus::emit('inventory.out_of_stock', 'inventory-service', [
                'ingredient_id' => $ing['id'],
                'name' => $ing['name'],
                'stock_qty' => 0,
            ]);
        }
        foreach ($lowAlerts as $ing) {
            EventBus::emit('inventory.low_stock', 'inventory-service', [
                'ingredient_id' => $ing['id'],
                'name' => $ing['name'],
                'stock_qty' => $ing['stock_qty'],
                'min_stock_qty' => $ing['min_stock_qty'],
            ]);
        }

        return $deducted;
    }

    public static function syncMenuAvailability(): array
    {
        $pdo = Database::pdo();
        $menus = MenuItem::all();
        $disabled = [];

        foreach ($menus as $m) {
            $recipe = MenuItem::getRecipe($m['id']);
            $canMake = true;
            foreach ($recipe as $r) {
                if ((float) $r['stock_qty'] < (float) $r['qty_per_m']) {
                    $canMake = false;
                    break;
                }
            }
            if ($m['available'] !== $canMake) {
                MenuItem::setAvailability($m['id'], $canMake);
                if (!$canMake) {
                    $disabled[] = $m['name'];
                }
            }
        }
        return $disabled;
    }

    public static function forecastInventory(): array
    {
        $ingredients = Ingredient::all();
        $forecasts = [];

        foreach ($ingredients as $ing) {
            // Estimate hourly burn rate from historical & active recipe demand (deterministic baseline)
            $hourlyBurn = match ($ing['id']) {
                'ING_CONDENSED_MILK' => 280.0,
                'ING_COFFEE' => 240.0,
                'ING_FRESH_MILK' => 650.0,
                'ING_PEACH' => 210.0,
                'ING_BLACK_TEA' => 750.0,
                'ING_MATCHA' => 35.0,
                'ING_SUGAR' => 300.0,
                'ING_ICE' => 2100.0,
                'ING_CROISSANT' => 2.5,
                default => 1.5,
            };

            $hoursLeft = $hourlyBurn > 0 ? round($ing['stock_qty'] / $hourlyBurn, 1) : 99.0;
            $suggestedOrder = $ing['stock_qty'] <= $ing['min_stock_qty'] || $hoursLeft < 10
                ? round(max($ing['min_stock_qty'] * 2, $hourlyBurn * 24 - $ing['stock_qty']), 0)
                : 0;

            $forecasts[] = [
                'id' => $ing['id'],
                'name' => $ing['name'],
                'unit' => $ing['unit'],
                'stock_qty' => $ing['stock_qty'],
                'min_stock_qty' => $ing['min_stock_qty'],
                'hourly_burn_est' => $hourlyBurn,
                'hours_remaining' => $hoursLeft,
                'risk' => $ing['stock_qty'] <= 0 ? 'out_of_stock' : ($ing['is_low'] || $hoursLeft < 6 ? 'high' : ($hoursLeft < 14 ? 'medium' : 'safe')),
                'suggested_restock_qty' => $suggestedOrder,
                'supplier' => $ing['supplier'],
                'unit_cost_vnd' => $ing['unit_cost_vnd'],
            ];
        }

        return $forecasts;
    }

    public static function createPurchaseDraft(array $items, string $title, string $actorId): array
    {
        $pdo = Database::pdo();
        $resolved = [];
        $totalCost = 0;

        foreach ($items as $it) {
            $ing = Ingredient::find((string) ($it['ingredient_id'] ?? ''));
            if (!$ing) {
                continue;
            }
            $qty = max(1, (float) ($it['quantity'] ?? 100));
            $sub = (int) round($qty * $ing['unit_cost_vnd']);
            $totalCost += $sub;
            $resolved[] = [
                'ingredient_id' => $ing['id'],
                'name' => $ing['name'],
                'unit' => $ing['unit'],
                'quantity' => $qty,
                'unit_cost_vnd' => $ing['unit_cost_vnd'],
                'subtotal_vnd' => $sub,
                'supplier' => $ing['supplier'],
            ];
        }

        $id = 'PO-' . substr((string) round(microtime(true) * 1000), -6);
        $now = date('c');
        $pdo->prepare('INSERT INTO purchase_drafts (id, title, items_json, total_cost_vnd, status, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
            ->execute([$id, $title, json_encode($resolved, JSON_UNESCAPED_UNICODE), $totalCost, 'draft', $actorId, $now]);

        return [
            'id' => $id,
            'title' => $title,
            'items' => $resolved,
            'total_cost_vnd' => $totalCost,
            'status' => 'draft',
            'created_by' => $actorId,
            'created_at' => $now,
        ];
    }

    public static function listPurchaseDrafts(): array
    {
        $rows = Database::pdo()->query('SELECT * FROM purchase_drafts ORDER BY created_at DESC LIMIT 20')->fetchAll();
        return array_map(function ($r) {
            $r['items'] = json_decode((string) $r['items_json'], true) ?: [];
            $r['total_cost_vnd'] = (int) $r['total_cost_vnd'];
            unset($r['items_json']);
            return $r;
        }, $rows);
    }
}
