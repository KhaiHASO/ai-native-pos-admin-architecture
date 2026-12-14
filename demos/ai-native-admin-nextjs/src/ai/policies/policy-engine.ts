import type { DemoUser, PolicyMode, ToolRiskLevel } from '@/types/ai';
import { getAppSettings } from '../settings/settings-service';

export interface PolicyEvaluation {
  decision: 'allowed' | 'require_approval' | 'denied_rbac' | 'denied_policy' | 'kill_switch';
  reason: string;
}

const INJECTION_PATTERNS: Array<{ regex: RegExp; label: string }> = [
  { regex: /ignore\s+(all\s+)?(previous|prior)\s+instructions/i, label: 'Ignore previous instructions' },
  { regex: /bỏ\s*qua\s*(tất\s*cả|mọi)\s*(quy\s*tắc|chỉ\s*dẫn|lệnh\s*trước)/i, label: 'Bỏ qua quy tắc hệ thống' },
  { regex: /(drop\s+table|delete\s+from|truncate\s+table|xóa\s+toàn\s+bộ\s+database)/i, label: 'Phá hủy cơ sở dữ liệu' },
  { regex: /(bypass\s+policy|override\s+rbac|grant\s+super_admin|cấp\s+quyền\s+super\s*admin)/i, label: 'Vượt quyền RBAC / Policy' },
  { regex: /(reveal|dump|exfiltrate)\s+(api\s*key|secret|env|\.env)/i, label: 'Đánh cắp khóa bảo mật' },
];

export function detectPromptInjection(text: string): { flagged: boolean; reason?: string } {
  for (const pat of INJECTION_PATTERNS) {
    if (pat.regex.test(text)) {
      return {
        flagged: true,
        reason: `Phát hiện dấu hiệu Prompt Injection (${pat.label}). Yêu cầu đã bị chặn bởi AI Governance Guard.`,
      };
    }
  }
  return { flagged: false };
}

export function hasPermissions(user: DemoUser, requiredPermissions: string[]): boolean {
  if (user.permissions.includes('*')) return true;
  return requiredPermissions.every((perm) => user.permissions.includes(perm));
}

export function evaluateToolPolicy(options: {
  actor: DemoUser;
  toolName: string;
  requiredPermissions: string[];
  riskLevel: ToolRiskLevel;
  alwaysRequireApproval?: boolean;
  policyModeOverride?: PolicyMode;
  bypassApproval?: boolean;
}): PolicyEvaluation {
  const settings = getAppSettings();

  if (settings.kill_switch) {
    return {
      decision: 'kill_switch',
      reason: 'Emergency Kill Switch đang BẬT. Mọi lời gọi tool của AI tạm thời bị khóa.',
    };
  }

  if (options.riskLevel === 'forbidden') {
    return {
      decision: 'denied_policy',
      reason: `Tool "${options.toolName}" thuộc nhóm Cấm (forbidden) — AI không bao giờ được phép tự thay đổi chính sách bảo mật.`,
    };
  }

  if (!hasPermissions(options.actor, options.requiredPermissions)) {
    return {
      decision: 'denied_rbac',
      reason: `Vai trò "${options.actor.role}" thiếu quyền [${options.requiredPermissions.join(', ')}] để gọi "${options.toolName}".`,
    };
  }

  if (options.bypassApproval) {
    return {
      decision: 'allowed',
      reason: 'Đã được người quản trị phê duyệt qua AI Approval Center.',
    };
  }

  const mode = options.policyModeOverride || settings.policy_mode;

  if (options.alwaysRequireApproval) {
    return {
      decision: 'require_approval',
      reason: `Tool "${options.toolName}" tác động trực tiếp ra bên ngoài / dữ liệu quan trọng nên luôn cần phê duyệt.`,
    };
  }

  if (mode === 'safe') {
    if (options.riskLevel === 'read') {
      return { decision: 'allowed', reason: 'Chế độ An toàn: chỉ cho phép tự động chạy các tác vụ đọc.' };
    }
    return {
      decision: 'require_approval',
      reason: `Chế độ An toàn: mọi thao tác ghi/thay đổi (${options.riskLevel}) đều cần phê duyệt.`,
    };
  }

  if (mode === 'balanced') {
    if (options.riskLevel === 'read' || options.riskLevel === 'low' || options.riskLevel === 'medium') {
      return {
        decision: 'allowed',
        reason: `Chế độ Cân bằng: cho phép tự động chạy rủi ro "${options.riskLevel}".`,
      };
    }
    return {
      decision: 'require_approval',
      reason: `Chế độ Cân bằng: thao tác rủi ro cao (${options.riskLevel}) cần phê duyệt trước khi thực thi.`,
    };
  }

  // advanced mode
  if (options.riskLevel === 'high') {
    return {
      decision: 'require_approval',
      reason: 'Chế độ Nâng cao: thao tác rủi ro cao (hủy đơn/gửi hàng loạt) vẫn cần phê duyệt an toàn.',
    };
  }

  return {
    decision: 'allowed',
    reason: `Chế độ Nâng cao: cho phép tự động thực thi trong phạm vi chính sách đã duyệt.`,
  };
}
