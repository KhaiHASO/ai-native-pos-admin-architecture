<?php
$categories = ['Tất cả', 'Cà phê', 'Trà trái cây', 'Trà sữa', 'Bánh'];
?>

<div class="grid gap-4 lg:grid-cols-12 items-start">
  <!-- LEFT: Touch-First Menu Grid (5 cols) -->
  <div class="lg:col-span-5 space-y-3">
    <!-- Quick Menu Search + Category Tabs -->
    <div class="rounded-2xl border border-stone-200 bg-white p-3.5 shadow-sm space-y-2.5">
      <div class="flex items-center justify-between gap-2">
        <input
          id="menu-quick-search"
          type="text"
          oninput="filterMenuSearch(this.value)"
          placeholder="🔍 Tìm nhanh tên món trong thực đơn..."
          class="flex-1 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs outline-none focus:border-amber-600 focus:bg-white"
        />
        <span class="shrink-0 rounded-lg bg-stone-100 px-2.5 py-1.5 text-[11px] font-bold text-stone-600">
          <?= count($menuItems) ?> món
        </span>
      </div>

      <div class="flex flex-wrap items-center gap-1.5">
        <?php foreach ($categories as $idx => $cat): ?>
          <button
            onclick="filterMenuCategory('<?= htmlspecialchars($cat, ENT_QUOTES, 'UTF-8') ?>', this)"
            class="cat-tab rounded-xl px-3 py-1.5 text-xs font-bold transition <?= $idx === 0 ? 'bg-stone-900 text-white' : 'border border-stone-200 bg-white text-stone-700 hover:bg-stone-100' ?>"
          >
            <?= htmlspecialchars($cat, ENT_QUOTES, 'UTF-8') ?>
          </button>
        <?php endforeach; ?>
      </div>
    </div>

    <!-- Menu Grid -->
    <div id="menu-grid" class="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3">
      <?php foreach ($menuItems as $m): ?>
        <div
          data-category="<?= htmlspecialchars($m['category'], ENT_QUOTES, 'UTF-8') ?>"
          data-name="<?= htmlspecialchars(mb_strtolower($m['name'], 'UTF-8'), ENT_QUOTES, 'UTF-8') ?>"
          class="menu-card group flex flex-col justify-between rounded-2xl border bg-white p-2.5 shadow-sm transition <?= $m['available'] ? 'border-stone-200 hover:border-amber-500 hover:shadow cursor-pointer' : 'border-rose-200 bg-rose-50/40 opacity-75' ?>"
          <?php if ($m['available']): ?>
            onclick="addTouchItem('<?= $m['id'] ?>')"
          <?php endif; ?>
        >
          <div>
            <div class="relative aspect-square w-full overflow-hidden rounded-xl bg-stone-100">
              <img src="<?= htmlspecialchars($m['image_url'], ENT_QUOTES, 'UTF-8') ?>" alt="<?= htmlspecialchars($m['name'], ENT_QUOTES, 'UTF-8') ?>" class="h-full w-full object-cover" />
              <?php if (!$m['available']): ?>
                <span class="absolute inset-0 flex items-center justify-center bg-stone-900/60 text-xs font-bold text-white">Hết nguyên liệu</span>
              <?php endif; ?>
            </div>
            <div class="mt-2 text-xs font-bold text-stone-900 line-clamp-1"><?= htmlspecialchars($m['name'], ENT_QUOTES, 'UTF-8') ?></div>
            <div class="text-[10px] text-stone-500 line-clamp-1"><?= htmlspecialchars($m['description'], ENT_QUOTES, 'UTF-8') ?></div>
          </div>
          <div class="mt-2 flex items-center justify-between">
            <span class="text-xs font-extrabold text-amber-800"><?= number_format($m['price_m_vnd'], 0, ',', '.') ?>đ</span>
            <?php if ($m['available']): ?>
              <span class="rounded-lg bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800 group-hover:bg-amber-800 group-hover:text-white">+ Thêm</span>
            <?php endif; ?>
          </div>
        </div>
      <?php endforeach; ?>
    </div>
  </div>

  <!-- CENTER: Shared Cart + Customer Memory + Inline Upselling (3 cols) -->
  <div class="lg:col-span-3 space-y-3 lg:sticky lg:top-3.5">
    <div class="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm space-y-3">
      <div class="flex items-center justify-between border-b border-stone-100 pb-2.5">
        <div>
          <div class="text-sm font-extrabold text-stone-900">Giỏ hàng</div>
          <div class="text-[11px] text-stone-500">Shared State · Touch &amp; AI</div>
        </div>
        <div class="flex rounded-lg border border-stone-200 bg-stone-50 p-0.5 text-[10px] font-bold">
          <button type="button" id="btn-dine-in" onclick="setOrderType('dine_in')" class="rounded-md bg-amber-800 px-2 py-1 text-white">Tại quán</button>
          <button type="button" id="btn-takeaway" onclick="setOrderType('takeaway')" class="rounded-md px-2 py-1 text-stone-600">Mang đi</button>
        </div>
      </div>

      <!-- Customer Selector (Persistent Memory) -->
      <div class="space-y-1.5">
        <label class="block text-[11px] font-bold text-stone-600">Khách hàng (Memory &amp; Dị ứng):</label>
        <select id="pos-customer" onchange="onCustomerChange()" class="w-full rounded-xl border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs">
          <option value="">Khách vãng lai</option>
          <?php foreach ($customers as $c): ?>
            <option value="<?= htmlspecialchars($c['id'], ENT_QUOTES, 'UTF-8') ?>" data-prefs="<?= htmlspecialchars(json_encode($c['preferences'], JSON_UNESCAPED_UNICODE), ENT_QUOTES, 'UTF-8') ?>" data-allergies="<?= htmlspecialchars(json_encode($c['allergies'], JSON_UNESCAPED_UNICODE), ENT_QUOTES, 'UTF-8') ?>">
              <?= htmlspecialchars($c['name'], ENT_QUOTES, 'UTF-8') ?> (<?= $c['tier'] ?>)
            </option>
          <?php endforeach; ?>
        </select>
        <div id="customer-memory-badge" class="hidden rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-900 border border-amber-200"></div>
      </div>

      <!-- Cart Items -->
      <div id="cart-items-box" class="max-h-64 overflow-y-auto divide-y divide-stone-100">
        <div class="py-6 text-center text-xs text-stone-400">Chưa có món. Chạm menu bên trái hoặc chat AI bên phải!</div>
      </div>

      <!-- Inline AI Upselling -->
      <div id="upsell-box" class="hidden rounded-xl border border-amber-200 bg-amber-50/70 p-2.5 text-xs space-y-1.5"></div>

      <!-- Totals -->
      <div class="space-y-1 border-t border-stone-100 pt-2.5 text-xs">
        <div class="flex justify-between text-stone-600">
          <span>Tạm tính</span>
          <span id="cart-subtotal">0đ</span>
        </div>
        <div class="flex justify-between text-emerald-700">
          <span id="cart-promo-label" class="truncate pr-2">Giảm giá</span>
          <span id="cart-discount" class="shrink-0">0đ</span>
        </div>
        <div class="flex justify-between text-base font-extrabold text-stone-900 pt-1">
          <span>Tổng cộng</span>
          <span id="cart-total" class="text-amber-800">0đ</span>
        </div>
      </div>

      <!-- Checkout Controls -->
      <div class="grid grid-cols-2 gap-2 text-xs">
        <select id="payment-method" class="rounded-xl border border-stone-300 px-2 py-1.5 font-medium">
          <option value="cash">Tiền mặt</option>
          <option value="qr_vnpay">VNPay QR</option>
          <option value="momo">Ví MoMo</option>
          <option value="card">Thẻ NFC</option>
        </select>
        <input id="table-label" type="text" value="Bàn 05" class="rounded-xl border border-stone-300 px-2.5 py-1.5 font-medium" placeholder="Số bàn" />
      </div>

      <div class="flex gap-2">
        <button onclick="checkoutOrder()" class="flex-1 rounded-xl bg-emerald-700 py-2.5 text-xs font-bold text-white shadow hover:bg-emerald-800">
          Xác nhận &amp; Gửi KDS
        </button>
        <button onclick="clearCart()" class="rounded-xl border border-stone-300 px-3 py-2.5 text-xs font-semibold text-stone-600 hover:bg-stone-100">
          Xóa
        </button>
      </div>
    </div>
  </div>

  <!-- RIGHT: Full Vertical AI Chat Box (4 cols, sticky) -->
  <aside id="pos-chat-aside" class="lg:col-span-4 lg:sticky lg:top-3.5 flex flex-col rounded-2xl border border-amber-200 bg-white shadow-sm overflow-hidden min-h-[680px] h-[82vh] lg:h-[calc(100vh-28px)]">
    <!-- Chat Header -->
    <div class="border-b border-amber-100 bg-gradient-to-r from-amber-900 via-amber-800 to-stone-900 px-4 py-3 text-white shrink-0">
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-2.5 min-w-0">
          <div class="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-400 text-stone-950 font-bold shadow-sm">✨</div>
          <div class="min-w-0">
            <div class="text-sm font-extrabold tracking-tight truncate">AI Coffee Assistant</div>
            <div class="text-[11px] text-amber-200 truncate">Lên đơn · Tư vấn · Báo cáo thông minh</div>
          </div>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onclick="toggleExpandChatPanel('pos-chat-aside', this)"
            class="rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-amber-100 hover:bg-white/20"
            title="Mở rộng / Thu gọn khung chat"
          >
            ⤢ Mở rộng
          </button>
          <button
            type="button"
            onclick="clearChatHistory()"
            class="rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-amber-100 hover:bg-white/20"
            title="Xóa lịch sử chat"
          >
            Làm mới
          </button>
        </div>
      </div>
    </div>

    <!-- Scrollable Chat Messages Area -->
    <div id="pos-chat-messages" class="flex-1 overflow-y-auto bg-stone-50/70 p-3.5 space-y-3">
      <!-- Welcome Card -->
      <div class="rounded-2xl border border-stone-200 bg-white p-3.5 shadow-sm space-y-2.5">
        <div class="flex items-center justify-between border-b border-stone-100 pb-2">
          <span class="text-[11px] font-extrabold text-amber-800">☕ Trợ lý AI Quán Cà Phê</span>
          <span class="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700">Sẵn sàng</span>
        </div>
        <div class="md-body">
          <p>Xin chào! Bạn có thể <strong>nói qua micro</strong> hoặc <strong>nhắn trực tiếp</strong> ở khung chat này. AI sẽ tự động hiểu món, đồng bộ vào <strong>Giỏ hàng</strong> và trả lời bằng Markdown trực quan:</p>
          <ul>
            <li><strong>🎙️ Lên đơn AI:</strong> Tách món, size, đá, đường &amp; tính giá từ Backend.</li>
            <li><strong>✨ Tư vấn món:</strong> Lọc khẩu vị, khoảng giá &amp; kiểm tra dị ứng an toàn.</li>
            <li><strong>📊 AI Manager:</strong> Hỏi doanh thu, biên lợi nhuận hoặc Text-to-SQL.</li>
          </ul>
        </div>
        <div class="space-y-1.5 pt-1">
          <div class="text-[10px] font-bold uppercase tracking-wider text-stone-400">Bấm thử nhanh:</div>
          <button
            type="button"
            onclick="sendQuickChat('Cho em hai bạc xỉu size M, một ly ít đá, một ly không đá. Thêm một trà đào size L, giảm đường còn 50%. Khách uống tại quán.')"
            class="w-full rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-left text-[11px] font-semibold text-amber-950 hover:bg-amber-100"
          >
            🎙️ &ldquo;2 Bạc xỉu M (1 ít đá, 1 không đá) + 1 Trà đào L 50% đường&rdquo;
          </button>
          <button
            type="button"
            onclick="sendQuickChat('Tôi muốn uống cà phê ít đắng, có sữa, giá dưới 45.000 đồng')"
            class="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-left text-[11px] font-semibold text-stone-700 hover:bg-stone-100"
          >
            ✨ &ldquo;Cà phê ít đắng, có sữa, giá dưới 45.000đ&rdquo;
          </button>
          <button
            type="button"
            onclick="sendQuickChat('Hôm nay quán bán thế nào và món nào có biên lợi nhuận gộp cao nhất?')"
            class="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-left text-[11px] font-semibold text-stone-700 hover:bg-stone-100"
          >
            📊 &ldquo;Hôm nay quán bán thế nào? Món nào lời nhất?&rdquo;
          </button>
        </div>
      </div>
    </div>

    <!-- Bottom Docked Composer -->
    <form onsubmit="event.preventDefault(); submitChatBox();" class="border-t border-stone-200 bg-white p-3 space-y-2 shrink-0">
      <div class="flex items-center justify-between text-[11px] text-stone-500">
        <span>AI tự động nhận diện: <b>Gọi món · Tư vấn · Báo cáo</b></span>
        <span class="font-mono text-[10px]">Enter để gửi</span>
      </div>
      <div class="flex items-end gap-2">
        <button
          type="button"
          id="pos-mic-btn"
          onclick="startVietnameseSpeech((t) => { document.getElementById('pos-chat-input').value = t; submitChatBox(); }, this)"
          class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-stone-300 bg-stone-50 text-base hover:bg-amber-50"
          title="Nói tiếng Việt qua Microphone"
        >
          🎙️
        </button>
        <textarea
          id="pos-chat-input"
          rows="2"
          onkeydown="if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); submitChatBox(); }"
          placeholder="Nhập hoặc nói bất kỳ yêu cầu nào (gọi món, tư vấn sức khỏe/khẩu vị, hỏi doanh thu)..."
          class="flex-1 resize-none rounded-xl border border-stone-300 px-3 py-2 text-xs text-stone-900 outline-none focus:border-amber-600 focus:ring-1 focus:ring-amber-600"
        ></textarea>
        <button
          type="submit"
          id="pos-chat-send"
          class="flex h-10 shrink-0 items-center justify-center rounded-xl bg-amber-800 px-4 text-xs font-bold text-white shadow-sm hover:bg-amber-900 disabled:opacity-40"
        >
          Gửi
        </button>
      </div>
    </form>
  </aside>
</div>

<script>
let posCart = []; // [{ product_id, size, quantity, ice, sugar_percent }]
let posOrderType = 'dine_in';
let activeCategory = 'Tất cả';
let chatSeq = 0;
let chatHistory = [];

function applyMenuFilters() {
  const q = (document.getElementById('menu-quick-search')?.value || '').trim().toLowerCase();
  document.querySelectorAll('.menu-card').forEach((card) => {
    const c = card.getAttribute('data-category');
    const name = card.getAttribute('data-name') || '';
    const matchCat = activeCategory === 'Tất cả' || c === activeCategory;
    const matchText = !q || name.includes(q);
    card.style.display = (matchCat && matchText) ? 'flex' : 'none';
  });
}

function filterMenuCategory(cat, btn) {
  activeCategory = cat;
  document.querySelectorAll('.cat-tab').forEach((b) => {
    b.className = 'cat-tab rounded-xl px-3 py-1.5 text-xs font-bold transition border border-stone-200 bg-white text-stone-700 hover:bg-stone-100';
  });
  btn.className = 'cat-tab rounded-xl px-3 py-1.5 text-xs font-bold transition bg-stone-900 text-white';
  applyMenuFilters();
}

function filterMenuSearch() {
  applyMenuFilters();
}

function setOrderType(type) {
  posOrderType = type;
  document.getElementById('btn-dine-in').className = type === 'dine_in' ? 'rounded-md bg-amber-800 px-2 py-1 text-white' : 'rounded-md px-2 py-1 text-stone-600';
  document.getElementById('btn-takeaway').className = type === 'takeaway' ? 'rounded-md bg-amber-800 px-2 py-1 text-white' : 'rounded-md px-2 py-1 text-stone-600';
  syncCartPreview();
}

function onCustomerChange() {
  const sel = document.getElementById('pos-customer');
  const opt = sel.options[sel.selectedIndex];
  const badge = document.getElementById('customer-memory-badge');
  if (!sel.value) {
    badge.classList.add('hidden');
  } else {
    const prefs = JSON.parse(opt.getAttribute('data-prefs') || '[]');
    const allergies = JSON.parse(opt.getAttribute('data-allergies') || '[]');
    badge.innerHTML = `<b>Memory:</b> ${prefs.join(' · ') || 'Không có'}` + (allergies.length ? ` <span class="text-rose-700 font-bold">| ⚠️ Dị ứng: ${allergies.join(', ')}</span>` : '');
    badge.classList.remove('hidden');
  }
  syncCartPreview();
}

function addTouchItem(productId) {
  addCustomItem(productId, 'M', 'NORMAL', 100);
}

function addCustomItem(productId, size = 'M', ice = 'NORMAL', sugarPercent = 100) {
  const existing = posCart.find(
    (i) => i.product_id === productId && i.size === size && i.ice === ice && i.sugar_percent === sugarPercent
  );
  if (existing) existing.quantity += 1;
  else posCart.push({ product_id: productId, size, quantity: 1, ice, sugar_percent: sugarPercent });
  syncCartPreview();
  showToast('Đã thêm món vào giỏ hàng!', 'success');
}

function changeItemQty(idx, delta) {
  posCart[idx].quantity += delta;
  if (posCart[idx].quantity <= 0) posCart.splice(idx, 1);
  syncCartPreview();
}

function changeItemSize(idx, size) {
  posCart[idx].size = size;
  syncCartPreview();
}

function clearCart() {
  posCart = [];
  syncCartPreview();
}

async function syncCartPreview() {
  const customerId = document.getElementById('pos-customer').value || null;
  const { data } = await apiFetch('/api/cart/preview', {
    method: 'POST',
    body: JSON.stringify({ items: posCart, order_type: posOrderType, customer_id: customerId }),
  });
  renderCalculatedCart(data.cart, data.upsell);
}

function renderCalculatedCart(cart, upsell) {
  const box = document.getElementById('cart-items-box');
  if (!cart.items || cart.items.length === 0) {
    box.innerHTML = '<div class="py-6 text-center text-xs text-stone-400">Chưa có món. Chạm menu bên trái hoặc chat AI bên phải!</div>';
  } else {
    box.innerHTML = cart.items.map((it, idx) => `
      <div class="flex items-center justify-between gap-2 py-2 text-xs">
        <div class="flex items-center gap-2 min-w-0">
          <img src="${it.image_url}" class="h-9 w-9 rounded-lg object-cover border border-stone-200 shrink-0" />
          <div class="min-w-0">
            <div class="font-bold text-stone-900 truncate">${it.item_name}</div>
            <div class="text-[10px] text-stone-500">
              <select onchange="changeItemSize(${idx}, this.value)" class="rounded border border-stone-200 bg-stone-50 px-1 text-[10px] font-bold">
                <option value="S" ${it.size==='S'?'selected':''}>S</option>
                <option value="M" ${it.size==='M'?'selected':''}>M</option>
                <option value="L" ${it.size==='L'?'selected':''}>L</option>
              </select>
              · ${formatIceVi(it.ice)} · ${it.sugar_percent}% đường
            </div>
          </div>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <div class="flex items-center rounded-lg border border-stone-200">
            <button onclick="changeItemQty(${idx}, -1)" class="px-1.5 py-0.5 font-bold hover:bg-stone-100">-</button>
            <span class="px-1 font-bold">${it.quantity}</span>
            <button onclick="changeItemQty(${idx}, 1)" class="px-1.5 py-0.5 font-bold hover:bg-stone-100">+</button>
          </div>
          <div class="w-14 text-right font-bold text-amber-800">${formatVnd(it.line_total_vnd)}</div>
        </div>
      </div>
    `).join('');
  }

  document.getElementById('cart-subtotal').textContent = formatVnd(cart.subtotal_vnd);
  document.getElementById('cart-discount').textContent = '-' + formatVnd(cart.discount_vnd);
  document.getElementById('cart-promo-label').textContent = cart.applied_promo || 'Giảm giá';
  document.getElementById('cart-total').textContent = formatVnd(cart.total_vnd);

  const upBox = document.getElementById('upsell-box');
  if (upsell && upsell.suggestions && upsell.suggestions.length > 0 && cart.items.length > 0) {
    const s = upsell.suggestions[0];
    upBox.classList.remove('hidden');
    upBox.innerHTML = `
      <div class="flex items-center justify-between font-bold text-amber-900 text-[11px]">
        <span>✨ AI Upselling</span>
        <span class="rounded bg-white px-1.5 py-0.5 text-[10px] border border-amber-200">${s.promo_hint}</span>
      </div>
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-2 min-w-0">
          <img src="${s.menu_item.image_url}" class="h-8 w-8 rounded-lg object-cover border border-amber-200 shrink-0" />
          <div class="min-w-0">
            <div class="font-bold text-stone-900 truncate">${s.menu_item.name} (+${formatVnd(s.menu_item.price_m_vnd)})</div>
            <div class="text-[10px] text-stone-600 line-clamp-2">${s.reason}</div>
          </div>
        </div>
        <button onclick="addTouchItem('${s.menu_item.id}')" class="shrink-0 rounded-lg bg-amber-800 px-2 py-1 text-[10px] font-bold text-white hover:bg-amber-900">+ Thêm</button>
      </div>
    `;
  } else {
    upBox.classList.add('hidden');
  }
}

function scrollChatBottom() {
  const box = document.getElementById('pos-chat-messages');
  box.scrollTop = box.scrollHeight;
}

function appendUserBubble(text) {
  const box = document.getElementById('pos-chat-messages');
  const div = document.createElement('div');
  div.className = 'flex justify-end';
  div.innerHTML = `
    <div class="max-w-[88%] rounded-2xl rounded-br-sm bg-amber-800 px-3.5 py-2.5 text-xs text-white shadow-sm">
      <div class="leading-relaxed">${escapeHtml(text)}</div>
    </div>
  `;
  box.appendChild(div);
  scrollChatBottom();
}

function appendAssistantCard(agentTitle, badgeText, innerHtml, rawJsonPayload = null) {
  const box = document.getElementById('pos-chat-messages');
  const div = document.createElement('div');
  div.className = 'rounded-2xl border border-stone-200/90 bg-white p-4 shadow-sm space-y-3';
  const xrayId = rawJsonPayload ? 'xray-' + (++chatSeq) : null;
  const footerHtml = rawJsonPayload ? `
    <div class="flex items-center justify-between border-t border-stone-100 pt-2 text-[10px] text-stone-400">
      <span>${escapeHtml(badgeText)}</span>
      <button type="button" onclick="document.getElementById('${xrayId}').classList.toggle('hidden')" class="inline-flex items-center gap-1 rounded-md bg-stone-100 px-2 py-0.5 font-semibold text-stone-600 hover:bg-amber-50 hover:text-amber-900">
        🔍 X-Ray JSON
      </button>
    </div>
    <pre id="${xrayId}" class="hidden max-h-52 overflow-auto rounded-xl bg-stone-950 p-3 text-[10px] leading-relaxed text-emerald-300">${escapeHtml(JSON.stringify(rawJsonPayload, null, 2))}</pre>
  ` : '';

  div.innerHTML = `
    <div class="flex items-center justify-between gap-2 border-b border-stone-100 pb-2">
      <div class="flex items-center gap-2">
        <span class="flex h-6 w-6 items-center justify-center rounded-lg bg-amber-100 text-xs">☕</span>
        <span class="text-xs font-extrabold text-stone-900">${escapeHtml(agentTitle)}</span>
      </div>
      <span class="rounded-full bg-amber-50 border border-amber-200/80 px-2 py-0.5 text-[10px] font-bold text-amber-900">${escapeHtml(badgeText)}</span>
    </div>
    ${innerHtml}
    ${footerHtml}
  `;
  box.appendChild(div);
  scrollChatBottom();
}

function handleRecommendPick(btn, productId, size, ice, sugarPercent) {
  addCustomItem(productId, size, ice, sugarPercent);
  btn.textContent = '✓ Đã thêm';
  btn.className = 'shrink-0 rounded-xl bg-emerald-600 px-3 py-2 text-[11px] font-bold text-white shadow-sm';
}

function clearChatHistory() {
  chatHistory = [];
  const box = document.getElementById('pos-chat-messages');
  const welcome = box.firstElementChild;
  box.innerHTML = '';
  if (welcome) box.appendChild(welcome);
}

function sendQuickChat(text) {
  document.getElementById('pos-chat-input').value = text;
  submitChatBox();
}

function isManagerIntentQuery(text) {
  const lower = text.toLowerCase();
  return /(doanh thu|bán thế nào|lợi nhuận|lời nhất|báo cáo|text-to-sql|\bsql\b|thống kê|tồn kho|nguyên liệu|nhập kho|nhập hàng|gian lận|nhân sự|dự báo)/i.test(lower);
}

async function submitChatBox() {
  const input = document.getElementById('pos-chat-input');
  const text = input.value.trim();
  if (!text) return;

  appendUserBubble(text);
  input.value = '';

  const box = document.getElementById('pos-chat-messages');
  const loaderId = 'chat-loader-' + (++chatSeq);
  const loader = document.createElement('div');
  loader.id = loaderId;
  loader.className = 'rounded-2xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs font-medium text-amber-900';
  loader.textContent = '⏳ AI đang phân tích & xử lý...';
  box.appendChild(loader);
  scrollChatBottom();

  const sendBtn = document.getElementById('pos-chat-send');
  sendBtn.disabled = true;

  try {
    const customerId = document.getElementById('pos-customer').value || null;

    if (!isManagerIntentQuery(text)) {
      const { data } = await apiFetch('/api/ai/voice-order', {
        method: 'POST',
        body: JSON.stringify({ transcript: text, current_cart: posCart, customer_id: customerId, history: chatHistory }),
      });
      document.getElementById(loaderId)?.remove();

      if (data.blocked) {
        appendAssistantCard('AI Governance Guard', 'Blocked', `<div class="md-body"><blockquote>⚠️ ${escapeHtml(data.error)}</blockquote></div>`);
        return;
      }

      const aiOut = data.ai_structured_output;
      const isRecommendation =
        aiOut.intent === 'recommend_menu' ||
        ((aiOut.recommendations || []).length > 0 && (aiOut.items || []).length === 0);

      if (isRecommendation) {
        const mdReply = aiOut.markdown_reply || data.assistant_note;
        chatHistory.push({ role: 'user', content: text }, { role: 'assistant', content: mdReply });
        const recsHtml = (aiOut.recommendations || []).map((r) => `
          <div class="flex items-center justify-between gap-3 rounded-xl border border-stone-200 bg-stone-50/80 p-2.5 transition hover:border-amber-300 hover:bg-amber-50/40">
            <div class="flex items-center gap-2.5 min-w-0">
              <img src="${r.menu_item.image_url}" class="h-12 w-12 rounded-xl object-cover border border-stone-200 shrink-0 shadow-sm" />
              <div class="min-w-0 space-y-1">
                <div class="flex items-center gap-1.5 text-xs">
                  <span class="font-bold text-stone-900 truncate">${escapeHtml(r.menu_item.name)}</span>
                  <span class="font-extrabold text-amber-800 shrink-0">${formatVnd(r.menu_item.price_m_vnd)}</span>
                </div>
                <div class="flex flex-wrap gap-1 text-[10px] font-semibold">
                  <span class="rounded-md bg-white border border-stone-200 px-1.5 py-0.5 text-stone-700">Size ${r.size}</span>
                  <span class="rounded-md bg-sky-50 border border-sky-200 px-1.5 py-0.5 text-sky-800">${formatIceVi(r.ice)}</span>
                  <span class="rounded-md bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-emerald-800">${r.sugar_percent}% đường</span>
                </div>
                <div class="text-[11px] leading-relaxed text-stone-600">${escapeHtml(r.reason)}</div>
              </div>
            </div>
            <button type="button" onclick="handleRecommendPick(this, '${r.menu_item.id}', '${r.size}', '${r.ice}', ${r.sugar_percent})" class="shrink-0 rounded-xl bg-amber-800 px-3 py-2 text-[11px] font-bold text-white shadow-sm hover:bg-amber-900">+ Chọn</button>
          </div>
        `).join('');

        const bodyHtml = `
          <div class="md-body">${renderMarkdownHtml(mdReply)}</div>
          ${recsHtml ? `<div class="space-y-2 pt-1">${recsHtml}</div>` : ''}
        `;
        appendAssistantCard('AI Barista Consultant', `${data.meta.duration_ms}ms`, bodyHtml, aiOut);
      } else if (aiOut.requires_clarification) {
        const q = aiOut.clarification_question || data.assistant_note;
        chatHistory.push({ role: 'user', content: text }, { role: 'assistant', content: q });
        appendAssistantCard('AI Order Assistant', 'Cần làm rõ', `<div class="md-body">${renderMarkdownHtml(q)}</div>`, aiOut);
      } else {
        chatHistory.push({ role: 'user', content: text }, { role: 'assistant', content: data.assistant_note });
        posCart = data.cart.items.map((it) => ({
          product_id: it.menu_item_id,
          size: it.size,
          quantity: it.quantity,
          ice: it.ice,
          sugar_percent: it.sugar_percent,
        }));
        setOrderType(data.cart.order_type);
        renderCalculatedCart(data.cart, data.upsell);

        const itemsCardHtml = data.cart.items.map((it) => `
          <div class="flex items-center justify-between gap-2.5 rounded-xl border border-stone-200 bg-stone-50/70 p-2 text-xs">
            <div class="flex items-center gap-2.5 min-w-0">
              <img src="${it.image_url}" class="h-10 w-10 rounded-lg object-cover border border-stone-200 shrink-0" />
              <div class="min-w-0">
                <div class="font-bold text-stone-900 truncate">${it.quantity}× ${escapeHtml(it.item_name)} <span class="text-stone-500 font-normal">(Size ${it.size})</span></div>
                <div class="mt-0.5 flex flex-wrap gap-1 text-[10px] font-semibold">
                  <span class="rounded bg-sky-50 border border-sky-200 px-1.5 py-0.2 text-sky-800">${formatIceVi(it.ice)}</span>
                  <span class="rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.2 text-emerald-800">${it.sugar_percent}% đường</span>
                </div>
              </div>
            </div>
            <div class="shrink-0 font-extrabold text-amber-800">${formatVnd(it.line_total_vnd)}</div>
          </div>
        `).join('');

        const bodyHtml = `
          <div class="md-body"><p><strong>✅ ${escapeHtml(data.assistant_note)}</strong></p></div>
          <div class="space-y-1.5">${itemsCardHtml}</div>
          <div class="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs">
            <span class="font-semibold text-emerald-900">${data.cart.order_type === 'dine_in' ? '☕ Dùng tại quán' : '🛍️ Mang đi'}</span>
            <span class="text-sm font-extrabold text-emerald-800">Tổng: ${formatVnd(data.cart.total_vnd)}</span>
          </div>
        `;
        appendAssistantCard('AI Order Agent', `${data.meta.duration_ms}ms`, bodyHtml, aiOut);
      }
    } else {
      const { data } = await apiFetch('/api/ai/manager', {
        method: 'POST',
        body: JSON.stringify({ prompt: text }),
      });
      document.getElementById(loaderId)?.remove();

      let html = '';
      for (const blk of (data.outputs || [])) {
        if (blk.type === 'text') {
          html += `<div class="md-body">${renderMarkdownHtml(blk.content)}</div>`;
        } else if (blk.type === 'table') {
          html += `<div class="overflow-x-auto rounded-xl border border-stone-200 bg-white">
            <div class="bg-stone-50 px-3 py-1.5 text-[11px] font-bold border-b border-stone-200">${escapeHtml(blk.title)}</div>
            <table class="w-full text-left text-[11px]">
              <thead><tr>${blk.columns.map(c => `<th class="px-2.5 py-1.5 border-b font-semibold">${escapeHtml(c)}</th>`).join('')}</tr></thead>
              <tbody>${blk.rows.map(r => `<tr>${blk.columns.map(c => `<td class="px-2.5 py-1.5 border-b border-stone-100">${escapeHtml(String(r[c] ?? ''))}</td>`).join('')}</tr>`).join('')}</tbody>
            </table>
          </div>`;
        } else if (blk.type === 'alert') {
          html += `<div class="rounded-xl border border-rose-300 bg-rose-50 p-2.5 text-xs font-semibold text-rose-800">${escapeHtml(blk.title)}: ${escapeHtml(blk.message)}</div>`;
        } else if (blk.type === 'approval') {
          html += `<div class="rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-950">⏳ <b>Cần duyệt (${escapeHtml(blk.approval.id)}):</b> <a href="/governance" class="underline font-bold">Mở Approval Center</a></div>`;
        }
      }
      if (data.sql_queries && data.sql_queries.length) {
        html += `<pre class="rounded-xl bg-stone-950 p-2.5 text-[10px] text-cyan-300 overflow-x-auto">SQL: ${escapeHtml(data.sql_queries.join('\n'))}</pre>`;
      }
      appendAssistantCard('AI Manager Agent', `${data.duration_ms}ms`, html || '<div class="text-xs text-stone-500">Hoàn tất.</div>');
    }
  } catch (e) {
    document.getElementById(loaderId)?.remove();
    appendAssistantCard('Lỗi hệ thống', 'Error', `<div class="text-xs font-semibold text-rose-600">${escapeHtml(e.message)}</div>`);
  } finally {
    sendBtn.disabled = false;
  }
}

async function checkoutOrder() {
  if (posCart.length === 0) {
    showToast('Giỏ hàng trống!', 'error');
    return;
  }
  try {
    const customerId = document.getElementById('pos-customer').value || null;
    const { data } = await apiFetch('/api/orders/checkout', {
      method: 'POST',
      body: JSON.stringify({
        items: posCart,
        order_type: posOrderType,
        table_label: document.getElementById('table-label').value || 'Bàn 05',
        payment_method: document.getElementById('payment-method').value,
        customer_id: customerId,
        source: 'pos_ui',
      }),
    });
    showToast(`Đã tạo đơn ${data.order.order_number} (${formatVnd(data.order.total_vnd)}) và chuyển sang KDS!`, 'success');
    posCart = [];
    syncCartPreview();
  } catch (e) {
    showToast(e.message, 'error');
  }
}
</script>
