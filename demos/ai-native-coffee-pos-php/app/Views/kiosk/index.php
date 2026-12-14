<?php
$categories = ['Tất cả', 'Cà phê', 'Trà trái cây', 'Trà sữa', 'Bánh'];
?>
<div class="grid gap-4 lg:grid-cols-12 items-start">
  <!-- LEFT: Hero Banner + Category Filter + Menu Grid (5 cols) -->
  <div class="lg:col-span-5 space-y-3.5">
    <!-- Compact Kiosk Hero Banner -->
    <div class="rounded-3xl bg-gradient-to-br from-amber-900 via-amber-800 to-stone-900 p-5 text-white shadow-md">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div class="text-[11px] font-bold uppercase tracking-widest text-amber-200">COFFEE HOUSE · SELF-SERVICE KIOSK</div>
          <h1 class="mt-1 text-xl sm:text-2xl font-extrabold leading-tight">Hôm nay bạn muốn uống gì?</h1>
          <p class="mt-1 text-xs text-amber-100">Chạm chọn món hoặc trò chuyện trực tiếp với AI Barista bên phải để gọi món &amp; được tư vấn chi tiết.</p>
        </div>
        <button
          type="button"
          id="kiosk-mic-hero-btn"
          onclick="startVietnameseSpeech((t) => { document.getElementById('kiosk-chat-input').value = t; submitKioskChat(); }, this)"
          class="inline-flex items-center gap-2 rounded-2xl bg-amber-400 px-4 py-2.5 text-xs sm:text-sm font-extrabold text-stone-950 shadow-md hover:bg-amber-300 transition shrink-0"
        >
          🎙️ Gọi món bằng giọng nói
        </button>
      </div>
    </div>

    <!-- Category Filter Pills -->
    <div class="rounded-2xl border border-stone-200 bg-white p-3 shadow-sm">
      <div class="flex flex-wrap items-center gap-1.5">
        <?php foreach ($categories as $idx => $cat): ?>
          <button
            type="button"
            onclick="filterKioskCategory('<?= htmlspecialchars($cat, ENT_QUOTES, 'UTF-8') ?>', this)"
            class="kiosk-cat-tab rounded-xl px-3.5 py-1.5 text-xs font-bold transition <?= $idx === 0 ? 'bg-stone-900 text-white shadow-sm' : 'border border-stone-200 bg-white text-stone-700 hover:bg-stone-100' ?>"
          >
            <?= htmlspecialchars($cat, ENT_QUOTES, 'UTF-8') ?>
          </button>
        <?php endforeach; ?>
      </div>
    </div>

    <!-- 2-Column Menu Grid -->
    <div id="kiosk-menu-grid" class="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <?php foreach ($menuItems as $m): ?>
        <button
          type="button"
          data-category="<?= htmlspecialchars($m['category'], ENT_QUOTES, 'UTF-8') ?>"
          onclick="addKioskItem('<?= $m['id'] ?>')"
          <?= !$m['available'] ? 'disabled' : '' ?>
          class="kiosk-menu-card flex items-center gap-3 rounded-2xl border bg-white p-3 text-left shadow-sm transition <?= $m['available'] ? 'border-stone-200 hover:border-amber-500 hover:shadow-md active:scale-[0.99]' : 'border-rose-200 opacity-50 cursor-not-allowed' ?>"
        >
          <img src="<?= htmlspecialchars($m['image_url'], ENT_QUOTES, 'UTF-8') ?>" alt="<?= htmlspecialchars($m['name'], ENT_QUOTES, 'UTF-8') ?>" class="h-14 w-14 rounded-xl object-cover border border-stone-100 shrink-0" />
          <div class="min-w-0 flex-1">
            <div class="text-xs font-bold text-stone-900 truncate"><?= htmlspecialchars($m['name'], ENT_QUOTES, 'UTF-8') ?></div>
            <div class="text-[11px] text-stone-500"><?= htmlspecialchars($m['category'], ENT_QUOTES, 'UTF-8') ?></div>
            <div class="mt-1 flex items-center justify-between gap-2">
              <span class="text-xs font-extrabold text-amber-800"><?= number_format($m['price_m_vnd'], 0, ',', '.') ?>đ</span>
              <?php if ($m['available']): ?>
                <span class="rounded-lg bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800">+ Thêm</span>
              <?php else: ?>
                <span class="rounded-lg bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-600">Hết món</span>
              <?php endif; ?>
            </div>
          </div>
        </button>
      <?php endforeach; ?>
    </div>
  </div>

  <!-- CENTER: Live Kiosk Cart (3 cols, sticky) -->
  <div class="lg:col-span-3 lg:sticky lg:top-3.5 rounded-3xl border border-stone-200 bg-white p-4 shadow-sm space-y-3.5">
    <div class="flex items-center justify-between border-b border-stone-100 pb-2.5">
      <div>
        <div class="text-sm font-extrabold text-stone-900">Đơn Kiosk của bạn</div>
        <div class="text-[11px] text-stone-500">Chạm món hoặc gọi AI bên phải</div>
      </div>
      <button type="button" onclick="clearKioskCart()" class="text-xs font-semibold text-stone-400 hover:text-rose-600">Xóa hết</button>
    </div>

    <div id="kiosk-cart-list" class="max-h-72 overflow-y-auto space-y-2 text-xs text-stone-500">
      <div class="py-6 text-center text-stone-400">Chưa có món nào được chọn.</div>
    </div>

    <div class="border-t border-stone-100 pt-3 space-y-1 text-xs">
      <div class="flex items-center justify-between text-base font-extrabold text-stone-900">
        <span>Tổng cộng</span>
        <span id="kiosk-total" class="text-amber-800">0đ</span>
      </div>
    </div>

    <button onclick="checkoutKiosk()" class="w-full rounded-2xl bg-emerald-700 py-3 text-xs sm:text-sm font-bold text-white shadow hover:bg-emerald-800 transition">
      Xác nhận &amp; Thanh toán QR → Chuyển Barista
    </button>
  </div>

  <!-- RIGHT: Full Vertical AI Barista Kiosk Chat Box (4 cols, sticky) -->
  <aside id="kiosk-chat-aside" class="lg:col-span-4 lg:sticky lg:top-3.5 flex flex-col rounded-2xl border border-amber-200 bg-white shadow-sm overflow-hidden min-h-[680px] h-[82vh] lg:h-[calc(100vh-28px)]">
    <!-- Chat Header -->
    <div class="border-b border-amber-100 bg-gradient-to-r from-amber-900 via-amber-800 to-stone-900 px-4 py-3 text-white shrink-0">
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-2.5 min-w-0">
          <div class="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-400 text-stone-950 font-bold shadow-sm">✨</div>
          <div class="min-w-0">
            <div class="text-sm font-extrabold tracking-tight truncate">AI Barista Kiosk</div>
            <div class="text-[11px] text-amber-200 truncate">Tư vấn món &amp; Gọi món tự nhiên</div>
          </div>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onclick="toggleExpandChatPanel('kiosk-chat-aside', this)"
            class="rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-amber-100 hover:bg-white/20"
            title="Mở rộng / Thu gọn khung chat"
          >
            ⤢ Mở rộng
          </button>
          <button
            type="button"
            onclick="clearKioskChatHistory()"
            class="rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-amber-100 hover:bg-white/20"
            title="Làm mới cuộc trò chuyện"
          >
            Làm mới
          </button>
        </div>
      </div>
    </div>

    <!-- Scrollable Kiosk Chat Messages Area -->
    <div id="kiosk-chat-messages" class="flex-1 overflow-y-auto bg-stone-50/70 p-3.5 space-y-3">
      <div class="rounded-2xl border border-stone-200 bg-white p-3.5 shadow-sm space-y-2.5">
        <div class="flex items-center justify-between border-b border-stone-100 pb-2">
          <span class="text-[11px] font-extrabold text-amber-800">☕ Chào mừng bạn đến COFFEE HOUSE</span>
          <span class="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700">Sẵn sàng</span>
        </div>
        <div class="md-body">
          <p>Bạn có thể <strong>nói bằng giọng nói</strong> hoặc <strong>nhắn nhu cầu của mình</strong> ngay tại đây. AI Barista sẽ giúp bạn:</p>
          <ul>
            <li><strong>🎙️ Đặt món nhanh:</strong> Chọn món, size, mức đá/đường tự động vào giỏ Kiosk.</li>
            <li><strong>✨ Tư vấn theo khẩu vị &amp; sức khỏe:</strong> Gợi ý món ít đường, ít caffeine, giải nhiệt hoặc tránh thành phần dị ứng.</li>
          </ul>
        </div>
        <div class="space-y-1.5 pt-1">
          <div class="text-[10px] font-bold uppercase tracking-wider text-stone-400">Chạm để thử ngay:</div>
          <button
            type="button"
            onclick="sendKioskQuickChat('Cho mình 1 cà phê sữa ít đá và 1 bánh croissant')"
            class="w-full rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-left text-[11px] font-semibold text-amber-950 hover:bg-amber-100"
          >
            🎙️ &ldquo;Cho mình 1 cà phê sữa ít đá và 1 bánh croissant&rdquo;
          </button>
          <button
            type="button"
            onclick="sendKioskQuickChat('Tôi bị huyết áp cao, gợi ý giúp mình món ít caffeine & ít đường')"
            class="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-left text-[11px] font-semibold text-stone-700 hover:bg-stone-100"
          >
            💚 &ldquo;Tôi bị huyết áp cao, gợi ý giúp mình món ít caffeine &amp; ít đường&rdquo;
          </button>
          <button
            type="button"
            onclick="sendKioskQuickChat('Tư vấn đồ uống thanh mát không sữa, giá dưới 45.000đ')"
            class="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-left text-[11px] font-semibold text-stone-700 hover:bg-stone-100"
          >
            ✨ &ldquo;Tư vấn đồ uống thanh mát không sữa, giá dưới 45.000đ&rdquo;
          </button>
        </div>
      </div>
    </div>

    <!-- Bottom Docked Composer -->
    <form onsubmit="event.preventDefault(); submitKioskChat();" class="border-t border-stone-200 bg-white p-3 space-y-2 shrink-0">
      <div class="flex items-center justify-between text-[11px] text-stone-500">
        <span>AI Barista hỗ trợ gọi món &amp; tư vấn tức thì</span>
        <span class="font-mono text-[10px]">Enter để gửi</span>
      </div>
      <div class="flex items-end gap-2">
        <button
          type="button"
          id="kiosk-mic-btn"
          onclick="startVietnameseSpeech((t) => { document.getElementById('kiosk-chat-input').value = t; submitKioskChat(); }, this)"
          class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-stone-300 bg-stone-50 text-base hover:bg-amber-50"
          title="Nói tiếng Việt qua Microphone"
        >
          🎙️
        </button>
        <textarea
          id="kiosk-chat-input"
          rows="2"
          onkeydown="if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); submitKioskChat(); }"
          placeholder="Nhắn cho AI Barista (ví dụ: Cho mình 1 bạc xỉu ít đá, hoặc tư vấn món ít ngọt)..."
          class="flex-1 resize-none rounded-xl border border-stone-300 px-3 py-2 text-xs text-stone-900 outline-none focus:border-amber-600 focus:ring-1 focus:ring-amber-600"
        ></textarea>
        <button
          type="submit"
          id="kiosk-chat-send"
          class="flex h-10 shrink-0 items-center justify-center rounded-xl bg-amber-800 px-4 text-xs font-bold text-white shadow-sm hover:bg-amber-900 disabled:opacity-40"
        >
          Gửi
        </button>
      </div>
    </form>
  </aside>
</div>

<script>
let kioskCart = [];
let kioskChatSeq = 0;
let kioskChatHistory = [];

function filterKioskCategory(category, btnEl) {
  document.querySelectorAll('.kiosk-cat-tab').forEach((b) => {
    b.className = 'kiosk-cat-tab rounded-xl px-3.5 py-1.5 text-xs font-bold transition border border-stone-200 bg-white text-stone-700 hover:bg-stone-100';
  });
  if (btnEl) {
    btnEl.className = 'kiosk-cat-tab rounded-xl px-3.5 py-1.5 text-xs font-bold transition bg-stone-900 text-white shadow-sm';
  }
  document.querySelectorAll('.kiosk-menu-card').forEach((card) => {
    const match = category === 'Tất cả' || card.dataset.category === category;
    card.classList.toggle('hidden', !match);
  });
}

function addKioskItem(id, size = 'M', ice = 'NORMAL', sugarPercent = 100) {
  const ex = kioskCart.find((i) => i.product_id === id && i.size === size && i.ice === ice && Number(i.sugar_percent) === Number(sugarPercent));
  if (ex) ex.quantity += 1;
  else kioskCart.push({ product_id: id, size, quantity: 1, ice, sugar_percent: Number(sugarPercent) });
  refreshKioskCart();
  showToast('Đã thêm món vào đơn Kiosk!', 'success');
}

function handleKioskRecommendPick(btn, productId, size, ice, sugarPercent) {
  addKioskItem(productId, size, ice, sugarPercent);
  btn.textContent = '✓ Đã thêm';
  btn.className = 'shrink-0 rounded-xl bg-emerald-600 px-3 py-2 text-[11px] font-bold text-white shadow-sm';
}

function changeKioskQty(index, delta) {
  if (!kioskCart[index]) return;
  kioskCart[index].quantity += delta;
  if (kioskCart[index].quantity <= 0) {
    kioskCart.splice(index, 1);
  }
  refreshKioskCart();
}

function clearKioskCart() {
  kioskCart = [];
  refreshKioskCart();
}

async function refreshKioskCart() {
  const { data } = await apiFetch('/api/cart/preview', {
    method: 'POST',
    body: JSON.stringify({ items: kioskCart, order_type: 'dine_in' }),
  });
  const list = document.getElementById('kiosk-cart-list');
  if (!data.cart.items.length) {
    list.innerHTML = '<div class="py-6 text-center text-stone-400">Chưa có món nào được chọn.</div>';
  } else {
    list.innerHTML = data.cart.items.map((it, idx) => `
      <div class="flex items-center justify-between gap-2 rounded-xl bg-stone-50 px-3 py-2.5 text-stone-800 border border-stone-100">
        <div class="min-w-0 flex-1">
          <div class="font-bold text-stone-900 truncate">${escapeHtml(it.item_name)}</div>
          <div class="text-[11px] text-stone-500">Size ${escapeHtml(it.size)} · ${escapeHtml(formatIceVi(it.ice))} · ${it.sugar_percent}% đường</div>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button type="button" onclick="changeKioskQty(${idx}, -1)" class="flex h-6 w-6 items-center justify-center rounded-lg border border-stone-200 bg-white font-bold text-stone-700 hover:bg-stone-100">-</button>
          <span class="w-5 text-center font-extrabold">${it.quantity}</span>
          <button type="button" onclick="changeKioskQty(${idx}, 1)" class="flex h-6 w-6 items-center justify-center rounded-lg border border-stone-200 bg-white font-bold text-stone-700 hover:bg-stone-100">+</button>
        </div>
        <div class="w-16 text-right font-extrabold text-amber-800 shrink-0">${formatVnd(it.line_total_vnd)}</div>
      </div>
    `).join('');
  }
  document.getElementById('kiosk-total').textContent = formatVnd(data.cart.total_vnd);
}

function scrollKioskChatBottom() {
  const box = document.getElementById('kiosk-chat-messages');
  if (box) box.scrollTop = box.scrollHeight;
}

function appendKioskUserBubble(text) {
  const box = document.getElementById('kiosk-chat-messages');
  const div = document.createElement('div');
  div.className = 'flex justify-end';
  div.innerHTML = `
    <div class="max-w-[88%] rounded-2xl rounded-br-sm bg-amber-800 px-3.5 py-2.5 text-xs text-white shadow-sm">
      <div class="leading-relaxed">${escapeHtml(text)}</div>
    </div>
  `;
  box.appendChild(div);
  scrollKioskChatBottom();
}

function appendKioskAssistantCard(agentTitle, badgeText, innerHtml, rawJsonPayload = null) {
  const box = document.getElementById('kiosk-chat-messages');
  const div = document.createElement('div');
  div.className = 'rounded-2xl border border-stone-200/90 bg-white p-4 shadow-sm space-y-3';
  const xrayId = rawJsonPayload ? 'kiosk-xray-' + (++kioskChatSeq) : null;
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
  scrollKioskChatBottom();
}

function clearKioskChatHistory() {
  kioskChatHistory = [];
  const box = document.getElementById('kiosk-chat-messages');
  const welcome = box.firstElementChild;
  box.innerHTML = '';
  if (welcome) box.appendChild(welcome);
}

function sendKioskQuickChat(text) {
  document.getElementById('kiosk-chat-input').value = text;
  submitKioskChat();
}

async function submitKioskChat() {
  const input = document.getElementById('kiosk-chat-input');
  const text = input.value.trim();
  if (!text) return;

  appendKioskUserBubble(text);
  input.value = '';

  const box = document.getElementById('kiosk-chat-messages');
  const loaderId = 'kiosk-loader-' + (++kioskChatSeq);
  const loader = document.createElement('div');
  loader.id = loaderId;
  loader.className = 'rounded-2xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs font-medium text-amber-900';
  loader.textContent = '⏳ AI Barista đang tư vấn & xử lý yêu cầu của bạn...';
  box.appendChild(loader);
  scrollKioskChatBottom();

  const sendBtn = document.getElementById('kiosk-chat-send');
  sendBtn.disabled = true;

  try {
    const { data } = await apiFetch('/api/ai/voice-order', {
      method: 'POST',
      body: JSON.stringify({ transcript: text, current_cart: kioskCart, history: kioskChatHistory }),
    });
    document.getElementById(loaderId)?.remove();

    if (data.blocked) {
      appendKioskAssistantCard('AI Governance Guard', 'Blocked', `<div class="md-body"><blockquote>⚠️ ${escapeHtml(data.error)}</blockquote></div>`);
      return;
    }

    const aiOut = data.ai_structured_output || {};
    const isRecommendation =
      aiOut.intent === 'recommend_menu' ||
      ((aiOut.recommendations || []).length > 0 && (aiOut.items || []).length === 0);

    if (isRecommendation) {
      const mdReply = aiOut.markdown_reply || data.assistant_note;
      kioskChatHistory.push({ role: 'user', content: text }, { role: 'assistant', content: mdReply });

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
                <span class="rounded-md bg-white border border-stone-200 px-1.5 py-0.5 text-stone-700">Size ${escapeHtml(r.size)}</span>
                <span class="rounded-md bg-sky-50 border border-sky-200 px-1.5 py-0.5 text-sky-800">${escapeHtml(formatIceVi(r.ice))}</span>
                <span class="rounded-md bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-emerald-800">${r.sugar_percent}% đường</span>
              </div>
              <div class="text-[11px] leading-relaxed text-stone-600">${escapeHtml(r.reason)}</div>
            </div>
          </div>
          <button type="button" onclick="handleKioskRecommendPick(this, '${r.menu_item.id}', '${r.size}', '${r.ice}', ${r.sugar_percent})" class="shrink-0 rounded-xl bg-amber-800 px-3 py-2 text-[11px] font-bold text-white shadow-sm hover:bg-amber-900">+ Chọn</button>
        </div>
      `).join('');

      const bodyHtml = `
        <div class="md-body">${renderMarkdownHtml(mdReply)}</div>
        ${recsHtml ? `<div class="space-y-2 pt-1">${recsHtml}</div>` : ''}
      `;
      appendKioskAssistantCard('AI Barista Consultant', `${data.meta?.duration_ms ?? 0}ms`, bodyHtml, aiOut);
    } else if (aiOut.requires_clarification) {
      const q = aiOut.clarification_question || data.assistant_note;
      kioskChatHistory.push({ role: 'user', content: text }, { role: 'assistant', content: q });
      appendKioskAssistantCard('AI Barista Kiosk', 'Cần làm rõ', `<div class="md-body">${renderMarkdownHtml(q)}</div>`, aiOut);
    } else {
      kioskChatHistory.push({ role: 'user', content: text }, { role: 'assistant', content: data.assistant_note });
      if (data.cart && data.cart.items) {
        kioskCart = data.cart.items.map((it) => ({
          product_id: it.menu_item_id,
          size: it.size,
          quantity: it.quantity,
          ice: it.ice,
          sugar_percent: it.sugar_percent,
        }));
        await refreshKioskCart();

        const itemsCardHtml = data.cart.items.map((it) => `
          <div class="flex items-center justify-between gap-2.5 rounded-xl border border-stone-200 bg-stone-50/70 p-2 text-xs">
            <div class="flex items-center gap-2.5 min-w-0">
              <img src="${it.image_url}" class="h-10 w-10 rounded-lg object-cover border border-stone-200 shrink-0" />
              <div class="min-w-0">
                <div class="font-bold text-stone-900 truncate">${it.quantity}× ${escapeHtml(it.item_name)} <span class="text-stone-500 font-normal">(Size ${escapeHtml(it.size)})</span></div>
                <div class="mt-0.5 flex flex-wrap gap-1 text-[10px] font-semibold">
                  <span class="rounded bg-sky-50 border border-sky-200 px-1.5 py-0.2 text-sky-800">${escapeHtml(formatIceVi(it.ice))}</span>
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
            <span class="font-semibold text-emerald-900">☕ Đơn Kiosk tại quán</span>
            <span class="text-sm font-extrabold text-emerald-800">Tổng: ${formatVnd(data.cart.total_vnd)}</span>
          </div>
        `;
        appendKioskAssistantCard('AI Order Agent', `${data.meta?.duration_ms ?? 0}ms`, bodyHtml, aiOut);
      }
    }
  } catch (e) {
    document.getElementById(loaderId)?.remove();
    appendKioskAssistantCard('Lỗi kết nối', 'Error', `<div class="text-xs font-semibold text-rose-600">${escapeHtml(e.message)}</div>`);
  } finally {
    sendBtn.disabled = false;
  }
}

async function checkoutKiosk() {
  if (!kioskCart.length) return showToast('Vui lòng chọn ít nhất 1 món!', 'error');
  const { data } = await apiFetch('/api/orders/checkout', {
    method: 'POST',
    body: JSON.stringify({ items: kioskCart, order_type: 'dine_in', table_label: 'Kiosk Tự Phục Vụ', payment_method: 'qr_vnpay', source: 'self_service_kiosk' }),
  });
  showToast(`Đơn ${data.order.order_number} đã thanh toán & chuyển quầy Barista!`, 'success');
  kioskCart = [];
  refreshKioskCart();
}
</script>
