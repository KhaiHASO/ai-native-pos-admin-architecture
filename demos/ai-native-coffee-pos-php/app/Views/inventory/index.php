<div class="space-y-5">
  <div class="flex flex-wrap items-center justify-between gap-3">
    <div>
      <h1 class="text-lg font-extrabold text-stone-900">AI Inventory &amp; Quản Lý Định Mức Nguyên Liệu (BOM)</h1>
      <p class="text-xs text-stone-500">
        POS cà phê trừ kho theo định mức công thức (g, ml, cái), dự báo số giờ còn lại và tạo đơn nhập nháp tự động.
      </p>
    </div>
    <button onclick="runAiInventoryForecast()" class="rounded-xl bg-amber-800 px-4 py-2 text-xs font-bold text-white shadow hover:bg-amber-900">
      ✨ AI Dự báo &amp; Tạo đơn nhập nháp
    </button>
  </div>

  <!-- Interactive Section 9 BOM Consumption Simulator -->
  <div class="rounded-2xl border border-amber-200 bg-white p-4 shadow-sm space-y-3">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="text-sm font-extrabold text-stone-900">Mô phỏng tiêu hao nguyên liệu theo công thức (Mục 9 Đặc tả)</div>
      <div class="flex items-center gap-2 text-xs">
        <select id="sim-drink" onchange="runBomSimulation()" class="rounded-lg border border-stone-300 px-2.5 py-1.5 font-semibold">
          <?php foreach ($menuItems as $m): ?>
            <option value="<?= $m['id'] ?>" <?= $m['id'] === 'CA_PHE_SUA' ? 'selected' : '' ?>><?= htmlspecialchars($m['name'], ENT_QUOTES, 'UTF-8') ?></option>
          <?php endforeach; ?>
        </select>
        <select id="sim-size" onchange="runBomSimulation()" class="rounded-lg border border-stone-300 px-2 py-1.5 font-semibold">
          <option value="S">Size S (0.8x)</option>
          <option value="M" selected>Size M (1.0x)</option>
          <option value="L">Size L (1.3x)</option>
        </select>
      </div>
    </div>

    <div class="flex items-center gap-4">
      <span class="text-xs font-semibold text-stone-600">Số ly pha chế:</span>
      <input id="sim-cups" type="range" min="0" max="200" value="50" oninput="document.getElementById('sim-cups-val').textContent=this.value+' ly'; runBomSimulation();" class="flex-1 accent-amber-800" />
      <span id="sim-cups-val" class="w-16 text-right text-sm font-extrabold text-amber-800">50 ly</span>
    </div>

    <div id="sim-output" class="grid gap-3 sm:grid-cols-3 text-xs"></div>
  </div>

  <div id="forecast-gateway-msg" class="hidden rounded-2xl border p-4 text-xs"></div>

  <!-- Ingredients Table -->
  <div class="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
    <div class="border-b border-stone-100 bg-stone-50 px-4 py-2.5 text-xs font-bold text-stone-700">
      Tồn kho Nguyên liệu &amp; Dự báo thời gian còn lại
    </div>
    <div class="overflow-x-auto">
      <table class="w-full text-left text-xs">
        <thead class="border-b border-stone-200 bg-stone-50/70 text-stone-500">
          <tr>
            <th class="px-4 py-3 font-semibold">Nguyên liệu</th>
            <th class="px-4 py-3 font-semibold">Tồn hiện tại</th>
            <th class="px-4 py-3 font-semibold">Ngưỡng min</th>
            <th class="px-4 py-3 font-semibold">Ước tính còn</th>
            <th class="px-4 py-3 font-semibold">Đề xuất nhập</th>
            <th class="px-4 py-3 font-semibold text-right">Nhập nhanh</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-stone-100">
          <?php foreach ($forecasts as $f): ?>
            <tr class="<?= $f['risk'] === 'high' || $f['risk'] === 'out_of_stock' ? 'bg-rose-50/50' : '' ?>">
              <td class="px-4 py-3">
                <div class="font-bold text-stone-900"><?= htmlspecialchars($f['name'], ENT_QUOTES, 'UTF-8') ?></div>
                <div class="text-[11px] text-stone-400">NCC: <?= htmlspecialchars($f['supplier'], ENT_QUOTES, 'UTF-8') ?></div>
              </td>
              <td class="px-4 py-3 font-extrabold <?= $f['stock_qty'] <= $f['min_stock_qty'] ? 'text-rose-700' : 'text-stone-800' ?>">
                <?= number_format($f['stock_qty'], 0, ',', '.') ?> <?= $f['unit'] ?>
              </td>
              <td class="px-4 py-3 text-stone-600"><?= number_format($f['min_stock_qty'], 0, ',', '.') ?> <?= $f['unit'] ?></td>
              <td class="px-4 py-3 font-semibold">
                <?= $f['hours_remaining'] ?> giờ
                <?php if ($f['risk'] === 'high' || $f['risk'] === 'out_of_stock'): ?>
                  <span class="ml-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-800">Nguy cơ thiếu</span>
                <?php endif; ?>
              </td>
              <td class="px-4 py-3 font-bold text-amber-800">
                <?= $f['suggested_restock_qty'] > 0 ? '+' . number_format($f['suggested_restock_qty'], 0, ',', '.') . ' ' . $f['unit'] : 'Đủ dùng' ?>
              </td>
              <td class="px-4 py-3 text-right">
                <button onclick="quickRestock('<?= $f['id'] ?>', <?= max(500, $f['min_stock_qty']) ?>)" class="rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-[11px] font-semibold hover:bg-stone-100">
                  + Nhập kho
                </button>
              </td>
            </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>
  </div>

  <!-- Purchase Drafts -->
  <div class="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm space-y-2">
    <div class="text-xs font-bold text-stone-800">Đơn nhập nguyên liệu nháp (AI Purchasing)</div>
    <?php if (empty($drafts)): ?>
      <div class="text-xs text-stone-500">Chưa có đơn nhập nháp. Bấm nút <b>AI Dự báo &amp; Tạo đơn nhập nháp</b> ở trên để AI tự tính!</div>
    <?php else: ?>
      <div class="space-y-2">
        <?php foreach ($drafts as $d): ?>
          <div class="rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs flex justify-between items-center">
            <div>
              <div class="font-bold text-stone-900"><?= htmlspecialchars($d['id'] . ' · ' . $d['title'], ENT_QUOTES, 'UTF-8') ?></div>
              <div class="text-[11px] text-stone-600"><?= count($d['items']) ?> nguyên liệu · Tạo bởi <?= htmlspecialchars($d['created_by'], ENT_QUOTES, 'UTF-8') ?></div>
            </div>
            <div class="text-sm font-extrabold text-amber-800"><?= number_format($d['total_cost_vnd'], 0, ',', '.') ?>đ</div>
          </div>
        <?php endforeach; ?>
      </div>
    <?php endif; ?>
  </div>
</div>

<script>
async function runBomSimulation() {
  const menuId = document.getElementById('sim-drink').value;
  const size = document.getElementById('sim-size').value;
  const cups = Number(document.getElementById('sim-cups').value);
  const { data } = await apiFetch('/api/inventory/simulate', {
    method: 'POST',
    body: JSON.stringify({ menu_item_id: menuId, size, cups }),
  });
  const out = document.getElementById('sim-output');
  out.innerHTML = (data.breakdown || []).map((b) => `
    <div class="rounded-xl border p-3 ${b.remaining_stock < 0 ? 'border-rose-300 bg-rose-50' : 'border-stone-200 bg-stone-50'}">
      <div class="font-bold text-stone-900">${b.name}</div>
      <div class="mt-1 text-stone-600">Tiêu hao: <b>${b.used_qty.toLocaleString('vi-VN')} ${b.unit}</b> (${b.per_cup}${b.unit}/ly)</div>
      <div class="mt-0.5 ${b.remaining_stock < 0 ? 'text-rose-700 font-bold' : 'text-emerald-700 font-semibold'}">
        ${b.remaining_stock < 0 ? 'Thiếu: ' + b.shortage.toLocaleString('vi-VN') + ' ' + b.unit : 'Còn lại: ' + b.remaining_stock.toLocaleString('vi-VN') + ' ' + b.unit}
      </div>
    </div>
  `).join('');
}

async function runAiInventoryForecast() {
  const box = document.getElementById('forecast-gateway-msg');
  box.classList.remove('hidden');
  box.className = 'rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900';
  box.textContent = 'AI Purchasing đang tính toán và gửi yêu cầu qua Tool Gateway...';
  try {
    const { data } = await apiFetch('/api/ai/inventory-forecast', { method: 'POST', body: '{}' });
    const gw = data.gateway_result;
    if (!gw) {
      box.textContent = data.message || 'Kho ổn định.';
      return;
    }
    if (gw.status === 'executed') {
      box.className = 'rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-xs text-emerald-900';
      box.innerHTML = `✅ Đã tự động tạo đơn nhập nháp <b>${gw.data.id}</b> tổng tiền ${formatVnd(gw.data.total_cost_vnd)}. Đang tải lại...`;
      setTimeout(() => location.reload(), 900);
    } else if (gw.status === 'awaiting_approval') {
      box.className = 'rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900';
      box.innerHTML = `⏳ Chế độ An toàn giữ đơn nhập nháp tại <a href="/governance" class="underline font-bold">Approval Center (${gw.approval.id})</a>.`;
    } else {
      box.className = 'rounded-2xl border border-rose-300 bg-rose-50 p-4 text-xs text-rose-800';
      box.textContent = `🚫 Bị từ chối (${gw.policy_decision}): ${gw.reason}`;
    }
  } catch (e) {
    box.textContent = e.message;
  }
}

async function quickRestock(ingId, qty) {
  await apiFetch('/api/inventory/restock', {
    method: 'POST',
    body: JSON.stringify({ ingredient_id: ingId, add_qty: qty }),
  });
  showToast('Đã nhập bổ sung nguyên liệu & mở khóa lại món liên quan!', 'success');
  setTimeout(() => location.reload(), 500);
}

runBomSimulation();
</script>
