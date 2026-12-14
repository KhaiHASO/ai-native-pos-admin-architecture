<div class="space-y-5">
  <div>
    <h1 class="text-lg font-extrabold text-stone-900">Proactive AI Workflows · Approval Center · 17 Tools &amp; 15 Modules</h1>
    <p class="text-xs text-stone-500">
      Mô phỏng các trigger tự động hóa quán cà phê (Mục 13), duyệt yêu cầu rủi ro cao, kiểm tra 17 Tool (Mục 14.1) và nhật ký Audit Log.
    </p>
  </div>

  <!-- Proactive Event Simulator (Section 13) -->
  <div class="rounded-2xl border border-amber-200 bg-white p-4 shadow-sm space-y-2.5">
    <div class="text-xs font-bold text-stone-900">⚡ Mô phỏng Sự kiện Chủ động (Proactive Event Bus — Mục 13):</div>
    <div class="flex flex-wrap gap-2 text-xs">
      <button onclick="emitSimEvent('inventory.low_stock', { ingredient_id: 'ING_CONDENSED_MILK', name: 'Sữa đặc có đường', stock_qty: 900, min_stock_qty: 1500 })" class="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 font-semibold text-amber-900 hover:bg-amber-100">
        Sữa đặc xuống thấp
      </button>
      <button onclick="emitSimEvent('inventory.out_of_stock', { ingredient_id: 'ING_PEACH', name: 'Đào ngâm & Syrup đào' })" class="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 font-semibold text-rose-900 hover:bg-rose-100">
        Hết Đào ngâm → Tự khóa món Trà Đào
      </button>
      <button onclick="emitSimEvent('kds.order_delayed', { order_number: '#025', elapsed_minutes: 8 })" class="rounded-xl border border-stone-300 bg-stone-50 px-3 py-2 font-semibold text-stone-800 hover:bg-stone-100">
        Đơn KDS trễ &gt; 5 phút
      </button>
      <button onclick="emitSimEvent('orders.cancel_spike', { cancelled_count: 4 })" class="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 font-semibold text-rose-900 hover:bg-rose-100">
        Hủy nhiều đơn → Fraud Alert
      </button>
      <button onclick="emitSimEvent('shift.closed', { shift: 'Ca Sáng' })" class="rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 font-semibold text-emerald-900 hover:bg-emerald-100">
        Kết thúc ca → Đối soát
      </button>
    </div>
  </div>

  <div class="grid gap-5 lg:grid-cols-2">
    <!-- Proactive Alerts -->
    <div class="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm space-y-3">
      <div class="text-sm font-bold text-stone-900">Cảnh báo Proactive AI (<?= count($alerts) ?>)</div>
      <div class="space-y-2 max-h-80 overflow-y-auto">
        <?php foreach ($alerts as $a): ?>
          <div class="rounded-xl border p-3 text-xs <?= $a['status'] === 'resolved' ? 'border-stone-200 bg-stone-50 opacity-60' : ($a['severity'] === 'critical' ? 'border-rose-300 bg-rose-50' : 'border-amber-300 bg-amber-50') ?>">
            <div class="flex justify-between font-bold text-stone-900">
              <span><?= htmlspecialchars($a['title'], ENT_QUOTES, 'UTF-8') ?></span>
              <span class="uppercase text-[10px]"><?= $a['severity'] ?> · <?= $a['status'] ?></span>
            </div>
            <p class="mt-1 text-stone-700"><?= htmlspecialchars($a['analysis'], ENT_QUOTES, 'UTF-8') ?></p>
            <?php if ($a['status'] === 'open'): ?>
              <button onclick="resolveAlertItem('<?= $a['id'] ?>')" class="mt-2 rounded-lg bg-white border border-stone-300 px-2.5 py-1 text-[11px] font-semibold">
                Đánh dấu đã xử lý
              </button>
            <?php endif; ?>
          </div>
        <?php endforeach; ?>
      </div>
    </div>

    <!-- Approval Center + Workflows -->
    <div class="space-y-4">
      <div class="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm space-y-2.5">
        <div class="text-sm font-bold text-stone-900">AI Approval Center (<?= count($approvals) ?>)</div>
        <?php if (empty($approvals)): ?>
          <div class="text-xs text-stone-500">Chưa có yêu cầu chờ duyệt. Bật Policy <b>An toàn (Safe)</b> và thử tạo đơn nhập hàng hoặc gọi món.</div>
        <?php else: ?>
          <?php foreach ($approvals as $apr): ?>
            <div class="rounded-xl border border-amber-300 bg-amber-50/50 p-3 text-xs space-y-1.5">
              <div class="flex justify-between font-bold">
                <span class="font-mono text-amber-900"><?= htmlspecialchars($apr['tool_name'], ENT_QUOTES, 'UTF-8') ?></span>
                <span class="uppercase text-[10px]"><?= $apr['status'] ?></span>
              </div>
              <div><?= htmlspecialchars($apr['reason'], ENT_QUOTES, 'UTF-8') ?></div>
              <?php if ($apr['status'] === 'pending'): ?>
                <div class="flex gap-2 pt-1">
                  <button onclick="decideApproval('<?= $apr['id'] ?>', 'approve')" class="rounded-lg bg-emerald-700 px-3 py-1 font-bold text-white">Phê duyệt</button>
                  <button onclick="decideApproval('<?= $apr['id'] ?>', 'reject')" class="rounded-lg bg-white border border-rose-300 px-3 py-1 font-bold text-rose-700">Từ chối</button>
                </div>
              <?php endif; ?>
            </div>
          <?php endforeach; ?>
        <?php endif; ?>
      </div>

      <div class="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm space-y-2">
        <div class="text-sm font-bold text-stone-900">Event-Driven Workflows (Mục 13)</div>
        <?php foreach ($workflows as $wf): ?>
          <div class="rounded-xl border border-stone-100 bg-stone-50 px-3 py-2 text-xs">
            <div class="font-bold text-stone-900"><?= htmlspecialchars($wf['name'], ENT_QUOTES, 'UTF-8') ?></div>
            <div class="text-[11px] text-stone-600">Trigger: <code><?= htmlspecialchars($wf['trigger_type'], ENT_QUOTES, 'UTF-8') ?></code> → <?= htmlspecialchars($wf['action_label'], ENT_QUOTES, 'UTF-8') ?></div>
          </div>
        <?php endforeach; ?>
      </div>
    </div>
  </div>

  <!-- 17 Registered Tools Table (Section 14.1) -->
  <div class="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm space-y-2">
    <div class="text-sm font-bold text-stone-900">Tool Registry (16 Tools chuẩn Mục 14.1 + Text-to-SQL)</div>
    <div class="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 text-xs">
      <?php foreach ($tools as $tool): ?>
        <div class="rounded-xl border border-stone-200 p-2.5">
          <div class="flex justify-between font-mono font-bold text-amber-900">
            <span><?= htmlspecialchars($tool['name'], ENT_QUOTES, 'UTF-8') ?></span>
            <span class="rounded bg-stone-100 px-1.5 py-0.2 text-[10px]"><?= $tool['group'] ?> · <?= $tool['risk_level'] ?></span>
          </div>
          <div class="mt-1 text-[11px] text-stone-600"><?= htmlspecialchars($tool['description'], ENT_QUOTES, 'UTF-8') ?></div>
        </div>
      <?php endforeach; ?>
    </div>
  </div>

  <!-- Audit Log -->
  <div class="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm space-y-2">
    <div class="text-sm font-bold text-stone-900">AI Audit Log (Truy vết toàn bộ hành động AI)</div>
    <div class="overflow-x-auto">
      <table class="w-full text-left text-xs">
        <thead class="border-b border-stone-200 bg-stone-50 text-stone-500">
          <tr>
            <th class="px-3 py-2">Tool</th>
            <th class="px-3 py-2">Actor</th>
            <th class="px-3 py-2">Decision</th>
            <th class="px-3 py-2">Tóm tắt</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-stone-100">
          <?php if (empty($auditLogs)): ?>
            <tr><td colspan="4" class="px-3 py-4 text-center text-stone-400">Chưa có log nào.</td></tr>
          <?php else: ?>
            <?php foreach ($auditLogs as $l): ?>
              <tr>
                <td class="px-3 py-2 font-mono font-bold text-amber-900"><?= htmlspecialchars($l['tool_name'], ENT_QUOTES, 'UTF-8') ?></td>
                <td class="px-3 py-2"><?= htmlspecialchars($l['actor_id'], ENT_QUOTES, 'UTF-8') ?></td>
                <td class="px-3 py-2"><span class="rounded-full bg-stone-100 px-2 py-0.5 font-semibold"><?= htmlspecialchars($l['policy_decision'], ENT_QUOTES, 'UTF-8') ?></span></td>
                <td class="px-3 py-2 text-stone-600"><?= htmlspecialchars((string) ($l['result_summary'] ?? ''), ENT_QUOTES, 'UTF-8') ?></td>
              </tr>
            <?php endforeach; ?>
          <?php endif; ?>
        </tbody>
      </table>
    </div>
  </div>
</div>

<script>
async function emitSimEvent(eventType, payload) {
  await apiFetch('/api/events/trigger', {
    method: 'POST',
    body: JSON.stringify({ event_type: eventType, payload }),
  });
  showToast(`Đã phát sự kiện ${eventType}`, 'success');
  setTimeout(() => location.reload(), 500);
}

async function resolveAlertItem(id) {
  await apiFetch(`/api/alerts/${id}/resolve`, { method: 'POST', body: '{}' });
  location.reload();
}

async function decideApproval(id, decision) {
  await apiFetch(`/api/approvals/${id}/decision`, {
    method: 'POST',
    body: JSON.stringify({ decision }),
  });
  showToast(`Đã ${decision === 'approve' ? 'phê duyệt' : 'từ chối'} ${id}`, 'success');
  setTimeout(() => location.reload(), 500);
}
</script>
