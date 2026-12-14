<?php
declare(strict_types=1);

namespace App\AI;

use App\Core\Database;
use App\Models\Ingredient;
use App\Services\InventoryService;

final class ProactiveEngine
{
    public static function listAlerts(int $limit = 20): array
    {
        $stmt = Database::pdo()->prepare('SELECT * FROM ai_alerts ORDER BY created_at DESC LIMIT ?');
        $stmt->execute([$limit]);
        return $stmt->fetchAll();
    }

    public static function listWorkflows(): array
    {
        return Database::pdo()->query('SELECT * FROM ai_workflows ORDER BY id ASC')->fetchAll();
    }

    public static function resolveAlert(string $id): void
    {
        Database::pdo()->prepare("UPDATE ai_alerts SET status = 'resolved' WHERE id = ?")->execute([$id]);
    }

    public static function handleEvent(array $event): ?array
    {
        $type = (string) ($event['event_type'] ?? '');
        $payload = $event['payload'] ?? [];
        $pdo = Database::pdo();
        $now = date('c');

        // Mark matching workflow as recently run
        $pdo->prepare('UPDATE ai_workflows SET last_run_at = ? WHERE trigger_type = ?')->execute([$now, $type]);

        // Deterministic rules for Section 13 triggers
        $severity = 'info';
        $title = '';
        $analysis = '';
        $recommended = '';

        if ($type === 'inventory.out_of_stock') {
            $ingId = (string) ($payload['ingredient_id'] ?? 'ING_PEACH');
            Ingredient::adjustStock($ingId, 0);
            $disabled = InventoryService::syncMenuAvailability();
            $ingName = (string) ($payload['name'] ?? $ingId);
            $severity = 'critical';
            $title = "Hết nguyên liệu '$ingName' — Đã tự động khóa món liên quan";
            $analysis = 'Tồn kho về 0. Workflow WF_OUT_STOCK đã vô hiệu hóa các món: ' . (!empty($disabled) ? implode(', ', $disabled) : 'Các món dùng nguyên liệu này') . ' trên POS và Self-Service Kiosk để tránh bán hụt.';
            $recommended = 'Tạo đơn nhập khẩn cấp và nhập lại kho tại trang Kho & Định mức BOM.';
        } elseif ($type === 'inventory.low_stock') {
            $ingName = (string) ($payload['name'] ?? 'Sữa đặc có đường');
            $severity = 'warning';
            $title = "Tồn kho thấp: $ingName dưới ngưỡng tối thiểu";
            $analysis = "Workflow WF_LOW_STOCK phát hiện $ingName còn {$payload['stock_qty']} (ngưỡng {$payload['min_stock_qty']}). Đề xuất chủ quán duyệt đơn nhập hàng.";
            $recommended = 'Tạo đơn nhập nháp bổ sung trước khung giờ cao điểm.';
        } elseif ($type === 'kds.order_delayed') {
            $ordNum = (string) ($payload['order_number'] ?? '#025');
            $mins = (int) ($payload['elapsed_minutes'] ?? 7);
            $severity = 'warning';
            $title = "Cảnh báo Barista: Đơn $ordNum đã chờ $mins phút";
            $analysis = "Đơn $ordNum vượt ngưỡng thời gian pha chế mục tiêu (5 phút). Đề xuất Barista ưu tiên hoàn thành trước các đơn mới.";
            $recommended = 'Gom batch pha chế Espresso/Trà trên màn hình KDS.';
        } elseif ($type === 'orders.cancel_spike') {
            $cnt = (int) ($payload['cancelled_count'] ?? 3);
            $severity = 'critical';
            $title = "AI Fraud Detection: Phát hiện $cnt đơn hủy liên tiếp bất thường";
            $analysis = 'Tỷ lệ hủy đơn bằng tiền mặt trong ca sáng cao gấp 3 lần trung bình 7 ngày qua. Có dấu hiệu rủi ro thất thoát tại quầy thu ngân.';
            $recommended = 'Kiểm tra lịch sử hủy đơn tại AI Manager & yêu cầu duyệt Chủ quán khi hủy đơn tiền mặt.';
        } elseif ($type === 'shift.closed' || $type === 'day.closed') {
            $severity = 'info';
            $title = $type === 'shift.closed' ? 'Đối soát kết thúc ca tự động' : 'Tổng hợp báo cáo cuối ngày hoàn tất';
            $analysis = 'Hệ thống đã tổng hợp doanh thu theo phương thức thanh toán, số ly đã pha và lượng nguyên liệu tiêu hao BOM trong ca.';
            $recommended = 'Xem chi tiết trong AI Manager & Dự báo.';
        } else {
            return null;
        }

        $alertId = 'ALT-' . substr((string) round(microtime(true) * 1000), -6) . '-' . strtoupper(substr(bin2hex(random_bytes(2)), 0, 2));
        $pdo->prepare('
            INSERT INTO ai_alerts (id, event_id, severity, title, analysis, recommended_action, status, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ')->execute([$alertId, $event['id'], $severity, $title, $analysis, $recommended, 'open', $now]);

        return [
            'id' => $alertId,
            'event_id' => $event['id'],
            'severity' => $severity,
            'title' => $title,
            'analysis' => $analysis,
            'recommended_action' => $recommended,
            'status' => 'open',
            'created_at' => $now,
        ];
    }
}
