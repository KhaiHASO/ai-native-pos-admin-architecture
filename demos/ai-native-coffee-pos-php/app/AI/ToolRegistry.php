<?php
declare(strict_types=1);

namespace App\AI;

use App\Core\Database;
use App\Models\Customer;
use App\Models\Ingredient;
use App\Models\MenuItem;
use App\Services\AnalyticsService;
use App\Services\InventoryService;
use App\Services\MenuService;
use App\Services\OrderService;

final class ToolRegistry
{
    public static function all(): array
    {
        return [
            // Menu Group
            'search_menu' => [
                'name' => 'search_menu',
                'group' => 'Menu',
                'description' => 'Tìm món đồ uống/bánh theo tên, vị (ít đắng, có sữa, trái cây), khoảng giá hoặc loại trừ dị ứng.',
                'required_permissions' => ['menu.read'],
                'risk_level' => 'read',
                'parameters' => [
                    'type' => 'object',
                    'properties' => [
                        'query' => ['type' => 'string'],
                        'max_price_vnd' => ['type' => 'integer'],
                        'category' => ['type' => 'string'],
                        'exclude_allergens' => ['type' => 'array', 'items' => ['type' => 'string']],
                    ],
                ],
                'execute' => fn (array $args) => MenuService::searchMenu(
                    (string) ($args['query'] ?? ''),
                    isset($args['max_price_vnd']) ? (int) $args['max_price_vnd'] : null,
                    $args['category'] ?? null,
                    $args['exclude_allergens'] ?? []
                ),
            ],
            'get_product_details' => [
                'name' => 'get_product_details',
                'group' => 'Menu',
                'description' => 'Xem chi tiết 1 món (giá, mô tả, thành phần dị ứng, công thức BOM).',
                'required_permissions' => ['menu.read'],
                'risk_level' => 'read',
                'parameters' => [
                    'type' => 'object',
                    'properties' => ['product_id' => ['type' => 'string']],
                    'required' => ['product_id'],
                ],
                'execute' => fn (array $args) => [
                    'product' => MenuItem::find((string) $args['product_id']),
                    'recipe' => MenuItem::getRecipe((string) $args['product_id']),
                ],
            ],
            'check_availability' => [
                'name' => 'check_availability',
                'group' => 'Menu',
                'description' => 'Kiểm tra món có đang còn nguyên liệu phục vụ hay không.',
                'required_permissions' => ['menu.read'],
                'risk_level' => 'read',
                'parameters' => [
                    'type' => 'object',
                    'properties' => ['product_id' => ['type' => 'string']],
                    'required' => ['product_id'],
                ],
                'execute' => fn (array $args) => MenuService::checkAvailability((string) $args['product_id']),
            ],

            // Order Group
            'add_to_cart' => [
                'name' => 'add_to_cart',
                'group' => 'Order',
                'description' => 'Thêm món vào giỏ hàng có cấu trúc và tính giá chuẩn từ backend.',
                'required_permissions' => ['order.create'],
                'risk_level' => 'low',
                'parameters' => [
                    'type' => 'object',
                    'properties' => [
                        'items' => ['type' => 'array', 'items' => ['type' => 'object']],
                        'order_type' => ['type' => 'string', 'enum' => ['dine_in', 'takeaway']],
                    ],
                    'required' => ['items'],
                ],
                'execute' => fn (array $args) => OrderService::calculateCart(
                    $args['items'] ?? [],
                    (string) ($args['order_type'] ?? 'dine_in')
                ),
            ],
            'update_cart_item' => [
                'name' => 'update_cart_item',
                'group' => 'Order',
                'description' => 'Chỉnh sửa size, lượng đường, lượng đá hoặc số lượng món trong giỏ nháp.',
                'required_permissions' => ['order.create'],
                'risk_level' => 'low',
                'parameters' => [
                    'type' => 'object',
                    'properties' => [
                        'items' => ['type' => 'array', 'items' => ['type' => 'object']],
                    ],
                    'required' => ['items'],
                ],
                'execute' => fn (array $args) => OrderService::calculateCart($args['items'] ?? []),
            ],
            'remove_cart_item' => [
                'name' => 'remove_cart_item',
                'group' => 'Order',
                'description' => 'Xóa món khỏi giỏ hàng nháp và tính lại tổng tiền.',
                'required_permissions' => ['order.create'],
                'risk_level' => 'low',
                'parameters' => [
                    'type' => 'object',
                    'properties' => [
                        'items' => ['type' => 'array', 'items' => ['type' => 'object']],
                    ],
                ],
                'execute' => fn (array $args) => OrderService::calculateCart($args['items'] ?? []),
            ],
            'preview_order' => [
                'name' => 'preview_order',
                'group' => 'Order',
                'description' => 'Xem trước đơn hàng kèm khuyến mãi và giá chính xác từ server.',
                'required_permissions' => ['order.create'],
                'risk_level' => 'read',
                'parameters' => [
                    'type' => 'object',
                    'properties' => [
                        'items' => ['type' => 'array', 'items' => ['type' => 'object']],
                        'order_type' => ['type' => 'string'],
                        'customer_id' => ['type' => 'string'],
                    ],
                ],
                'execute' => fn (array $args) => OrderService::calculateCart(
                    $args['items'] ?? [],
                    (string) ($args['order_type'] ?? 'dine_in'),
                    $args['customer_id'] ?? null
                ),
            ],
            'request_order_confirmation' => [
                'name' => 'request_order_confirmation',
                'group' => 'Order',
                'description' => 'Yêu cầu thu ngân xác nhận đơn và gửi sang quầy pha chế KDS.',
                'required_permissions' => ['order.confirm'],
                'risk_level' => 'medium',
                'parameters' => [
                    'type' => 'object',
                    'properties' => [
                        'items' => ['type' => 'array', 'items' => ['type' => 'object']],
                        'order_type' => ['type' => 'string'],
                        'table_label' => ['type' => 'string'],
                    ],
                    'required' => ['items'],
                ],
                'execute' => fn (array $args, array $actor) => OrderService::confirmOrder($args, $actor['id']),
            ],

            // Inventory & Purchasing
            'get_stock' => [
                'name' => 'get_stock',
                'group' => 'Inventory',
                'description' => 'Kiểm tra tồn kho nguyên liệu pha chế cà phê/trà/bánh và danh sách nguyên liệu dưới ngưỡng.',
                'required_permissions' => ['menu.read'],
                'risk_level' => 'read',
                'parameters' => ['type' => 'object', 'properties' => (object) []],
                'execute' => fn () => ['ingredients' => Ingredient::all(), 'low_stock' => Ingredient::findLowStock()],
            ],
            'forecast_inventory' => [
                'name' => 'forecast_inventory',
                'group' => 'Inventory',
                'description' => 'Dự báo tốc độ tiêu hao nguyên liệu theo giờ, số giờ còn lại và số lượng đề xuất nhập.',
                'required_permissions' => ['menu.read'],
                'risk_level' => 'read',
                'parameters' => ['type' => 'object', 'properties' => (object) []],
                'execute' => fn () => ['forecasts' => InventoryService::forecastInventory()],
            ],
            'draft_purchase_order' => [
                'name' => 'draft_purchase_order',
                'group' => 'Purchasing',
                'description' => 'Tạo đơn nhập nguyên liệu nháp cho nhà cung cấp dựa trên tồn kho thiếu.',
                'required_permissions' => ['*'],
                'risk_level' => 'medium',
                'parameters' => [
                    'type' => 'object',
                    'properties' => [
                        'title' => ['type' => 'string'],
                        'items' => [
                            'type' => 'array',
                            'items' => [
                                'type' => 'object',
                                'properties' => [
                                    'ingredient_id' => ['type' => 'string'],
                                    'quantity' => ['type' => 'number'],
                                ],
                                'required' => ['ingredient_id', 'quantity'],
                            ],
                        ],
                    ],
                    'required' => ['items'],
                ],
                'execute' => fn (array $args, array $actor) => InventoryService::createPurchaseDraft(
                    $args['items'] ?? [],
                    (string) ($args['title'] ?? 'Đơn nhập nguyên liệu AI đề xuất'),
                    $actor['id']
                ),
            ],

            // Analytics, Customer, Promotion, Workflow
            'get_sales_report' => [
                'name' => 'get_sales_report',
                'group' => 'Analytics',
                'description' => 'Lấy báo cáo doanh thu hôm nay vs hôm qua, số đơn, AOV, tỷ suất lợi nhuận gộp và doanh thu theo nhóm món.',
                'required_permissions' => ['*'],
                'risk_level' => 'read',
                'parameters' => ['type' => 'object', 'properties' => (object) []],
                'execute' => fn () => [
                    'sales' => AnalyticsService::getSalesReport(),
                    'fraud_check' => AnalyticsService::detectFraudAnomalies(),
                    'forecast_and_workforce' => AnalyticsService::getHourlyForecastAndWorkforce(),
                ],
            ],
            'get_product_margin' => [
                'name' => 'get_product_margin',
                'group' => 'Analytics',
                'description' => 'Phân tích giá vốn, lợi nhuận gộp và tỷ suất biên lợi nhuận từng món trong menu.',
                'required_permissions' => ['*'],
                'risk_level' => 'read',
                'parameters' => ['type' => 'object', 'properties' => (object) []],
                'execute' => fn () => ['margins' => AnalyticsService::getProductMargins()],
            ],
            'get_customer_preferences' => [
                'name' => 'get_customer_preferences',
                'group' => 'Customer',
                'description' => 'Truy xuất sở thích uống và dị ứng được phép lưu của khách hàng.',
                'required_permissions' => ['menu.read'],
                'risk_level' => 'read',
                'parameters' => [
                    'type' => 'object',
                    'properties' => ['customer_id' => ['type' => 'string']],
                ],
                'execute' => fn (array $args) => isset($args['customer_id'])
                    ? ['customer' => Customer::find((string) $args['customer_id'])]
                    : ['customers' => Customer::all()],
            ],
            'get_valid_promotions' => [
                'name' => 'get_valid_promotions',
                'group' => 'Promotion',
                'description' => 'Tìm danh sách chương trình khuyến mãi và đề xuất marketing hiện hành.',
                'required_permissions' => ['promo.read'],
                'risk_level' => 'read',
                'parameters' => ['type' => 'object', 'properties' => (object) []],
                'execute' => fn () => [
                    'promotions' => Database::pdo()->query('SELECT * FROM promotions WHERE active = 1')->fetchAll(),
                    'marketing_proposals' => AnalyticsService::getMarketingProposals(),
                ],
            ],
            'schedule_report' => [
                'name' => 'schedule_report',
                'group' => 'Workflow',
                'description' => 'Lên lịch gửi báo cáo tự động cuối ca/cuối ngày vào danh sách Workflow.',
                'required_permissions' => ['*'],
                'risk_level' => 'medium',
                'parameters' => [
                    'type' => 'object',
                    'properties' => [
                        'name' => ['type' => 'string'],
                        'schedule_label' => ['type' => 'string'],
                    ],
                    'required' => ['name'],
                ],
                'execute' => function (array $args) {
                    $id = 'WF-' . substr((string) round(microtime(true) * 1000), -5);
                    Database::pdo()->prepare('INSERT INTO ai_workflows (id, name, trigger_type, condition_label, action_label, enabled) VALUES (?, ?, ?, ?, ?, 1)')
                        ->execute([$id, (string) $args['name'], 'schedule', (string) ($args['schedule_label'] ?? '22:00 mỗi ngày'), 'Tổng hợp báo cáo doanh thu & tồn kho']);
                    return ['scheduled' => true, 'workflow_id' => $id, 'name' => $args['name']];
                },
            ],
            'query_analytics_sql' => [
                'name' => 'query_analytics_sql',
                'group' => 'Analytics',
                'description' => 'Dùng Text-to-SQL chuyển câu hỏi phân tích dữ liệu quán cà phê thành truy vấn SQLite SELECT an toàn.',
                'required_permissions' => ['*'],
                'risk_level' => 'read',
                'parameters' => [
                    'type' => 'object',
                    'properties' => ['question' => ['type' => 'string']],
                    'required' => ['question'],
                ],
                'execute' => fn (array $args) => TextToSql::query((string) ($args['question'] ?? '')),
            ],
        ];
    }

    public static function openAiSchemas(): array
    {
        $schemas = [];
        foreach (self::all() as $t) {
            $schemas[] = [
                'type' => 'function',
                'function' => [
                    'name' => $t['name'],
                    'description' => $t['description'],
                    'parameters' => $t['parameters'],
                ],
            ];
        }
        return $schemas;
    }

    public static function summaryList(string $actorId): array
    {
        $actor = PolicyEngine::resolveUser($actorId);
        $list = [];
        foreach (self::all() as $t) {
            $list[] = [
                'name' => $t['name'],
                'group' => $t['group'],
                'description' => $t['description'],
                'risk_level' => $t['risk_level'],
                'required_permissions' => $t['required_permissions'],
                'allowed_for_actor' => PolicyEngine::hasPermissions($actor, $t['required_permissions']),
            ];
        }
        return $list;
    }
}
