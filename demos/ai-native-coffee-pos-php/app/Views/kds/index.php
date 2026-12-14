<div class="space-y-4">
  <div class="flex flex-wrap items-center justify-between gap-3">
    <div>
      <h1 class="text-lg font-extrabold text-stone-900">Barista KDS Station (AI Queue &amp; BOM Deduction)</h1>
      <p class="text-xs text-stone-500">
        Mỗi đơn hiển thị công thức pha chế, thời gian chờ và gợi ý gom batch từ AI Barista. Khi bấm <b>Hoàn thành pha</b>, hệ thống tự trừ kho nguyên liệu theo BOM!
      </p>
    </div>
    <button onclick="askAiBatchOptimize()" class="rounded-xl bg-amber-800 px-4 py-2 text-xs font-bold text-white shadow hover:bg-amber-900">
      ✨ AI Tối ưu hàng đợi pha chế
    </button>
  </div>

  <!-- Deterministic & AI Batch Optimization Banner -->
  <div id="kds-ai-banner" class="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 space-y-1.5">
    <div class="font-bold">💡 Đề xuất tối ưu pha chế (KDS Rule + AI Barista):</div>
    <?php foreach ($kds['batch_tips'] as $tip): ?>
      <div>• <?= htmlspecialchars($tip, ENT_QUOTES, 'UTF-8') ?></div>
    <?php endforeach; ?>
    <div id="kds-llm-advice" class="hidden mt-2 border-t border-amber-200 pt-2 md-body"></div>
  </div>

  <!-- Active Orders Grid -->
  <?php if (empty($kds['orders'])): ?>
    <div class="rounded-2xl border border-stone-200 bg-white p-10 text-center text-xs text-stone-500">
      Hiện không có đơn chờ trên KDS. Hãy lên đơn mới ở trang Bán hàng POS hoặc Self-Service Kiosk!
    </div>
  <?php else: ?>
    <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      <?php foreach ($kds['orders'] as $ord): ?>
        <div class="flex flex-col justify-between rounded-2xl border p-4 shadow-sm <?= $ord['is_priority'] ? 'border-rose-300 bg-rose-50/40' : 'border-stone-200 bg-white' ?>">
          <div class="space-y-3">
            <div class="flex items-center justify-between">
              <div>
                <span class="text-base font-extrabold text-stone-900"><?= htmlspecialchars($ord['order_number'], ENT_QUOTES, 'UTF-8') ?></span>
                <span class="ml-1.5 rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-semibold text-stone-700">
                  <?= htmlspecialchars($ord['table_label'] ?? $ord['order_type'], ENT_QUOTES, 'UTF-8') ?>
                </span>
              </div>
              <div class="flex items-center gap-1.5">
                <span class="rounded-full px-2 py-0.5 text-[11px] font-bold <?= $ord['elapsed_minutes'] >= 5 ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-900' ?>">
                  <?= $ord['elapsed_minutes'] ?> phút
                </span>
                <span class="rounded-full bg-indigo-100 px-2 py-0.5 text-[11px] font-bold uppercase text-indigo-800">
                  <?= htmlspecialchars($ord['kds_status'], ENT_QUOTES, 'UTF-8') ?>
                </span>
              </div>
            </div>

            <div class="divide-y divide-stone-100">
              <?php foreach ($ord['items'] as $it): ?>
                <div class="py-2 text-xs">
                  <div class="font-bold text-stone-900">
                    <?= $it['quantity'] ?>x <?= htmlspecialchars($it['item_name'], ENT_QUOTES, 'UTF-8') ?> · Size <?= htmlspecialchars($it['size'], ENT_QUOTES, 'UTF-8') ?>
                  </div>
                  <div class="text-[11px] text-amber-800 font-medium">
                    Đá: <?= htmlspecialchars($it['ice'], ENT_QUOTES, 'UTF-8') ?> · Đường: <?= $it['sugar_percent'] ?>%
                  </div>
                  <?php if (!empty($it['recipe'])): ?>
                    <div class="mt-1 text-[10px] text-stone-500">
                      Công thức (M): <?= implode(', ', array_map(fn ($r) => $r['ingredient_name'] . ' ' . $r['qty_per_m'] . $r['unit'], $it['recipe'])) ?>
                    </div>
                  <?php endif; ?>
                </div>
              <?php endforeach; ?>
            </div>
          </div>

          <div class="mt-4 flex gap-2 border-t border-stone-100 pt-3">
            <?php if ($ord['kds_status'] === 'queued'): ?>
              <button onclick="advanceKds('<?= $ord['id'] ?>', 'brewing')" class="flex-1 rounded-xl bg-amber-700 py-2 text-xs font-bold text-white hover:bg-amber-800">
                Bắt đầu pha chế
              </button>
            <?php endif; ?>
            <button onclick="advanceKds('<?= $ord['id'] ?>', 'completed')" class="flex-1 rounded-xl bg-emerald-700 py-2 text-xs font-bold text-white hover:bg-emerald-800">
              ✓ Hoàn thành &amp; Trừ kho BOM
            </button>
          </div>
        </div>
      <?php endforeach; ?>
    </div>
  <?php endif; ?>
</div>

<script>
async function advanceKds(orderId, nextStatus) {
  try {
    const { data } = await apiFetch('/api/kds/advance', {
      method: 'POST',
      body: JSON.stringify({ order_id: orderId, kds_status: nextStatus }),
    });
    const deductedCount = (data.deducted_ingredients || []).length;
    showToast(
      nextStatus === 'completed'
        ? `Đã hoàn thành đơn ${data.order.order_number} & tự động trừ ${deductedCount} định mức nguyên liệu BOM!`
        : `Đơn ${data.order.order_number} đang pha chế.`,
      'success'
    );
    setTimeout(() => location.reload(), 500);
  } catch (e) {
    showToast(e.message, 'error');
  }
}

async function askAiBatchOptimize() {
  if (typeof window.askAdminCopilot === 'function') {
    window.askAdminCopilot('Tối ưu thứ tự pha chế hàng đợi KDS hiện tại');
    return;
  }
  const box = document.getElementById('kds-llm-advice');
  box.classList.remove('hidden');
  box.innerHTML = 'AI Barista đang tính toán thứ tự pha chế tối ưu...';
  const { data } = await apiFetch('/api/ai/kds-optimize', { method: 'POST', body: '{}' });
  box.innerHTML = renderMarkdownHtml(data.advice);
}
</script>
