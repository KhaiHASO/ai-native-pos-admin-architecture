<?php
declare(strict_types=1);

date_default_timezone_set('Asia/Ho_Chi_Minh');

spl_autoload_register(function (string $class): void {
    $prefix = 'App\\';
    $baseDir = dirname(__DIR__) . '/app/';
    if (!str_starts_with($class, $prefix)) {
        return;
    }
    $relative = substr($class, strlen($prefix));
    $file = $baseDir . str_replace('\\', '/', $relative) . '.php';
    if (is_file($file)) {
        require $file;
    }
});

use App\Core\Database;
use App\Core\Env;
use App\Core\Router;
use App\Controllers\PageController;
use App\Controllers\ApiController;
use App\Controllers\AiController;

Env::load(dirname(__DIR__) . '/.env');
Database::pdo();

$router = new Router();

// MVC Pages
$router->get('/', [PageController::class, 'pos']);
$router->get('/kiosk', [PageController::class, 'kiosk']);
$router->get('/kds', [PageController::class, 'kds']);
$router->get('/inventory', [PageController::class, 'inventory']);
$router->get('/manager', [PageController::class, 'manager']);
$router->get('/governance', [PageController::class, 'governance']);

// POS & Operations JSON APIs
$router->get('/api/bootstrap', [ApiController::class, 'bootstrap']);
$router->post('/api/reset', [ApiController::class, 'reset']);
$router->patch('/api/settings', [ApiController::class, 'updateSettings']);
$router->post('/api/cart/preview', [ApiController::class, 'previewCart']);
$router->post('/api/orders/checkout', [ApiController::class, 'checkout']);
$router->get('/api/kds', [ApiController::class, 'kdsBoard']);
$router->post('/api/kds/advance', [ApiController::class, 'kdsAdvance']);
$router->get('/api/inventory', [ApiController::class, 'inventory']);
$router->post('/api/inventory/simulate', [ApiController::class, 'simulateBom']);
$router->post('/api/inventory/restock', [ApiController::class, 'restockIngredient']);
$router->get('/api/analytics', [ApiController::class, 'analytics']);
$router->post('/api/approvals/:id/decision', [ApiController::class, 'approvalDecision']);
$router->post('/api/events/trigger', [ApiController::class, 'triggerEvent']);
$router->post('/api/alerts/:id/resolve', [ApiController::class, 'resolveAlert']);

// AI-Native Endpoints
$router->post('/api/ai/voice-order', [AiController::class, 'voiceOrder']);
$router->post('/api/ai/smart-menu', [AiController::class, 'smartMenu']);
$router->post('/api/ai/upsell', [AiController::class, 'upsell']);
$router->post('/api/ai/kds-optimize', [AiController::class, 'kdsOptimize']);
$router->post('/api/ai/inventory-forecast', [AiController::class, 'inventoryForecast']);
$router->post('/api/ai/manager', [AiController::class, 'manager']);

$router->dispatch($_SERVER['REQUEST_METHOD'] ?? 'GET', $_SERVER['REQUEST_URI'] ?? '/');
