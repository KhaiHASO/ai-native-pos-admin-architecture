<?php
declare(strict_types=1);

namespace App\Services;

use App\Core\EventBus;
use App\Models\MenuItem;
use App\Models\Order;

final class BaristaService
{
    public static function getKdsBoard(): array
    {
        $orders = Order::listActiveKds();
        $espressoCount = 0;
        $teaCount = 0;
        $delayedOrders = [];

        foreach ($orders as &$ord) {
            $ord['is_priority'] = $ord['elapsed_minutes'] >= 5 || $ord['order_type'] === 'takeaway';
            if ($ord['elapsed_minutes'] >= 5) {
                $delayedOrders[] = $ord['order_number'];
            }
            foreach ($ord['items'] as &$it) {
                $it['recipe'] = MenuItem::getRecipe($it['menu_item_id']);
                if (in_array($it['menu_item_id'], ['CA_PHE_DEN', 'CA_PHE_SUA', 'BAC_XIU', 'LATTE'], true)) {
                    $espressoCount += $it['quantity'];
                } elseif (in_array($it['menu_item_id'], ['TRA_DAO', 'MATCHA_LATTE', 'TRA_SUA_OOLONG'], true)) {
                    $teaCount += $it['quantity'];
                }
            }
        }

        $tips = [];
        if (!empty($delayedOrders)) {
            $tips[] = 'Ưu tiên làm ngay đơn ' . implode(', ', $delayedOrders) . ' vì đã chờ >= 5 phút.';
        }
        if ($espressoCount >= 2) {
            $tips[] = "Gom batch chiết xuất $espressoCount shot Espresso/Phin cùng lượt cho các đơn đang chờ để tiết kiệm ~45% thời gian máy.";
        }
        if ($teaCount >= 2) {
            $tips[] = "Chuẩn bị sẵn $teaCount phần cốt trà & đá trong 1 lượt lắc bình.";
        }
        if (empty($tips)) {
            $tips[] = 'Hàng đợi ổn định — pha chế theo thứ tự FIFO.';
        }

        return [
            'orders' => $orders,
            'summary' => [
                'total_active' => count($orders),
                'delayed_count' => count($delayedOrders),
                'espresso_cups' => $espressoCount,
                'tea_cups' => $teaCount,
            ],
            'batch_tips' => $tips,
        ];
    }

    public static function advanceOrder(string $orderId, string $nextKdsStatus): array
    {
        $allowed = ['queued', 'brewing', 'ready', 'completed'];
        if (!in_array($nextKdsStatus, $allowed, true)) {
            throw new \InvalidArgumentException('Trạng thái KDS không hợp lệ');
        }

        $order = Order::updateKdsStatus($orderId, $nextKdsStatus);
        if (!$order) {
            throw new \RuntimeException("Không tìm thấy đơn $orderId");
        }

        $deducted = [];
        if ($nextKdsStatus === 'completed') {
            $deducted = InventoryService::deductForOrder($order['id']);
            EventBus::emit('drink.brewed', 'barista-kds', [
                'order_id' => $order['id'],
                'order_number' => $order['order_number'],
                'deducted_ingredients' => count($deducted),
            ]);
        }

        return ['order' => $order, 'deducted_ingredients' => $deducted];
    }
}
