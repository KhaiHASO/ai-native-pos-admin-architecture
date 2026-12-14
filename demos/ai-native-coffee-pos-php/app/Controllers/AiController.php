<?php
declare(strict_types=1);

namespace App\Controllers;

use App\AI\DeepSeekClient;
use App\AI\Orchestrator;
use App\AI\ToolGateway;
use App\Core\Controller;
use App\Services\BaristaService;
use App\Services\InventoryService;
use App\Services\MenuService;

final class AiController extends Controller
{
    public function voiceOrder(): void
    {
        try {
            $body = $this->jsonBody();
            $transcript = trim((string) ($body['transcript'] ?? ''));
            if ($transcript === '') {
                $this->json(['error' => 'Vui lòng nhập hoặc nói nội dung order.'], 400);
                return;
            }
            $res = Orchestrator::parseVoiceOrder(
                $transcript,
                $body['current_cart'] ?? [],
                $body['customer_id'] ?? null,
                $this->actorId(),
                $body['history'] ?? []
            );
            $this->json($res, !empty($res['blocked']) ? 403 : 200);
        } catch (\Throwable $e) {
            $this->json(['error' => $e->getMessage()], 500);
        }
    }

    public function smartMenu(): void
    {
        try {
            $body = $this->jsonBody();
            $query = trim((string) ($body['query'] ?? ''));
            if ($query === '') {
                $this->json(['error' => 'Vui lòng nhập yêu cầu tư vấn đồ uống.'], 400);
                return;
            }
            $res = Orchestrator::consultSmartMenu($query, $body['customer_id'] ?? null, $this->actorId());
            $this->json($res);
        } catch (\Throwable $e) {
            $this->json(['error' => $e->getMessage()], 500);
        }
    }

    public function upsell(): void
    {
        $body = $this->jsonBody();
        $res = MenuService::getUpsellSuggestions($body['items'] ?? [], $body['customer_id'] ?? null);
        $this->json($res);
    }

    public function kdsOptimize(): void
    {
        $board = BaristaService::getKdsBoard();
        $llm = DeepSeekClient::chat([
            'temperature' => 0.2,
            'messages' => [
                ['role' => 'system', 'content' => 'Bạn là AI Barista Coordinator. Dựa vào danh sách đơn đang chờ trên KDS, hãy đề xuất thứ tự pha chế và gom batch tối ưu nhất trong 3 gạch đầu dòng ngắn gọn bằng Tiếng Việt.'],
                ['role' => 'user', 'content' => json_encode($board['orders'], JSON_UNESCAPED_UNICODE)],
            ],
        ]);

        $advice = $llm['mode'] === 'live_deepseek' && $llm['content'] !== ''
            ? $llm['content']
            : implode("\n", array_map(fn ($t) => "• $t", $board['batch_tips']));

        $this->json([
            'advice' => $advice,
            'batch_tips' => $board['batch_tips'],
            'mode' => $llm['mode'],
        ]);
    }

    public function inventoryForecast(): void
    {
        $forecasts = InventoryService::forecastInventory();
        $toOrder = [];
        foreach ($forecasts as $f) {
            if ($f['suggested_restock_qty'] > 0) {
                $toOrder[] = ['ingredient_id' => $f['id'], 'quantity' => $f['suggested_restock_qty']];
            }
        }

        if (empty($toOrder)) {
            $this->json(['forecasts' => $forecasts, 'draft_result' => null, 'message' => 'Kho nguyên liệu hiện đang ở mức an toàn.']);
            return;
        }

        $gw = ToolGateway::invoke(
            'draft_purchase_order',
            ['title' => 'Đơn nhập nguyên liệu AI Forecast (' . date('d/m H:i') . ')', 'items' => $toOrder],
            $this->actorId(),
            'inventory_forecast'
        );

        $this->json([
            'forecasts' => $forecasts,
            'gateway_result' => $gw,
        ]);
    }

    public function manager(): void
    {
        try {
            $body = $this->jsonBody();
            $prompt = trim((string) ($body['prompt'] ?? ''));
            if ($prompt === '') {
                $this->json(['error' => 'Vui lòng nhập câu hỏi quản lý quán.'], 400);
                return;
            }
            $res = Orchestrator::runManagerAgent($prompt, $this->actorId());
            $this->json($res);
        } catch (\Throwable $e) {
            $this->json(['error' => $e->getMessage()], 500);
        }
    }
}
