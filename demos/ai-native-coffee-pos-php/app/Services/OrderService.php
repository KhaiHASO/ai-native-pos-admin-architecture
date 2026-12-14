<?php
declare(strict_types=1);

namespace App\Services;

use App\Core\Database;
use App\Core\EventBus;
use App\Models\Customer;
use App\Models\MenuItem;
use App\Models\Order;

final class OrderService
{
    private const SIZE_DELTA = ['S' => -5000, 'M' => 0, 'L' => 5000];
    private const TOPPING_PRICE = 8000;

    /**
     * Authoritative server-side cart calculation.
     * AI NEVER sets prices — only product_id, size, quantity, ice, sugar_percent, toppings.
     */
    public static function calculateCart(
        array $rawItems,
        string $orderType = 'dine_in',
        ?string $customerId = null,
        ?string $promoCode = null
    ): array {
        $calculatedItems = [];
        $warnings = [];
        $subtotal = 0;
        $hasCoffee = false;
        $hasCroissant = false;

        foreach ($rawItems as $raw) {
            $productId = strtoupper((string) ($raw['product_id'] ?? $raw['menu_item_id'] ?? ''));
            $menu = MenuItem::find($productId);
            if (!$menu) {
                $warnings[] = "Không tìm thấy mã món '$productId' trong menu thực tế.";
                continue;
            }
            if (!$menu['available']) {
                $warnings[] = "Món '{$menu['name']}' hiện đang tạm hết nguyên liệu.";
            }

            $qty = max(1, (int) ($raw['quantity'] ?? 1));
            $size = strtoupper((string) ($raw['size'] ?? 'M'));
            if (!isset(self::SIZE_DELTA[$size]) || !$menu['has_sizes']) {
                $size = 'M';
            }

            $sizeDelta = $menu['has_sizes'] ? self::SIZE_DELTA[$size] : 0;
            $toppings = is_array($raw['toppings'] ?? null) ? $raw['toppings'] : [];
            $toppingCost = count($toppings) * self::TOPPING_PRICE;
            $unitPrice = max(0, $menu['price_m_vnd'] + $sizeDelta + $toppingCost);
            $lineTotal = $unitPrice * $qty;
            $subtotal += $lineTotal;

            if ($menu['category'] === 'Cà phê') {
                $hasCoffee = true;
            }
            if ($menu['id'] === 'CROISSANT') {
                $hasCroissant = true;
            }

            $calculatedItems[] = [
                'menu_item_id' => $menu['id'],
                'item_name' => $menu['name'],
                'image_url' => $menu['image_url'],
                'size' => $size,
                'quantity' => $qty,
                'ice' => strtoupper((string) ($raw['ice'] ?? 'NORMAL')),
                'sugar_percent' => max(0, min(100, (int) ($raw['sugar_percent'] ?? 100))),
                'toppings' => $toppings,
                'unit_price_vnd' => $unitPrice,
                'line_total_vnd' => $lineTotal,
                'available' => $menu['available'],
            ];
        }

        // Server-side promotion calculation
        $discount = 0;
        $appliedPromo = null;
        $customer = Customer::find($customerId);

        if ($promoCode === 'COMBO_SANG' || ($hasCoffee && $hasCroissant && $promoCode === null)) {
            if ($hasCoffee && $hasCroissant) {
                $discount = 10000;
                $appliedPromo = 'COMBO_SANG (-10.000đ Cà phê + Croissant)';
            }
        }
        if (($promoCode === 'VIP_10' || ($customer && $customer['tier'] === 'VIP')) && $discount === 0 && $subtotal > 0) {
            if ($customer && $customer['tier'] === 'VIP') {
                $discount = (int) round($subtotal * 0.10);
                $appliedPromo = 'VIP_10 (-10% Thành viên VIP)';
            }
        }
        if ($promoCode === 'HAPPY_14H' && $subtotal > 0) {
            $discount = (int) round($subtotal * 0.15);
            $appliedPromo = 'HAPPY_14H (-15% Happy Hour)';
        }

        $total = max(0, $subtotal - $discount);

        return [
            'order_type' => $orderType === 'takeaway' ? 'takeaway' : 'dine_in',
            'customer' => $customer,
            'items' => $calculatedItems,
            'subtotal_vnd' => $subtotal,
            'discount_vnd' => $discount,
            'applied_promo' => $appliedPromo,
            'total_vnd' => $total,
            'warnings' => $warnings,
        ];
    }

    public static function confirmOrder(array $payload, string $actorId): array
    {
        $rawItems = $payload['items'] ?? [];
        if (empty($rawItems)) {
            throw new \InvalidArgumentException('Giỏ hàng đang trống, không thể tạo đơn.');
        }

        $calc = self::calculateCart(
            $rawItems,
            (string) ($payload['order_type'] ?? 'dine_in'),
            $payload['customer_id'] ?? null,
            $payload['promo_code'] ?? null
        );

        foreach ($calc['items'] as $ci) {
            if (!$ci['available']) {
                throw new \RuntimeException("Món '{$ci['item_name']}' đã hết nguyên liệu.");
            }
        }

        $order = Order::create([
            'order_type' => $calc['order_type'],
            'table_label' => $calc['order_type'] === 'takeaway' ? 'Mang đi' : ($payload['table_label'] ?? 'Bàn 05'),
            'customer_id' => $calc['customer']['id'] ?? null,
            'subtotal_vnd' => $calc['subtotal_vnd'],
            'discount_vnd' => $calc['discount_vnd'],
            'total_vnd' => $calc['total_vnd'],
            'payment_method' => $payload['payment_method'] ?? 'cash',
            'status' => 'confirmed',
            'kds_status' => 'queued',
            'created_by' => $actorId,
            'source' => $payload['source'] ?? 'pos_touch',
            'note' => $payload['note'] ?? $calc['applied_promo'],
        ], $calc['items']);

        // Update customer points & spent if customer attached
        if ($calc['customer']) {
            $pdo = Database::pdo();
            $pointsAdd = (int) floor($calc['total_vnd'] / 10000);
            $pdo->prepare('UPDATE customers SET points = points + ?, total_spent_vnd = total_spent_vnd + ? WHERE id = ?')
                ->execute([$pointsAdd, $calc['total_vnd'], $calc['customer']['id']]);
        }

        // Proactive Event: order.confirmed -> KDS
        EventBus::emit('order.confirmed', 'order-service', [
            'order_id' => $order['id'],
            'order_number' => $order['order_number'],
            'total_vnd' => $order['total_vnd'],
            'items_count' => count($order['items']),
        ]);

        return ['order' => $order, 'calculation' => $calc];
    }
}
