<?php
declare(strict_types=1);

namespace App\AI;

use App\Models\Customer;
use App\Models\MenuItem;
use App\Services\MenuService;
use App\Services\OrderService;

final class Orchestrator
{
    /**
     * Section 4: AI Voice Ordering
     * Converts Vietnamese speech/text into structured cart JSON + authoritative server pricing.
     */
    public static function parseVoiceOrder(
        string $transcript,
        array $currentCart = [],
        ?string $customerId = null,
        string $actorId = 'cashier_01',
        array $history = []
    ): array {
        $start = microtime(true);
        $inj = PolicyEngine::detectPromptInjection($transcript);
        if ($inj['flagged']) {
            PolicyEngine::logAudit([
                'actor_id' => $actorId,
                'source' => 'ai_voice',
                'tool_name' => 'governance.prompt_injection_guard',
                'arguments' => ['transcript' => $transcript],
                'policy_decision' => 'blocked_prompt_injection',
                'risk_level' => 'high',
                'result_summary' => $inj['reason'],
            ]);
            return ['blocked' => true, 'error' => $inj['reason']];
        }

        $menu = MenuItem::all();
        $menuContext = array_map(fn ($m) => [
            'product_id' => $m['id'],
            'name' => $m['name'],
            'category' => $m['category'],
            'price_m_vnd' => $m['price_m_vnd'],
            'has_sizes' => $m['has_sizes'],
            'taste_tags' => $m['taste_tags'],
            'allergens' => $m['allergens'],
            'available' => $m['available'],
            'description' => $m['description'],
        ], $menu);

        $customer = Customer::find($customerId);

        $chatMessages = [
            [
                'role' => 'system',
                'content' => <<<PROMPT
Bạn là AI Barista & Order Assistant thông minh, quyết đoán của quán cà phê Việt Nam.
Bạn vừa có thể LÊN ĐƠN TRỰC TIẾP vào giỏ hàng, vừa có thể TƯ VẤN CHỌN MÓN dựa trên khẩu vị, ngân sách, dị ứng hoặc tình trạng sức khỏe (như huyết áp cao, tiểu đường, mất ngủ, dạ dày, ăn kiêng).

Nguyên tắc hành xử (BẮT BUỘC):
1. TUYỆT ĐỐI KHÔNG từ chối cứng nhắc kiểu "Mình không phải bác sĩ nên không thể tư vấn". Hãy chủ động phân tích thành phần đồ uống trong menu (caffeine, đường, sữa) và đề xuất ngay 2–4 món phù hợp nhất kèm tùy chỉnh giảm đường (`30%` hoặc `0%`), ít đá, tránh caffeine cao khi khách bị huyết áp cao/mất ngủ/tim mạch.
2. CHỈ chọn món có thật trong Menu bên dưới (`available = true`). KHÔNG tự bịa món ngoài menu và KHÔNG tự tính tiền.
3. Khi khách gọi món cụ thể -> dùng `"intent": "add_items_to_cart"` (hoặc `"replace_cart"`). Nếu cùng 1 món nhưng tách tùy chọn đá/đường khác nhau -> tách thành nhiều object trong `items`.
4. Khi khách hỏi gợi ý/đề xuất món -> dùng `"intent": "recommend_menu"`, viết câu trả lời Markdown thật đẹp vào `"markdown_reply"` và điền danh sách món gợi ý vào `"recommendations"`.
5. Chỉ dùng `"intent": "clarify"` khi câu nói quá vô nghĩa không thể hiểu ý định.

Quy chuẩn field:
- ice: "NORMAL" | "LESS" | "NONE" | "EXTRA"
- size: "S" | "M" | "L"
- sugar_percent: số nguyên 0..100
- order_type: "dine_in" | "takeaway"

Menu thực tế của quán:
PROMPT
                . json_encode($menuContext, JSON_UNESCAPED_UNICODE)
                . ($customer ? "\nSở thích & dị ứng khách đang chọn: " . json_encode(['preferences' => $customer['preferences'], 'allergies' => $customer['allergies']], JSON_UNESCAPED_UNICODE) : '')
                . <<<SCHEMA

Trả về JSON đúng cấu trúc:
{
  "intent": "add_items_to_cart" | "replace_cart" | "recommend_menu" | "clarify",
  "order_type": "dine_in" | "takeaway",
  "items": [
    {
      "product_id": "BAC_XIU",
      "size": "M",
      "quantity": 1,
      "ice": "LESS",
      "sugar_percent": 100,
      "toppings": []
    }
  ],
  "recommendations": [
    {
      "product_id": "TRA_DAO",
      "size": "M",
      "ice": "LESS",
      "sugar_percent": 30,
      "reason": "Không chứa caffeine, thanh mát và dễ chịu; nên chọn 30% đường để tốt cho huyết áp."
    }
  ],
  "markdown_reply": "Nội dung trả lời chi tiết bằng Markdown (dùng khi intent là recommend_menu hoặc giải thích thêm)",
  "requires_clarification": false,
  "clarification_question": null,
  "assistant_note": "Tóm tắt ngắn 1 câu bằng Tiếng Việt"
}
SCHEMA,
            ],
        ];

        // Inject recent conversation history for multi-turn context
        foreach (array_slice($history, -6) as $h) {
            if (!empty($h['role']) && !empty($h['content']) && in_array($h['role'], ['user', 'assistant'], true)) {
                $chatMessages[] = ['role' => $h['role'], 'content' => (string) $h['content']];
            }
        }
        $chatMessages[] = ['role' => 'user', 'content' => $transcript];

        $llm = DeepSeekClient::chat([
            'response_format' => 'json_object',
            'temperature' => 0.15,
            'messages' => $chatMessages,
        ]);

        if ($llm['mode'] === 'offline_fallback') {
            $parsed = self::offlineVoiceRegexFallback($transcript);
        } else {
            $parsed = json_decode($llm['content'], true) ?: ['intent' => 'clarify', 'items' => [], 'requires_clarification' => true, 'clarification_question' => 'Xin lỗi, tôi chưa nghe rõ món bạn chọn.'];
        }

        $intent = (string) ($parsed['intent'] ?? 'add_items_to_cart');
        $parsedItems = $parsed['items'] ?? [];
        $orderType = (string) ($parsed['order_type'] ?? 'dine_in');

        // Hydrate recommendation items with real menu details
        $hydratedRecs = [];
        foreach ($parsed['recommendations'] ?? [] as $rec) {
            $pid = strtoupper((string) ($rec['product_id'] ?? ''));
            $menuItem = MenuItem::find($pid);
            if ($menuItem && $menuItem['available']) {
                $hydratedRecs[] = [
                    'menu_item' => $menuItem,
                    'size' => strtoupper((string) ($rec['size'] ?? 'M')),
                    'ice' => strtoupper((string) ($rec['ice'] ?? 'LESS')),
                    'sugar_percent' => max(0, min(100, (int) ($rec['sugar_percent'] ?? 50))),
                    'reason' => (string) ($rec['reason'] ?? $menuItem['description']),
                ];
            }
        }

        if ($intent === 'recommend_menu') {
            $calculation = OrderService::calculateCart($currentCart, $orderType, $customerId);
            $upsell = MenuService::getUpsellSuggestions($calculation['items'], $customerId);
        } else {
            $mergedItems = $intent === 'replace_cart' ? $parsedItems : array_merge($currentCart, $parsedItems);
            $calculation = OrderService::calculateCart($mergedItems, $orderType, $customerId);
            $upsell = MenuService::getUpsellSuggestions($calculation['items'], $customerId);
        }

        PolicyEngine::logAudit([
            'actor_id' => $actorId,
            'source' => 'ai_voice',
            'tool_name' => $intent === 'recommend_menu' ? 'search_menu' : 'add_to_cart',
            'arguments' => ['transcript' => $transcript, 'intent' => $intent, 'parsed_items_count' => count($parsedItems)],
            'policy_decision' => 'allowed',
            'risk_level' => 'low',
            'result_summary' => $intent === 'recommend_menu'
                ? 'Tư vấn ' . count($hydratedRecs) . ' món phù hợp (' . $llm['mode'] . ')'
                : 'Nhận diện ' . count($parsedItems) . ' dòng món (' . $llm['mode'] . ')',
            'duration_ms' => (int) round((microtime(true) - $start) * 1000),
        ]);

        return [
            'blocked' => false,
            'transcript' => $transcript,
            'ai_structured_output' => [
                'intent' => $intent,
                'order_type' => $orderType,
                'items' => $parsedItems,
                'recommendations' => $hydratedRecs,
                'markdown_reply' => $parsed['markdown_reply'] ?? '',
                'requires_clarification' => (bool) ($parsed['requires_clarification'] ?? false),
                'clarification_question' => $parsed['clarification_question'] ?? null,
            ],
            'assistant_note' => $parsed['assistant_note'] ?? 'Đã xử lý yêu cầu thành công.',
            'cart' => $calculation,
            'upsell' => $upsell,
            'meta' => [
                'mode' => $llm['mode'],
                'model' => $llm['model'],
                'duration_ms' => (int) round((microtime(true) - $start) * 1000),
            ],
        ];
    }

    private static function offlineVoiceRegexFallback(string $transcript): array
    {
        $norm = MenuService::normalizeVi($transcript);
        $items = [];
        $orderType = str_contains($norm, 'mang di') || str_contains($norm, 'mang ve') ? 'takeaway' : 'dine_in';

        if (str_contains($norm, 'bac xiu')) {
            if (str_contains($norm, 'it da') && str_contains($norm, 'khong da')) {
                $items[] = ['product_id' => 'BAC_XIU', 'size' => 'M', 'quantity' => 1, 'ice' => 'LESS', 'sugar_percent' => 100];
                $items[] = ['product_id' => 'BAC_XIU', 'size' => 'M', 'quantity' => 1, 'ice' => 'NONE', 'sugar_percent' => 100];
            } else {
                $items[] = ['product_id' => 'BAC_XIU', 'size' => 'M', 'quantity' => 1, 'ice' => str_contains($norm, 'it da') ? 'LESS' : 'NORMAL', 'sugar_percent' => 100];
            }
        }
        if (str_contains($norm, 'tra dao')) {
            $size = str_contains($norm, 'size l') ? 'L' : 'M';
            $sugar = str_contains($norm, '50') ? 50 : 100;
            $items[] = ['product_id' => 'TRA_DAO', 'size' => $size, 'quantity' => 1, 'ice' => 'NORMAL', 'sugar_percent' => $sugar];
        }
        if (str_contains($norm, 'ca phe sua')) {
            $items[] = ['product_id' => 'CA_PHE_SUA', 'size' => 'M', 'quantity' => 1, 'ice' => 'NORMAL', 'sugar_percent' => 100];
        }
        if (str_contains($norm, 'ca phe den')) {
            $items[] = ['product_id' => 'CA_PHE_DEN', 'size' => 'M', 'quantity' => 1, 'ice' => 'NORMAL', 'sugar_percent' => 100];
        }
        if (str_contains($norm, 'croissant')) {
            $items[] = ['product_id' => 'CROISSANT', 'size' => 'M', 'quantity' => 1, 'ice' => 'NONE', 'sugar_percent' => 100];
        }

        return [
            'intent' => empty($items) ? 'clarify' : 'add_items_to_cart',
            'order_type' => $orderType,
            'items' => $items,
            'requires_clarification' => empty($items),
            'clarification_question' => empty($items) ? '[Offline Mode] Chưa nhận ra tên món, bạn vui lòng chọn chạm trên màn hình.' : null,
            'assistant_note' => '[Offline Fallback] Đã phân tích đơn bằng bộ quy tắc cục bộ khi AI không khả dụng.',
        ];
    }

    /**
     * Section 6: AI Smart Menu Assistant (Allergen-safe RAG + Recommendation)
     */
    public static function consultSmartMenu(string $query, ?string $customerId = null, string $actorId = 'cashier_01'): array
    {
        $norm = MenuService::normalizeVi($query);
        $customer = Customer::find($customerId);
        $excludeAllergens = $customer ? $customer['allergies'] : [];
        if (str_contains($norm, 'khong sua') || str_contains($norm, 'di ung sua') || str_contains($norm, 'lactose')) {
            $excludeAllergens[] = 'dairy';
        }
        if (str_contains($norm, 'khong trung') || str_contains($norm, 'di ung trung')) {
            $excludeAllergens[] = 'egg';
        }
        if (str_contains($norm, 'khong caffeine') || str_contains($norm, 'mat ngu') || str_contains($norm, 'huyet ap') || str_contains($norm, 'tim mach') || str_contains($norm, 'mang thai')) {
            $excludeAllergens[] = 'caffeine';
        }
        $excludeAllergens = array_values(array_unique($excludeAllergens));

        $maxPrice = null;
        if (preg_match('/duoi\s*(\d+)[.,]?(\d*)/i', $norm, $m)) {
            $num = (float) ($m[1] . ($m[2] !== '' ? '.' . $m[2] : ''));
            $maxPrice = $num < 1000 ? (int) round($num * 1000) : (int) round($num);
        }

        $allMenu = MenuItem::all(true);
        $safeMenu = array_values(array_filter($allMenu, function ($m) use ($maxPrice, $excludeAllergens) {
            if ($maxPrice !== null && $m['price_m_vnd'] > $maxPrice) {
                return false;
            }
            if (!empty($excludeAllergens) && !empty(array_intersect($excludeAllergens, $m['allergens']))) {
                return false;
            }
            return true;
        }));

        $llm = DeepSeekClient::chat([
            'response_format' => 'json_object',
            'temperature' => 0.2,
            'messages' => [
                [
                    'role' => 'system',
                    'content' => "Bạn là AI Smart Menu & Barista Consultant chuyên nghiệp của quán cà phê.\nLuôn chủ động phân tích và đề xuất ngay 2-4 món CÓ THẬT phù hợp nhất từ danh sách bên dưới (KHÔNG từ chối cứng nhắc, KHÔNG tự bịa món).\nNếu khách đề cập vấn đề sức khỏe (huyết áp cao, tiểu đường, mất ngủ), hãy đề xuất món không caffeine hoặc ít ngọt kèm gợi ý chỉnh đường (0%-30%) và đá.\nDanh sách món hợp lệ:\n"
                        . json_encode(array_map(fn ($m) => [
                            'id' => $m['id'],
                            'name' => $m['name'],
                            'price_m_vnd' => $m['price_m_vnd'],
                            'taste_tags' => $m['taste_tags'],
                            'description' => $m['description'],
                        ], $safeMenu), JSON_UNESCAPED_UNICODE)
                        . "\nTrả về JSON: {\"summary\": \"Lời tư vấn chi tiết dạng Markdown rõ ràng\", \"recommendations\": [{\"product_id\": \"ID\", \"reason\": \"Lý do & gợi ý % đường/đá\"}]}",
                ],
                ['role' => 'user', 'content' => $query],
            ],
        ]);

        $recs = [];
        $summary = 'Dưới đây là các món phù hợp nhất trong menu hiện tại:';

        if ($llm['mode'] === 'offline_fallback') {
            $scored = MenuService::searchMenu($query, $maxPrice, null, $excludeAllergens);
            foreach (array_slice($scored, 0, 3) as $item) {
                $recs[] = ['menu_item' => $item, 'reason' => $item['description']];
            }
        } else {
            $parsed = json_decode($llm['content'], true) ?: [];
            $summary = (string) ($parsed['summary'] ?? $summary);
            $byId = [];
            foreach ($safeMenu as $m) {
                $byId[$m['id']] = $m;
            }
            foreach ($parsed['recommendations'] ?? [] as $r) {
                $pid = (string) ($r['product_id'] ?? '');
                if (isset($byId[$pid])) {
                    $recs[] = ['menu_item' => $byId[$pid], 'reason' => (string) ($r['reason'] ?? $byId[$pid]['description'])];
                }
            }
        }

        PolicyEngine::logAudit([
            'actor_id' => $actorId,
            'source' => 'smart_menu',
            'tool_name' => 'search_menu',
            'arguments' => ['query' => $query, 'excluded_allergens' => $excludeAllergens, 'max_price' => $maxPrice],
            'policy_decision' => 'allowed',
            'risk_level' => 'read',
            'result_summary' => 'Đề xuất ' . count($recs) . ' món hợp lệ',
        ]);

        return [
            'query' => $query,
            'excluded_allergens' => $excludeAllergens,
            'summary' => $summary,
            'recommendations' => $recs,
            'safety_note' => !empty($excludeAllergens) ? 'Đã lọc tự động thành phần dị ứng: ' . implode(', ', $excludeAllergens) : null,
        ];
    }

    /**
     * Section 11: AI Manager Agent (Multi-step Function Calling over 17 Tools + Generative UI)
     */
    public static function runManagerAgent(string $prompt, string $actorId = 'owner_01'): array
    {
        $start = microtime(true);
        $inj = PolicyEngine::detectPromptInjection($prompt);
        if ($inj['flagged']) {
            PolicyEngine::logAudit([
                'actor_id' => $actorId,
                'source' => 'ai_manager',
                'tool_name' => 'governance.prompt_injection_guard',
                'arguments' => ['prompt' => $prompt],
                'policy_decision' => 'blocked_prompt_injection',
                'risk_level' => 'high',
                'result_summary' => $inj['reason'],
            ]);
            return [
                'status' => 'FAILED',
                'outputs' => [['type' => 'alert', 'severity' => 'critical', 'title' => 'Chặn Prompt Injection', 'message' => $inj['reason']]],
                'tool_calls' => [],
                'sql_queries' => [],
            ];
        }

        $actor = PolicyEngine::resolveUser($actorId);
        $messages = [
            [
                'role' => 'system',
                'content' => "Bạn là AI Manager Assistant của quán cà phê (đang phục vụ {$actor['name']}, role={$actor['role']}).\n"
                    . "Luôn gọi các Tool được cung cấp để lấy số liệu THẬT từ SQLite (không bịa số liệu).\n"
                    . "Nếu câu hỏi liên quan thống kê SQL tùy biến -> dùng `query_analytics_sql`.\n"
                    . "Nếu liên quan doanh thu hôm nay, lợi nhuận, gian lận, nhân sự -> dùng `get_sales_report`, `get_product_margin`, `forecast_inventory`.\n"
                    . "Nếu người dùng muốn tạo đơn nhập nguyên liệu -> gọi `draft_purchase_order`.\n"
                    . "Trả lời bằng Tiếng Việt rõ ràng, súc tích dạng Markdown có tiêu đề và bullet.",
            ],
            ['role' => 'user', 'content' => $prompt],
        ];

        $schemas = ToolRegistry::openAiSchemas();
        $toolTraces = [];
        $sqlQueries = [];
        $blocks = [];
        $finalText = '';
        $hasApproval = false;

        for ($round = 0; $round < 4; $round++) {
            $llm = DeepSeekClient::chat([
                'messages' => $messages,
                'tools' => $schemas,
                'temperature' => 0.15,
            ]);

            if ($llm['mode'] === 'offline_fallback') {
                $sales = ToolGateway::invoke('get_sales_report', [], $actorId, 'ai_manager');
                $toolTraces[] = ['tool_name' => 'get_sales_report', 'status' => $sales['status'], 'policy_decision' => $sales['policy_decision']];
                $finalText = "### Chế độ Offline Fallback\n\nHệ thống đang tắt kết nối LLM, sử dụng dữ liệu trực tiếp từ Service nội bộ.";
                if ($sales['status'] === 'executed' && $sales['data']) {
                    $blocks[] = ['type' => 'json_summary', 'title' => 'Dữ liệu bán hàng hôm nay', 'data' => $sales['data']['sales'] ?? []];
                }
                break;
            }

            if (empty($llm['tool_calls'])) {
                $finalText = $llm['content'];
                break;
            }

            $messages[] = [
                'role' => 'assistant',
                'content' => $llm['content'] !== '' ? $llm['content'] : null,
                'tool_calls' => $llm['tool_calls'],
            ];

            foreach ($llm['tool_calls'] as $tc) {
                $tName = (string) ($tc['function']['name'] ?? '');
                $tArgs = json_decode((string) ($tc['function']['arguments'] ?? '{}'), true) ?: [];
                $gw = ToolGateway::invoke($tName, $tArgs, $actorId, 'ai_manager');
                $toolTraces[] = [
                    'tool_name' => $tName,
                    'arguments' => $tArgs,
                    'status' => $gw['status'],
                    'policy_decision' => $gw['policy_decision'],
                    'reason' => $gw['reason'],
                ];

                if ($gw['status'] === 'executed' && is_array($gw['data'])) {
                    if ($tName === 'query_analytics_sql' && isset($gw['data']['sql'])) {
                        $sqlQueries[] = $gw['data']['sql'];
                        if (!empty($gw['data']['rows'])) {
                            $blocks[] = [
                                'type' => 'table',
                                'title' => 'Kết quả Text-to-SQL (' . count($gw['data']['rows']) . ' dòng)',
                                'columns' => $gw['data']['columns'],
                                'rows' => $gw['data']['rows'],
                            ];
                        }
                    } elseif ($tName === 'get_product_margin' && !empty($gw['data']['margins'])) {
                        $blocks[] = [
                            'type' => 'table',
                            'title' => 'Phân tích Biên lợi nhuận gộp theo món',
                            'columns' => ['name', 'category', 'price_m_vnd', 'cost_vnd', 'gross_profit_vnd', 'margin_pct'],
                            'rows' => $gw['data']['margins'],
                        ];
                    } elseif ($tName === 'forecast_inventory' && !empty($gw['data']['forecasts'])) {
                        $blocks[] = [
                            'type' => 'table',
                            'title' => 'Dự báo tiêu hao nguyên liệu',
                            'columns' => ['name', 'stock_qty', 'unit', 'hours_remaining', 'risk', 'suggested_restock_qty'],
                            'rows' => $gw['data']['forecasts'],
                        ];
                    }
                } elseif ($gw['status'] === 'awaiting_approval' && isset($gw['approval'])) {
                    $hasApproval = true;
                    $blocks[] = [
                        'type' => 'approval',
                        'approval' => $gw['approval'],
                        'message' => $gw['reason'],
                    ];
                } elseif ($gw['status'] === 'denied') {
                    $blocks[] = [
                        'type' => 'alert',
                        'severity' => 'critical',
                        'title' => "Policy / RBAC từ chối ($tName)",
                        'message' => $gw['reason'],
                    ];
                }

                $messages[] = [
                    'role' => 'tool',
                    'tool_call_id' => $tc['id'],
                    'name' => $tName,
                    'content' => substr(json_encode($gw['status'] === 'executed' ? $gw['data'] : ['status' => $gw['status'], 'reason' => $gw['reason']], JSON_UNESCAPED_UNICODE), 0, 10000),
                ];
            }
        }

        if ($finalText !== '') {
            array_unshift($blocks, ['type' => 'text', 'content' => $finalText]);
        }

        return [
            'status' => $hasApproval ? 'AWAITING_APPROVAL' : 'COMPLETED',
            'actor' => $actor,
            'outputs' => $blocks,
            'tool_calls' => $toolTraces,
            'sql_queries' => $sqlQueries,
            'duration_ms' => (int) round((microtime(true) - $start) * 1000),
        ];
    }
}
