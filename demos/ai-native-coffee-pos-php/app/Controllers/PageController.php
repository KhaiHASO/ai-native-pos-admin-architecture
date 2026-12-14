<?php
declare(strict_types=1);

namespace App\Controllers;

use App\AI\DeepSeekClient;
use App\AI\PolicyEngine;
use App\AI\ProactiveEngine;
use App\AI\ToolRegistry;
use App\Core\Controller;
use App\Core\EventBus;
use App\Models\Customer;
use App\Models\Ingredient;
use App\Models\MenuItem;
use App\Models\Order;
use App\Services\AnalyticsService;
use App\Services\BaristaService;
use App\Services\InventoryService;

final class PageController extends Controller
{
    private function sharedLayoutData(string $activeRoute, string $pageTitle): array
    {
        $settings = DeepSeekClient::getSettings();
        $users = PolicyEngine::listUsers();
        $approvals = PolicyEngine::listApprovals();
        $pendingCount = count(array_filter($approvals, fn ($a) => $a['status'] === 'pending'));
        $alerts = ProactiveEngine::listAlerts();
        $openAlertsCount = count(array_filter($alerts, fn ($a) => $a['status'] === 'open'));

        return [
            'activeRoute' => $activeRoute,
            'pageTitle' => $pageTitle,
            'settings' => $settings,
            'users' => $users,
            'pendingApprovalsCount' => $pendingCount,
            'openAlertsCount' => $openAlertsCount,
        ];
    }

    public function pos(): void
    {
        $this->render('pos/index', array_merge(
            $this->sharedLayoutData('/', 'Coffee POS Touch & Voice'),
            [
                'menuItems' => MenuItem::all(),
                'customers' => Customer::all(),
                'recentOrders' => Order::listRecent(8),
            ]
        ), 'pos');
    }

    public function kiosk(): void
    {
        $this->render('kiosk/index', array_merge(
            $this->sharedLayoutData('/kiosk', 'Self-Service Kiosk'),
            [
                'menuItems' => MenuItem::all(),
            ]
        ), 'kiosk');
    }

    public function kds(): void
    {
        $this->render('kds/index', array_merge(
            $this->sharedLayoutData('/kds', 'Barista KDS Station'),
            [
                'kds' => BaristaService::getKdsBoard(),
            ]
        ), 'admin');
    }

    public function inventory(): void
    {
        $this->render('inventory/index', array_merge(
            $this->sharedLayoutData('/inventory', 'Kho Nguyên Liệu & BOM'),
            [
                'ingredients' => Ingredient::all(),
                'forecasts' => InventoryService::forecastInventory(),
                'menuItems' => MenuItem::all(),
                'drafts' => InventoryService::listPurchaseDrafts(),
            ]
        ), 'admin');
    }

    public function manager(): void
    {
        $this->render('manager/index', array_merge(
            $this->sharedLayoutData('/manager', 'AI Manager & Dự báo'),
            [
                'sales' => AnalyticsService::getSalesReport(),
                'margins' => AnalyticsService::getProductMargins(),
                'forecast' => AnalyticsService::getHourlyForecastAndWorkforce(),
                'fraud' => AnalyticsService::detectFraudAnomalies(),
                'marketing' => AnalyticsService::getMarketingProposals(),
            ]
        ), 'admin');
    }

    public function governance(): void
    {
        $this->render('governance/index', array_merge(
            $this->sharedLayoutData('/governance', 'Proactive AI & Governance'),
            [
                'alerts' => ProactiveEngine::listAlerts(),
                'workflows' => ProactiveEngine::listWorkflows(),
                'events' => EventBus::listRecent(20),
                'approvals' => PolicyEngine::listApprovals(),
                'auditLogs' => PolicyEngine::listAuditLogs(30),
                'tools' => ToolRegistry::summaryList('owner_01'),
            ]
        ), 'admin');
    }
}
