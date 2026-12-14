<?php
declare(strict_types=1);

namespace App\Controllers;

use App\AI\DeepSeekClient;
use App\AI\PolicyEngine;
use App\AI\ProactiveEngine;
use App\AI\ToolGateway;
use App\Core\Controller;
use App\Core\Database;
use App\Core\EventBus;
use App\Models\Customer;
use App\Models\Ingredient;
use App\Models\MenuItem;
use App\Services\AnalyticsService;
use App\Services\BaristaService;
use App\Services\InventoryService;
use App\Services\MenuService;
use App\Services\OrderService;

final class ApiController extends Controller
{
    public function bootstrap(): void
    {
        $this->json([
            'settings' => DeepSeekClient::getSettings(),
            'users' => PolicyEngine::listUsers(),
            'menu' => MenuItem::all(),
            'customers' => Customer::all(),
            'sales' => AnalyticsService::getSalesReport(),
        ]);
    }

    public function reset(): void
    {
        Database::resetDatabase();
        $this->json(['reset' => true]);
    }

    public function updateSettings(): void
    {
        $body = $this->jsonBody();
        $updated = DeepSeekClient::updateSettings($body);
        $this->json(['settings' => $updated]);
    }

    public function previewCart(): void
    {
        $body = $this->jsonBody();
        $calc = OrderService::calculateCart(
            $body['items'] ?? [],
            (string) ($body['order_type'] ?? 'dine_in'),
            $body['customer_id'] ?? null,
            $body['promo_code'] ?? null
        );
        $upsell = MenuService::getUpsellSuggestions($calc['items'], $body['customer_id'] ?? null);
        $this->json(['cart' => $calc, 'upsell' => $upsell]);
    }

    public function checkout(): void
    {
        try {
            $body = $this->jsonBody();
            $res = OrderService::confirmOrder($body, $this->actorId());
            $this->json($res);
        } catch (\Throwable $e) {
            $this->json(['error' => $e->getMessage()], 400);
        }
    }

    public function kdsBoard(): void
    {
        $this->json(['kds' => BaristaService::getKdsBoard()]);
    }

    public function kdsAdvance(): void
    {
        try {
            $body = $this->jsonBody();
            $orderId = (string) ($body['order_id'] ?? '');
            $nextStatus = (string) ($body['kds_status'] ?? 'brewing');
            $res = BaristaService::advanceOrder($orderId, $nextStatus);
            $this->json($res);
        } catch (\Throwable $e) {
            $this->json(['error' => $e->getMessage()], 400);
        }
    }

    public function inventory(): void
    {
        $this->json([
            'ingredients' => Ingredient::all(),
            'forecasts' => InventoryService::forecastInventory(),
            'drafts' => InventoryService::listPurchaseDrafts(),
        ]);
    }

    public function simulateBom(): void
    {
        $body = $this->jsonBody();
        $res = InventoryService::simulateRecipeConsumption(
            (string) ($body['menu_item_id'] ?? 'CA_PHE_SUA'),
            max(0, (int) ($body['cups'] ?? 50)),
            (string) ($body['size'] ?? 'M')
        );
        $this->json($res);
    }

    public function restockIngredient(): void
    {
        $body = $this->jsonBody();
        $ingId = (string) ($body['ingredient_id'] ?? '');
        $addQty = (float) ($body['add_qty'] ?? 0);
        $ing = Ingredient::find($ingId);
        if (!$ing) {
            $this->json(['error' => 'Không tìm thấy nguyên liệu'], 404);
            return;
        }
        $updated = Ingredient::adjustStock($ingId, $ing['stock_qty'] + $addQty);
        InventoryService::syncMenuAvailability();
        $this->json(['ingredient' => $updated]);
    }

    public function analytics(): void
    {
        $this->json([
            'sales' => AnalyticsService::getSalesReport(),
            'margins' => AnalyticsService::getProductMargins(),
            'forecast' => AnalyticsService::getHourlyForecastAndWorkforce(),
            'fraud' => AnalyticsService::detectFraudAnomalies(),
            'marketing' => AnalyticsService::getMarketingProposals(),
        ]);
    }

    public function approvalDecision(array $params): void
    {
        try {
            $id = (string) ($params['id'] ?? '');
            $body = $this->jsonBody();
            $decision = (string) ($body['decision'] ?? 'approve');
            $res = PolicyEngine::decideApproval($id, $decision, $this->actorId());
            $this->json($res);
        } catch (\Throwable $e) {
            $this->json(['error' => $e->getMessage()], 400);
        }
    }

    public function triggerEvent(): void
    {
        $body = $this->jsonBody();
        $eventType = (string) ($body['event_type'] ?? 'inventory.low_stock');
        $payload = is_array($body['payload'] ?? null) ? $body['payload'] : [];
        $res = EventBus::emit($eventType, 'event-simulator', $payload);
        $this->json($res);
    }

    public function resolveAlert(array $params): void
    {
        $id = (string) ($params['id'] ?? '');
        ProactiveEngine::resolveAlert($id);
        $this->json(['resolved' => true]);
    }
}
