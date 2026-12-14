<?php
declare(strict_types=1);

namespace App\Services;

use App\Core\Database;
use App\Models\MenuItem;

final class MenuService
{
    public static function normalizeVi(string $text): string
    {
        $text = mb_strtolower($text, 'UTF-8');
        $map = [
            'à' => 'a', 'á' => 'a', 'ạ' => 'a', 'ả' => 'a', 'ã' => 'a', 'â' => 'a', 'ầ' => 'a', 'ấ' => 'a', 'ậ' => 'a', 'ẩ' => 'a', 'ẫ' => 'a', 'ă' => 'a', 'ằ' => 'a', 'ắ' => 'a', 'ặ' => 'a', 'ẳ' => 'a', 'ẵ' => 'a',
            'è' => 'e', 'é' => 'e', 'ẹ' => 'e', 'ẻ' => 'e', 'ẽ' => 'e', 'ê' => 'e', 'ề' => 'e', 'ế' => 'e', 'ệ' => 'e', 'ể' => 'e', 'ễ' => 'e',
            'ì' => 'i', 'í' => 'i', 'ị' => 'i', 'ỉ' => 'i', 'ĩ' => 'i',
            'ò' => 'o', 'ó' => 'o', 'ọ' => 'o', 'ỏ' => 'o', 'õ' => 'o', 'ô' => 'o', 'ồ' => 'o', 'ố' => 'o', 'ộ' => 'o', 'ổ' => 'o', 'ỗ' => 'o', 'ơ' => 'o', 'ờ' => 'o', 'ớ' => 'o', 'ợ' => 'o', 'ở' => 'o', 'ỡ' => 'o',
            'ù' => 'u', 'ú' => 'u', 'ụ' => 'u', 'ủ' => 'u', 'ũ' => 'u', 'ư' => 'u', 'ừ' => 'u', 'ứ' => 'u', 'ự' => 'u', 'ử' => 'u', 'ữ' => 'u',
            'ỳ' => 'y', 'ý' => 'y', 'ỵ' => 'y', 'ỷ' => 'y', 'ỹ' => 'y',
            'đ' => 'd',
        ];
        return strtr($text, $map);
    }

    public static function searchMenu(string $query = '', ?int $maxPriceVnd = null, ?string $category = null, array $excludeAllergens = []): array
    {
        $items = MenuItem::all();
        $normQuery = self::normalizeVi(trim($query));
        $tokens = array_values(array_filter(preg_split('/\s+/', $normQuery) ?: [], fn ($t) => strlen($t) >= 2));

        $results = [];
        foreach ($items as $item) {
            if ($category && $category !== 'Tất cả' && $item['category'] !== $category) {
                continue;
            }
            if ($maxPriceVnd !== null && $item['price_m_vnd'] > $maxPriceVnd) {
                continue;
            }
            if (!empty($excludeAllergens) && !empty(array_intersect($excludeAllergens, $item['allergens']))) {
                continue;
            }

            $haystack = self::normalizeVi($item['name'] . ' ' . $item['category'] . ' ' . $item['taste_tags'] . ' ' . $item['description']);
            $score = 0;
            foreach ($tokens as $tok) {
                if (str_contains($haystack, $tok)) {
                    $score += 10;
                }
            }
            if ($normQuery === '' || $score > 0) {
                $item['match_score'] = $score;
                $results[] = $item;
            }
        }

        usort($results, fn ($a, $b) => $b['match_score'] <=> $a['match_score'] ?: $a['price_m_vnd'] <=> $b['price_m_vnd']);
        return $results;
    }

    public static function checkAvailability(string $menuItemId): array
    {
        $item = MenuItem::find($menuItemId);
        if (!$item) {
            return ['found' => false, 'available' => false, 'reason' => 'Không tìm thấy món'];
        }
        $recipe = MenuItem::getRecipe($menuItemId);
        $missing = [];
        foreach ($recipe as $r) {
            if ((float) $r['stock_qty'] < (float) $r['qty_per_m']) {
                $missing[] = $r['ingredient_name'];
            }
        }
        $isAvailable = $item['available'] && count($missing) === 0;
        return [
            'found' => true,
            'menu_item_id' => $item['id'],
            'name' => $item['name'],
            'available' => $isAvailable,
            'missing_ingredients' => $missing,
        ];
    }

    public static function getUpsellSuggestions(array $cartItems, ?string $customerId = null): array
    {
        $cartIds = array_map(fn ($i) => $i['product_id'] ?? $i['menu_item_id'] ?? '', $cartItems);
        $hasCoffee = false;
        $hasPastry = false;
        $hasTea = false;

        foreach ($cartItems as $ci) {
            $id = $ci['product_id'] ?? $ci['menu_item_id'] ?? '';
            $item = MenuItem::find($id);
            if (!$item) {
                continue;
            }
            if ($item['category'] === 'Cà phê') {
                $hasCoffee = true;
            } elseif ($item['category'] === 'Bánh') {
                $hasPastry = true;
            } elseif (str_contains($item['category'], 'Trà')) {
                $hasTea = true;
            }
        }

        $suggestions = [];
        if ($hasCoffee && !$hasPastry) {
            $croissant = MenuItem::find('CROISSANT');
            if ($croissant && $croissant['available']) {
                $suggestions[] = [
                    'menu_item' => $croissant,
                    'reason' => 'Khách đang chọn cà phê — gợi ý bánh Croissant bơ Pháp (giảm 10.000đ Combo sáng!).',
                    'promo_hint' => 'COMBO_SANG (-10.000đ)',
                ];
            }
        }
        if ($hasTea && !$hasPastry) {
            $tiramisu = MenuItem::find('TIRAMISU');
            if ($tiramisu && $tiramisu['available']) {
                $suggestions[] = [
                    'menu_item' => $tiramisu,
                    'reason' => 'Kết hợp trà trái cây thanh mát cùng Bánh Tiramisu tăng 25% giá trị đơn.',
                    'promo_hint' => 'Best Pair',
                ];
            }
        }
        if (empty($suggestions)) {
            $peachTea = MenuItem::find('TRA_DAO');
            if ($peachTea && $peachTea['available'] && !in_array('TRA_DAO', $cartIds, true)) {
                $suggestions[] = [
                    'menu_item' => $peachTea,
                    'reason' => 'Món giải nhiệt bán chạy nhất khung giờ hiện tại.',
                    'promo_hint' => 'Best Seller',
                ];
            }
        }

        // Check if any item in cart is unavailable -> propose substitute
        $substitutions = [];
        foreach ($cartIds as $cid) {
            $m = MenuItem::find($cid);
            if ($m && !$m['available']) {
                $alt = $m['category'] === 'Cà phê' ? MenuItem::find('LATTE') : MenuItem::find('TRA_DAO');
                if ($alt && $alt['available']) {
                    $substitutions[] = [
                        'unavailable_item' => $m['name'],
                        'substitute' => $alt,
                        'reason' => "{$m['name']} tạm hết nguyên liệu — đề xuất đổi sang {$alt['name']}.",
                    ];
                }
            }
        }

        return [
            'suggestions' => $suggestions,
            'substitutions' => $substitutions,
            'valid_promotions' => Database::pdo()->query('SELECT * FROM promotions WHERE active = 1')->fetchAll(),
        ];
    }
}
