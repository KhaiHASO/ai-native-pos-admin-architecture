// Global Coffee POS Frontend Controller (Vanilla ES6+ interacting with PHP MVC REST endpoints)

function getActorId() {
  const el = document.getElementById('global-actor');
  if (el) return el.value;
  return localStorage.getItem('coffee_pos_actor') || 'owner_01';
}

// Persist selected role across page reloads
(function initActorSelect() {
  const el = document.getElementById('global-actor');
  if (!el) return;
  const saved = localStorage.getItem('coffee_pos_actor');
  if (saved && Array.from(el.options).some((o) => o.value === saved)) {
    el.value = saved;
  }
  el.addEventListener('change', () => {
    localStorage.setItem('coffee_pos_actor', el.value);
    showToast(`Đã chuyển vai trò: ${el.options[el.selectedIndex].text}`);
  });
})();

function formatVnd(amount) {
  return Number(amount || 0).toLocaleString('vi-VN') + 'đ';
}

function showToast(msg, tone = 'info') {
  const box = document.getElementById('toast-box');
  if (!box) return;
  const div = document.createElement('div');
  const cls =
    tone === 'error'
      ? 'bg-rose-700 text-white'
      : tone === 'success'
        ? 'bg-emerald-700 text-white'
        : 'bg-stone-900 text-white';
  div.className = `rounded-xl px-4 py-2.5 text-xs font-semibold shadow-lg transition ${cls}`;
  div.textContent = msg;
  box.appendChild(div);
  setTimeout(() => div.remove(), 3500);
}

async function apiFetch(url, options = {}) {
  const headers = Object.assign(
    {
      'Content-Type': 'application/json',
      'X-Actor-Id': getActorId(),
    },
    options.headers || {}
  );
  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok && !data.blocked) {
    throw new Error(data.error || `HTTP ${res.status}`);
  }
  return { status: res.status, data };
}

async function updatePosSetting(patch) {
  await apiFetch('/api/settings', { method: 'PATCH', body: JSON.stringify(patch) });
  showToast('Đã cập nhật cấu hình AI Governance', 'success');
}

async function toggleOfflineMode(nextVal) {
  await updatePosSetting({ ai_offline_mode: nextVal });
  location.reload();
}

async function toggleKillSwitch(nextVal) {
  await updatePosSetting({ kill_switch: nextVal });
  location.reload();
}

async function resetDemoDatabase() {
  await apiFetch('/api/reset', { method: 'POST', body: '{}' });
  showToast('Đã khôi phục dữ liệu Quán Cà Phê mẫu!', 'success');
  setTimeout(() => location.reload(), 400);
}

function renderMarkdownHtml(text) {
  if (window.marked && typeof window.marked.parse === 'function') {
    return window.marked.parse(text || '');
  }
  return String(text || '').replace(/\n/g, '<br/>');
}

function startVietnameseSpeech(onResult, btnEl) {
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRec) {
    showToast('Trình duyệt chưa bật Web Speech API (Chrome/Edge hỗ trợ tốt nhất). Bạn có thể nhập chữ hoặc bấm câu mẫu!', 'error');
    return;
  }
  const rec = new SpeechRec();
  rec.lang = 'vi-VN';
  rec.interimResults = false;
  rec.maxAlternatives = 1;
  if (btnEl) btnEl.classList.add('animate-pulse', 'bg-rose-600', 'text-white');

  rec.onresult = (event) => {
    const transcript = event.results[0][0].transcript;
    onResult(transcript);
  };
  rec.onerror = () => showToast('Không nhận được âm thanh microphone — hãy thử nhập hoặc bấm câu mẫu.', 'error');
  rec.onend = () => {
    if (btnEl) btnEl.classList.remove('animate-pulse', 'bg-rose-600', 'text-white');
  };
  rec.start();
}

function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, (m) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[m]));
}

function formatIceVi(ice) {
  const map = { NORMAL: 'Đá thường', LESS: 'Ít đá', NONE: 'Không đá', EXTRA: 'Nhiều đá' };
  return map[String(ice || 'NORMAL').toUpperCase()] || String(ice || 'Đá thường');
}

function toggleExpandChatPanel(panelId, btnEl) {
  const panel = document.getElementById(panelId);
  if (!panel) return;
  const isExpanded = panel.getAttribute('data-expanded') === 'true';

  if (!isExpanded) {
    if (!panel.dataset.origClass) {
      panel.dataset.origClass = panel.className;
    }
    panel.className = 'fixed inset-y-3 right-3 z-50 w-[min(94vw,780px)] h-[calc(100vh-24px)] flex flex-col rounded-2xl border border-amber-300 bg-white shadow-2xl overflow-hidden';
    panel.setAttribute('data-expanded', 'true');
    if (btnEl) btnEl.textContent = '⤡ Thu gọn';
  } else {
    panel.className = panel.dataset.origClass || panel.className;
    panel.setAttribute('data-expanded', 'false');
    if (btnEl) btnEl.textContent = '⤢ Mở rộng';
  }
}
