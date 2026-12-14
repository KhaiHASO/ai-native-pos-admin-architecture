<?php
declare(strict_types=1);

namespace App\AI;

use App\Core\Database;
use App\Core\Env;

final class DeepSeekClient
{
    public static function getSettings(): array
    {
        $rows = Database::pdo()->query('SELECT key, value FROM app_settings')->fetchAll();
        $map = [];
        foreach ($rows as $r) {
            $map[$r['key']] = $r['value'];
        }
        return [
            'policy_mode' => $map['policy_mode'] ?? 'balanced',
            'active_model' => $map['active_model'] ?? Env::get('DEEPSEEK_MODEL', 'deepseek-flash'),
            'kill_switch' => ($map['kill_switch'] ?? 'false') === 'true',
            'ai_offline_mode' => ($map['ai_offline_mode'] ?? 'false') === 'true',
        ];
    }

    public static function updateSettings(array $patch): array
    {
        $pdo = Database::pdo();
        $stmt = $pdo->prepare('INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)');
        if (isset($patch['policy_mode']) && in_array($patch['policy_mode'], ['safe', 'balanced', 'advanced'], true)) {
            $stmt->execute(['policy_mode', $patch['policy_mode']]);
        }
        if (isset($patch['active_model']) && is_string($patch['active_model'])) {
            $stmt->execute(['active_model', $patch['active_model']]);
        }
        if (isset($patch['kill_switch'])) {
            $stmt->execute(['kill_switch', $patch['kill_switch'] ? 'true' : 'false']);
        }
        if (isset($patch['ai_offline_mode'])) {
            $stmt->execute(['ai_offline_mode', $patch['ai_offline_mode'] ? 'true' : 'false']);
        }
        return self::getSettings();
    }

    public static function chat(array $options): array
    {
        $settings = self::getSettings();
        $apiKey = Env::get('DEEPSEEK_API_KEY', '');
        $baseUrl = rtrim((string) Env::get('DEEPSEEK_BASE_URL', 'https://api.deepseek.com'), '/');
        $model = $options['model'] ?? $settings['active_model'] ?? 'deepseek-flash';
        $start = microtime(true);

        if ($settings['ai_offline_mode'] || $apiKey === '') {
            return [
                'mode' => 'offline_fallback',
                'model' => $model,
                'content' => '',
                'tool_calls' => [],
                'duration_ms' => (int) round((microtime(true) - $start) * 1000),
                'usage' => null,
            ];
        }

        $body = [
            'model' => $model,
            'messages' => $options['messages'] ?? [],
            'temperature' => $options['temperature'] ?? 0.15,
            'max_tokens' => max(2048, (int) ($options['max_tokens'] ?? 4096)),
            'reasoning_effort' => str_contains($model, 'pro') ? 'high' : 'low',
        ];

        if (!empty($options['tools'])) {
            $body['tools'] = $options['tools'];
            $body['tool_choice'] = 'auto';
        }
        if (($options['response_format'] ?? 'text') === 'json_object') {
            $body['response_format'] = ['type' => 'json_object'];
        }

        $ch = curl_init($baseUrl . '/v1/chat/completions');
        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 45,
            CURLOPT_HTTPHEADER => [
                'Content-Type: application/json',
                'Authorization: Bearer ' . $apiKey,
            ],
            CURLOPT_POSTFIELDS => json_encode($body, JSON_UNESCAPED_UNICODE),
        ]);

        $raw = curl_exec($ch);
        $httpCode = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $curlErr = curl_error($ch);
        unset($ch);

        if ($raw === false || $curlErr !== '') {
            throw new \RuntimeException('DeepSeek kết nối lỗi: ' . $curlErr);
        }
        if ($httpCode >= 400) {
            throw new \RuntimeException("DeepSeek API lỗi ($httpCode): " . substr((string) $raw, 0, 300));
        }

        $json = json_decode((string) $raw, true);
        $msg = $json['choices'][0]['message'] ?? [];

        return [
            'mode' => 'live_deepseek',
            'model' => $json['model'] ?? $model,
            'content' => (string) ($msg['content'] ?? ''),
            'tool_calls' => $msg['tool_calls'] ?? [],
            'duration_ms' => (int) round((microtime(true) - $start) * 1000),
            'usage' => $json['usage'] ?? null,
        ];
    }
}
