<?php
declare(strict_types=1);

namespace App\AI;

final class ToolGateway
{
    public static function invoke(
        string $toolName,
        array $args,
        string $actorId,
        string $source = 'ai_agent',
        bool $bypassApproval = false
    ): array {
        $start = microtime(true);
        $tools = ToolRegistry::all();
        $actor = PolicyEngine::resolveUser($actorId);

        if (!isset($tools[$toolName])) {
            return [
                'status' => 'denied',
                'policy_decision' => 'unknown_tool',
                'reason' => "Tool '$toolName' không tồn tại trong Tool Registry.",
                'data' => null,
            ];
        }

        $tool = $tools[$toolName];
        $eval = PolicyEngine::evaluate($actor, $tool, $bypassApproval);
        $duration = (int) round((microtime(true) - $start) * 1000);

        if (in_array($eval['decision'], ['kill_switch', 'denied_rbac'], true)) {
            $auditId = PolicyEngine::logAudit([
                'actor_id' => $actor['id'],
                'source' => $source,
                'tool_name' => $toolName,
                'arguments' => $args,
                'policy_decision' => $eval['decision'],
                'risk_level' => $tool['risk_level'],
                'result_summary' => $eval['reason'],
                'duration_ms' => $duration,
            ]);
            return [
                'status' => 'denied',
                'policy_decision' => $eval['decision'],
                'reason' => $eval['reason'],
                'audit_id' => $auditId,
                'data' => null,
            ];
        }

        if ($eval['decision'] === 'require_approval') {
            $apr = PolicyEngine::createApproval([
                'tool_name' => $toolName,
                'arguments' => $args,
                'actor_id' => $actor['id'],
                'reason' => $eval['reason'],
                'risk_level' => $tool['risk_level'],
                'before' => ['status' => 'not_executed'],
                'after' => $args,
            ]);
            $auditId = PolicyEngine::logAudit([
                'actor_id' => $actor['id'],
                'source' => $source,
                'tool_name' => $toolName,
                'arguments' => $args,
                'policy_decision' => 'require_approval',
                'risk_level' => $tool['risk_level'],
                'result_summary' => "Giữ tại Approval Center ({$apr['id']})",
                'duration_ms' => $duration,
            ]);
            return [
                'status' => 'awaiting_approval',
                'policy_decision' => 'require_approval',
                'reason' => $eval['reason'],
                'approval' => $apr,
                'audit_id' => $auditId,
                'data' => null,
            ];
        }

        $data = ($tool['execute'])($args, $actor);
        $duration = (int) round((microtime(true) - $start) * 1000);
        $auditId = PolicyEngine::logAudit([
            'actor_id' => $actor['id'],
            'source' => $source,
            'tool_name' => $toolName,
            'arguments' => $args,
            'policy_decision' => $bypassApproval ? 'approved_and_executed' : 'allowed',
            'risk_level' => $tool['risk_level'],
            'result_summary' => 'Thành công',
            'duration_ms' => $duration,
        ]);

        return [
            'status' => 'executed',
            'policy_decision' => 'allowed',
            'reason' => $eval['reason'],
            'audit_id' => $auditId,
            'duration_ms' => $duration,
            'data' => $data,
        ];
    }
}
