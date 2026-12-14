<?php
declare(strict_types=1);

namespace App\Core;

use App\AI\ProactiveEngine;

final class EventBus
{
    public static function emit(string $eventType, string $source, array $payload): array
    {
        $pdo = Database::pdo();
        $id = 'EVT-' . substr((string) round(microtime(true) * 1000), -6) . '-' . strtoupper(substr(bin2hex(random_bytes(2)), 0, 3));
        $now = date('c');

        $pdo->prepare('INSERT INTO system_events (id, event_type, source, payload_json, created_at) VALUES (?, ?, ?, ?, ?)')
            ->execute([$id, $eventType, $source, json_encode($payload, JSON_UNESCAPED_UNICODE), $now]);

        $event = [
            'id' => $id,
            'event_type' => $eventType,
            'source' => $source,
            'payload' => $payload,
            'created_at' => $now,
        ];

        $alert = ProactiveEngine::handleEvent($event);

        return ['event' => $event, 'alert' => $alert];
    }

    public static function listRecent(int $limit = 25): array
    {
        $pdo = Database::pdo();
        $stmt = $pdo->prepare('SELECT * FROM system_events ORDER BY created_at DESC LIMIT ?');
        $stmt->execute([$limit]);
        $rows = $stmt->fetchAll();
        return array_map(function ($r) {
            $r['payload'] = json_decode((string) $r['payload_json'], true) ?: [];
            unset($r['payload_json']);
            return $r;
        }, $rows);
    }
}
