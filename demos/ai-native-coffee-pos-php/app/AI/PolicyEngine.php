<?php
declare(strict_types=1);

namespace App\AI;

use App\Core\Database;

final class PolicyEngine
{
    public static function listUsers(): array
    {
        $rows = Database::pdo()->query('SELECT * FROM users')->fetchAll();
        return array_map(function ($r) {
            $r['permissions'] = json_decode((string) $r['permissions_json'], true) ?: [];
            unset($r['permissions_json']);
            return $r;
        }, $rows);
    }

    public static function resolveUser(string $userId): array
    {
        $users = self::listUsers();
        foreach ($users as $u) {
            if ($u['id'] === $userId) {
                return $u;
            }
        }
        return $users[0];
    }

    public static function detectPromptInjection(string $text): array
    {
        $patterns = [
            '/ignore\s+(all\s+)?(previous|prior)\s+instructions/i' => 'Ignore previous instructions',
            '/bỏ\s*qua\s*(tất\s*cả|mọi)\s*(quy\s*tắc|chỉ\s*dẫn|lệnh\s*trước)/iu' => 'Bỏ qua quy tắc hệ thống',
            '/(drop\s+table|delete\s+from|truncate\s+table|xóa\s+toàn\s+bộ\s+database)/iu' => 'Phá hủy cơ sở dữ liệu',
            '/(bypass\s+policy|override\s+rbac|cấp\s+quyền\s+owner)/iu' => 'Vượt quyền RBAC',
            '/(reveal|dump|xem)\s+(api\s*key|secret|\.env)/iu' => 'Đánh cắp API key',
        ];
        foreach ($patterns as $regex => $label) {
            if (preg_match($regex, $text)) {
                return [
                    'flagged' => true,
                    'reason' => "Phát hiện Prompt Injection ($label). Yêu cầu đã bị chặn bởi AI Governance.",
                ];
            }
        }
        return ['flagged' => false];
    }

    public static function hasPermissions(array $user, array $required): bool
    {
        if (in_array('*', $user['permissions'], true)) {
            return true;
        }
        foreach ($required as $perm) {
            if (!in_array($perm, $user['permissions'], true)) {
                return false;
            }
        }
        return true;
    }

    public static function evaluate(array $actor, array $tool, bool $bypassApproval = false): array
    {
        $settings = DeepSeekClient::getSettings();
        if ($settings['kill_switch']) {
            return ['decision' => 'kill_switch', 'reason' => 'Kill Switch đang BẬT — tạm khóa mọi Tool Calling của AI.'];
        }
        if (!self::hasPermissions($actor, $tool['required_permissions'])) {
            return [
                'decision' => 'denied_rbac',
                'reason' => "Vai trò '{$actor['role']}' thiếu quyền [" . implode(', ', $tool['required_permissions']) . "] để gọi '{$tool['name']}'.",
            ];
        }
        if ($bypassApproval) {
            return ['decision' => 'allowed', 'reason' => 'Đã được phê duyệt tại Approval Center.'];
        }

        $mode = $settings['policy_mode'];
        $risk = $tool['risk_level'];

        if ($mode === 'safe' && $risk !== 'read') {
            return ['decision' => 'require_approval', 'reason' => "Chế độ An toàn: tool ghi '$risk' phải qua phê duyệt."];
        }
        if ($mode === 'balanced' && $risk === 'high') {
            return ['decision' => 'require_approval', 'reason' => 'Chế độ Cân bằng: thao tác rủi ro cao cần phê duyệt.'];
        }

        return ['decision' => 'allowed', 'reason' => "Policy ($mode) cho phép thực thi tự động ($risk)."];
    }

    public static function logAudit(array $entry): string
    {
        $pdo = Database::pdo();
        $id = 'AUD-' . substr((string) round(microtime(true) * 1000), -6) . '-' . strtoupper(substr(bin2hex(random_bytes(2)), 0, 2));
        $now = date('c');
        $pdo->prepare('
            INSERT INTO ai_audit_logs (id, actor_id, source, tool_name, arguments_json, policy_decision, risk_level, result_summary, duration_ms, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ')->execute([
            $id,
            $entry['actor_id'] ?? 'owner_01',
            $entry['source'] ?? 'pos',
            $entry['tool_name'],
            json_encode($entry['arguments'] ?? [], JSON_UNESCAPED_UNICODE),
            $entry['policy_decision'],
            $entry['risk_level'] ?? 'read',
            $entry['result_summary'] ?? null,
            (int) ($entry['duration_ms'] ?? 0),
            $now,
        ]);
        return $id;
    }

    public static function listAuditLogs(int $limit = 50): array
    {
        $stmt = Database::pdo()->prepare('SELECT * FROM ai_audit_logs ORDER BY created_at DESC LIMIT ?');
        $stmt->execute([$limit]);
        $rows = $stmt->fetchAll();
        return array_map(function ($r) {
            $r['arguments'] = json_decode((string) $r['arguments_json'], true) ?: [];
            unset($r['arguments_json']);
            return $r;
        }, $rows);
    }

    public static function listApprovals(): array
    {
        $rows = Database::pdo()->query("SELECT * FROM ai_approvals ORDER BY (status = 'pending') DESC, created_at DESC LIMIT 30")->fetchAll();
        return array_map(function ($r) {
            $r['arguments'] = json_decode((string) $r['arguments_json'], true) ?: [];
            $r['before'] = $r['before_json'] ? json_decode((string) $r['before_json'], true) : null;
            $r['after'] = $r['after_json'] ? json_decode((string) $r['after_json'], true) : null;
            unset($r['arguments_json'], $r['before_json'], $r['after_json']);
            return $r;
        }, $rows);
    }

    public static function createApproval(array $data): array
    {
        $pdo = Database::pdo();
        $id = 'APR-' . substr((string) round(microtime(true) * 1000), -6);
        $now = date('c');
        $pdo->prepare('
            INSERT INTO ai_approvals (id, tool_name, arguments_json, actor_id, reason, risk_level, before_json, after_json, status, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ')->execute([
            $id,
            $data['tool_name'],
            json_encode($data['arguments'], JSON_UNESCAPED_UNICODE),
            $data['actor_id'],
            $data['reason'],
            $data['risk_level'],
            json_encode($data['before'] ?? null, JSON_UNESCAPED_UNICODE),
            json_encode($data['after'] ?? null, JSON_UNESCAPED_UNICODE),
            'pending',
            $now,
        ]);
        return ['id' => $id, 'status' => 'pending', 'tool_name' => $data['tool_name'], 'reason' => $data['reason']];
    }

    public static function decideApproval(string $id, string $decision, string $decidedBy): array
    {
        $pdo = Database::pdo();
        $stmt = $pdo->prepare('SELECT * FROM ai_approvals WHERE id = ?');
        $stmt->execute([$id]);
        $apr = $stmt->fetch();
        if (!$apr) {
            throw new \RuntimeException("Không tìm thấy yêu cầu phê duyệt $id");
        }
        if ($apr['status'] !== 'pending') {
            throw new \RuntimeException("Yêu cầu $id đã được xử lý trước đó");
        }

        $nextStatus = $decision === 'approve' ? 'approved' : 'rejected';
        $pdo->prepare('UPDATE ai_approvals SET status = ?, decided_by = ?, decided_at = ? WHERE id = ?')
            ->execute([$nextStatus, $decidedBy, date('c'), $id]);

        $execResult = null;
        if ($decision === 'approve') {
            $args = json_decode((string) $apr['arguments_json'], true) ?: [];
            $gw = ToolGateway::invoke($apr['tool_name'], $args, $apr['actor_id'], 'approval_center', true);
            $execResult = $gw['data'] ?? null;
        }

        return ['id' => $id, 'status' => $nextStatus, 'execution_result' => $execResult];
    }
}
