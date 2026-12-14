import { NextResponse } from 'next/server';
import { listRegisteredTools } from '@/ai/tools/registry';
import { resolveUserById } from '@/ai/settings/settings-service';
import { hasPermissions } from '@/ai/policies/policy-engine';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const userId = searchParams.get('user_id') || 'admin_01';
  const actor = resolveUserById(userId);

  const tools = listRegisteredTools().map((t) => ({
    name: t.name,
    description: t.description,
    category: t.category,
    risk_level: t.riskLevel,
    required_permissions: t.requiredPermissions,
    allowed_for_actor: t.riskLevel !== 'forbidden' && hasPermissions(actor, t.requiredPermissions),
    always_require_approval: Boolean(t.alwaysRequireApproval),
    idempotent: t.idempotent,
    rollback_supported: t.rollbackSupported,
    parameters: t.parametersJsonSchema,
  }));

  return NextResponse.json({ actor, tools });
}
