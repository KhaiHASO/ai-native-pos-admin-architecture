<?php
$routeContextMap = [
    '/manager' => [
        'label' => 'AI Manager',
        'prompts' => [
            'Hôm nay quán bán thế nào? Món nào lợi nhuận gộp cao nhất? Có dấu hiệu gian lận hay thiếu nguyên liệu không?',
            'Dùng Text-to-SQL thống kê top 5 món bán chạy nhất và doanh thu từng món',
            'Kiểm tra tồn kho và tạo đơn nhập nháp cho các nguyên liệu sắp hết',
        ],
    ],
    '/inventory' => [
        'label' => 'Kho & BOM',
        'prompts' => [
            'Kiểm tra tồn kho hiện tại và liệt kê nguyên liệu sắp dưới ngưỡng tối thiểu',
            'Kiểm tra tồn kho và tạo đơn nhập nháp cho các nguyên liệu sắp hết',
            'Dùng Text-to-SQL thống kê lượng tiêu thụ cà phê và trà đào hôm nay',
        ],
    ],
    '/kds' => [
        'label' => 'KDS Pha chế',
        'prompts' => [
            'Tối ưu thứ tự pha chế hàng đợi KDS hiện tại',
            'Kiểm tra các đơn hàng đang chờ trên KDS và nguyên liệu có đủ pha chế không?',
            'Hôm nay quầy Barista có đơn nào bị trễ hoặc hủy bất thường không?',
        ],
    ],
    '/governance' => [
        'label' => 'Governance',
        'prompts' => [
            'Tổng hợp các cảnh báo rủi ro, gian lận và yêu cầu đang chờ phê duyệt',
            'Kiểm tra tồn kho và tạo đơn nhập nháp cho các nguyên liệu sắp hết',
            'Dùng Text-to-SQL thống kê nhật ký hoạt động AI và doanh thu hôm nay',
        ],
    ],
];
$ctxInfo = $routeContextMap[$activeRoute ?? '/manager'] ?? $routeContextMap['/manager'];
?>

<!-- Right Sticky Full-Height AI Admin Copilot Panel -->
<aside id="admin-chat-panel" class="fixed inset-y-0 right-0 z-40 w-[min(94vw,430px)] lg:sticky lg:top-0 lg:h-screen lg:w-[420px] xl:w-[460px] shrink-0 flex flex-col border-l border-stone-200 bg-white shadow-sm transform translate-x-full transition-transform duration-200 lg:translate-x-0">
  <!-- Chat Header -->
  <div class="border-b border-amber-100 bg-gradient-to-r from-amber-900 via-amber-800 to-stone-900 px-4 py-3 text-white shrink-0">
    <div class="flex items-center justify-between gap-2">
      <div class="flex items-center gap-2.5 min-w-0">
        <div class="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-400 text-stone-950 font-bold shadow-sm">✨</div>
        <div class="min-w-0">
          <div class="flex items-center gap-1.5">
            <span class="text-sm font-extrabold tracking-tight truncate">AI Admin Copilot</span>
            <span class="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-bold text-amber-200 shrink-0">
              <?= htmlspecialchars($ctxInfo['label'], ENT_QUOTES, 'UTF-8') ?>
            </span>
          </div>
          <div class="text-[11px] text-amber-200 truncate">Function Calling · Text-to-SQL · Generative UI</div>
        </div>
      </div>

      <div class="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onclick="toggleExpandChatPanel('admin-chat-panel', this)"
          class="rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-amber-100 hover:bg-white/20"
          title="Mở rộng / Thu gọn khung chat"
        >
          ⤢ Mở rộng
        </button>
        <button
          type="button"
          onclick="clearAdminChatHistory()"
          class="rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-amber-100 hover:bg-white/20"
          title="Xóa lịch sử trò chuyện"
        >
          Làm mới
        </button>
        <button
          type="button"
          onclick="toggleAdminChatDrawer(false)"
          class="lg:hidden rounded-lg bg-white/10 px-2 py-1 text-xs font-bold text-amber-100 hover:bg-white/20"
          title="Đóng bảng chat"
        >
          ✕
        </button>
      </div>
    </div>
  </div>

  <!-- Scrollable Admin Chat Messages Area -->
  <div id="admin-chat-messages" class="flex-1 overflow-y-auto bg-stone-50/70 p-3.5 space-y-3">
    <div class="rounded-2xl border border-stone-200 bg-white p-3.5 shadow-sm space-y-2.5">
      <div class="flex items-center justify-between border-b border-stone-100 pb-2">
        <span class="text-[11px] font-extrabold text-amber-800">📊 Trợ lý Điều hành Quán (Full Context)</span>
        <span class="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700">Sẵn sàng</span>
      </div>
      <div class="md-body">
        <p>Tôi được kết nối trực tiếp tới dữ liệu SQLite, kho định mức BOM, KDS pha chế và hệ thống kiểm soát Policy. Hãy hỏi bằng tiếng Việt tự nhiên:</p>
        <ul>
          <li><strong>📈 Báo cáo &amp; Lợi nhuận:</strong> Doanh thu, AOV, biên lợi nhuận gộp từng món.</li>
          <li><strong>🗄️ Text-to-SQL:</strong> Truy vấn trực tiếp số liệu đơn hàng, món bán chạy.</li>
          <li><strong>📦 Kho &amp; KDS:</strong> Kiểm tra tồn kho, lập đơn nhập nháp, tối ưu hàng đợi pha chế.</li>
        </ul>
      </div>
      <div class="space-y-1.5 pt-1">
        <div class="text-[10px] font-bold uppercase tracking-wider text-stone-400">Gợi ý theo màn hình <?= htmlspecialchars($ctxInfo['label'], ENT_QUOTES, 'UTF-8') ?>:</div>
        <?php foreach ($ctxInfo['prompts'] as $idx => $qPrompt): ?>
          <button
            type="button"
            onclick='askAdminCopilot(<?= json_encode($qPrompt, JSON_UNESCAPED_UNICODE) ?>)'
            class="w-full rounded-xl border px-3 py-2 text-left text-[11px] font-semibold transition <?= $idx === 0 ? 'border-amber-200 bg-amber-50/70 text-amber-950 hover:bg-amber-100' : 'border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100' ?>"
          >
            <?= $idx === 0 ? '✨' : ($idx === 1 ? '🗄️' : '📦') ?> &ldquo;<?= htmlspecialchars($qPrompt, ENT_QUOTES, 'UTF-8') ?>&rdquo;
          </button>
        <?php endforeach; ?>
      </div>
    </div>
  </div>

  <!-- Bottom Docked Composer -->
  <form onsubmit="event.preventDefault(); submitAdminChat();" class="border-t border-stone-200 bg-white p-3 space-y-2 shrink-0">
    <div class="flex items-center justify-between text-[11px] text-stone-500">
      <span>Hỗ trợ Markdown, Bảng đầy đủ, SQL &amp; Approval</span>
      <span class="font-mono text-[10px]">Enter để gửi</span>
    </div>
    <div class="flex items-end gap-2">
      <button
        type="button"
        id="admin-mic-btn"
        onclick="startVietnameseSpeech((t) => { document.getElementById('admin-chat-input').value = t; submitAdminChat(); }, this)"
        class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-stone-300 bg-stone-50 text-base hover:bg-amber-50"
        title="Nói tiếng Việt qua Microphone"
      >
        🎙️
      </button>
      <textarea
        id="admin-chat-input"
        rows="2"
        onkeydown="if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); submitAdminChat(); }"
        placeholder="Hỏi AI Admin bất kỳ nghiệp vụ nào (doanh thu, SQL, kho BOM, KDS, gian lận)..."
        class="flex-1 resize-none rounded-xl border border-stone-300 px-3 py-2 text-xs text-stone-900 outline-none focus:border-amber-600 focus:ring-1 focus:ring-amber-600"
      ></textarea>
      <button
        type="submit"
        id="admin-chat-send"
        class="flex h-10 shrink-0 items-center justify-center rounded-xl bg-amber-800 px-4 text-xs font-bold text-white shadow-sm hover:bg-amber-900 disabled:opacity-40"
      >
        Gửi
      </button>
    </div>
  </form>
</aside>

<!-- Mobile Floating Open Chat Button -->
<button
  type="button"
  onclick="toggleAdminChatDrawer(true)"
  class="lg:hidden fixed bottom-4 right-4 z-30 flex items-center gap-1.5 rounded-full bg-amber-800 px-4 py-2.5 text-xs font-bold text-white shadow-lg hover:bg-amber-900"
>
  ✨ AI Copilot
</button>

<script>
const ADMIN_CHAT_STORAGE_KEY = 'coffee_pos_admin_chat_v1';
let adminDefaultWelcomeHtml = '';

document.addEventListener('DOMContentLoaded', () => {
  const box = document.getElementById('admin-chat-messages');
  if (!box) return;
  adminDefaultWelcomeHtml = box.innerHTML;
  const saved = sessionStorage.getItem(ADMIN_CHAT_STORAGE_KEY);
  if (saved) {
    box.innerHTML = saved;
    scrollAdminChatBottom();
  }
});

function toggleAdminChatDrawer(open) {
  const panel = document.getElementById('admin-chat-panel');
  if (!panel) return;
  if (open) {
    panel.classList.remove('translate-x-full');
  } else {
    panel.classList.add('translate-x-full');
  }
}

function scrollAdminChatBottom() {
  const box = document.getElementById('admin-chat-messages');
  if (box) box.scrollTop = box.scrollHeight;
}

function saveAdminChatState() {
  const box = document.getElementById('admin-chat-messages');
  if (!box) return;
  sessionStorage.setItem(ADMIN_CHAT_STORAGE_KEY, box.innerHTML);
}

function clearAdminChatHistory() {
  const box = document.getElementById('admin-chat-messages');
  if (!box) return;
  if (adminDefaultWelcomeHtml) {
    box.innerHTML = adminDefaultWelcomeHtml;
  }
  sessionStorage.removeItem(ADMIN_CHAT_STORAGE_KEY);
}

function appendAdminUserBubble(text) {
  const box = document.getElementById('admin-chat-messages');
  const div = document.createElement('div');
  div.className = 'flex justify-end';
  div.innerHTML = `
    <div class="max-w-[88%] rounded-2xl rounded-br-sm bg-amber-800 px-3.5 py-2.5 text-xs text-white shadow-sm">
      <div class="leading-relaxed">${escapeHtml(text)}</div>
    </div>
  `;
  box.appendChild(div);
  scrollAdminChatBottom();
}

function appendAdminAssistantCard(agentTitle, badgeText, innerHtml, rawJsonPayload = null, toolsList = []) {
  const box = document.getElementById('admin-chat-messages');
  const div = document.createElement('div');
  div.className = 'admin-ai-card rounded-2xl border border-stone-200/90 bg-white p-4 shadow-sm space-y-3';

  const toolsHtml = (toolsList && toolsList.length) ? `
    <div class="flex flex-wrap gap-1">
      ${toolsList.map((t) => `<span class="rounded-md bg-stone-100 border border-stone-200 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-stone-700">${escapeHtml(t.tool_name)} [${escapeHtml(t.policy_decision)}]</span>`).join('')}
    </div>
  ` : '';

  const footerHtml = rawJsonPayload ? `
    <div class="flex items-center justify-between border-t border-stone-100 pt-2 text-[10px] text-stone-400">
      <span>${escapeHtml(badgeText)}</span>
      <button type="button" onclick="this.closest('.admin-ai-card').querySelector('.admin-xray-pre').classList.toggle('hidden')" class="inline-flex items-center gap-1 rounded-md bg-stone-100 px-2 py-0.5 font-semibold text-stone-600 hover:bg-amber-50 hover:text-amber-900">
        🔍 X-Ray JSON
      </button>
    </div>
    <pre class="admin-xray-pre hidden max-h-56 overflow-auto rounded-xl bg-stone-950 p-3 text-[10px] leading-relaxed text-emerald-300">${escapeHtml(JSON.stringify(rawJsonPayload, null, 2))}</pre>
  ` : '';

  div.innerHTML = `
    <div class="flex items-center justify-between gap-2 border-b border-stone-100 pb-2">
      <div class="flex items-center gap-2 min-w-0">
        <span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-xs">✨</span>
        <span class="text-xs font-extrabold text-stone-900 truncate">${escapeHtml(agentTitle)}</span>
      </div>
      <span class="rounded-full bg-amber-50 border border-amber-200/80 px-2 py-0.5 text-[10px] font-bold text-amber-900 shrink-0">${escapeHtml(badgeText)}</span>
    </div>
    ${innerHtml}
    ${toolsHtml}
    ${footerHtml}
  `;
  box.appendChild(div);
  scrollAdminChatBottom();
  saveAdminChatState();
}

window.askAdminCopilot = function (promptText) {
  toggleAdminChatDrawer(true);
  const input = document.getElementById('admin-chat-input');
  if (!input) return;
  input.value = promptText;
  submitAdminChat();
};

async function submitAdminChat() {
  const input = document.getElementById('admin-chat-input');
  if (!input) return;
  const text = input.value.trim();
  if (!text) return;

  appendAdminUserBubble(text);
  input.value = '';

  const box = document.getElementById('admin-chat-messages');
  const loader = document.createElement('div');
  loader.className = 'rounded-2xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs font-medium text-amber-900';
  loader.textContent = '⏳ AI Admin Copilot đang phân tích dữ liệu & gọi tools...';
  box.appendChild(loader);
  scrollAdminChatBottom();

  const sendBtn = document.getElementById('admin-chat-send');
  sendBtn.disabled = true;

  try {
    const isKdsOptimize = /tối ưu thứ tự pha chế|hàng đợi kds/i.test(text);
    if (isKdsOptimize) {
      const { data } = await apiFetch('/api/ai/kds-optimize', { method: 'POST', body: '{}' });
      loader.remove();
      appendAdminAssistantCard(
        'AI Barista Queue Optimizer',
        'KDS AI',
        `<div class="md-body">${renderMarkdownHtml(data.advice || 'Không có gợi ý.')}</div>`,
        data
      );
      return;
    }

    const { data } = await apiFetch('/api/ai/manager', {
      method: 'POST',
      body: JSON.stringify({ prompt: text }),
    });
    loader.remove();

    let html = '';
    for (const blk of (data.outputs || [])) {
      if (blk.type === 'text') {
        html += `<div class="md-body">${renderMarkdownHtml(blk.content)}</div>`;
      } else if (blk.type === 'table') {
        html += `<div class="overflow-x-auto rounded-xl border border-stone-200 bg-white">
          <div class="bg-stone-50 px-3 py-1.5 text-[11px] font-bold border-b border-stone-200">${escapeHtml(blk.title)}</div>
          <table class="w-full text-left text-[11px]">
            <thead><tr>${blk.columns.map((c) => `<th class="px-2.5 py-1.5 border-b font-semibold whitespace-nowrap">${escapeHtml(c)}</th>`).join('')}</tr></thead>
            <tbody>${blk.rows.map((r) => `<tr>${blk.columns.map((c) => `<td class="px-2.5 py-1.5 border-b border-stone-100 whitespace-nowrap">${escapeHtml(String(r[c] ?? ''))}</td>`).join('')}</tr>`).join('')}</tbody>
          </table>
        </div>`;
      } else if (blk.type === 'alert') {
        html += `<div class="rounded-xl border border-rose-300 bg-rose-50 p-2.5 text-xs font-semibold text-rose-800">🚨 ${escapeHtml(blk.title)}: ${escapeHtml(blk.message)}</div>`;
      } else if (blk.type === 'approval') {
        html += `<div class="rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-950">⏳ <b>Cần phê duyệt (${escapeHtml(blk.approval.id)}):</b> ${escapeHtml(blk.message || '')} — <a href="/governance" class="underline font-bold">Mở Approval Center</a></div>`;
      }
    }

    if (data.sql_queries && data.sql_queries.length) {
      html += `<pre class="rounded-xl bg-stone-950 p-2.5 text-[10px] text-cyan-300 overflow-x-auto">SQL: ${escapeHtml(data.sql_queries.join('\n'))}</pre>`;
    }

    appendAdminAssistantCard(
      'AI Admin Copilot',
      `${data.duration_ms ?? 0}ms`,
      html || '<div class="text-xs text-stone-500">Hoàn tất.</div>',
      data,
      data.tool_calls || []
    );
  } catch (e) {
    loader.remove();
    appendAdminAssistantCard('Lỗi hệ thống', 'Error', `<div class="text-xs font-semibold text-rose-600">${escapeHtml(e.message)}</div>`);
  } finally {
    sendBtn.disabled = false;
  }
}
</script>
