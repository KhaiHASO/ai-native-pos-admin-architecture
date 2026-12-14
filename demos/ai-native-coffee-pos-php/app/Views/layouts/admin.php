<!DOCTYPE html>
<html lang="vi">
<?php require __DIR__ . '/_head.php'; ?>
<body class="min-h-screen bg-[#faf8f5] text-stone-900 flex">
  <?php
  $alertsTotal = ($pendingApprovalsCount ?? 0) + ($openAlertsCount ?? 0);
  $adminNavs = [
      ['/manager', '📊', 'AI Manager & Dự báo'],
      ['/inventory', '📦', 'Kho & Định mức BOM'],
      ['/kds', '🔥', 'KDS Quầy Pha Chế'],
      ['/governance', '🛡️', 'Proactive & Governance'],
  ];
  $posSwitchNavs = [
      ['/', '🖥️', 'Mở Máy POS'],
      ['/kiosk', '📱', 'Mở Kiosk Thuần'],
  ];
  ?>

  <!-- Mobile Backdrop -->
  <div id="admin-sidebar-backdrop" onclick="toggleAdminSidebar(false)" class="fixed inset-0 z-30 hidden bg-black/50 backdrop-blur-xs lg:hidden"></div>

  <!-- Full Left Admin Sidebar -->
  <aside id="admin-sidebar" class="fixed inset-y-0 left-0 z-40 w-56 shrink-0 bg-stone-950 text-stone-200 flex flex-col border-r border-stone-800 transform -translate-x-full transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0">
    <!-- Top Brand -->
    <div class="px-4 py-4 border-b border-stone-800 flex items-center justify-between gap-2">
      <a href="/manager" class="flex items-center gap-2.5">
        <div class="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-600 text-white text-base font-extrabold shadow-sm">☕</div>
        <div>
          <div class="text-sm font-extrabold tracking-tight text-white">COFFEE POS</div>
          <div class="text-[11px] text-amber-400 font-semibold">Admin Dashboard · AI-Native</div>
        </div>
      </a>
      <button type="button" onclick="toggleAdminSidebar(false)" class="lg:hidden rounded-lg p-1 text-stone-400 hover:bg-stone-800 hover:text-white" title="Đóng menu">✕</button>
    </div>

    <!-- Scrollable Navigation -->
    <nav class="flex-1 overflow-y-auto px-3 py-4 space-y-5">
      <div>
        <div class="px-2.5 pb-2 text-[10px] font-bold uppercase tracking-wider text-stone-500">Quản trị &amp; Vận hành</div>
        <div class="space-y-1">
          <?php foreach ($adminNavs as [$href, $icon, $label]):
            $isActive = ($activeRoute ?? '') === $href;
          ?>
            <a
              href="<?= $href ?>"
              class="flex items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold transition <?= $isActive ? 'bg-amber-700 text-white shadow-sm' : 'text-stone-300 hover:bg-stone-800 hover:text-white' ?>"
            >
              <span class="flex items-center gap-2.5 truncate">
                <span class="text-sm leading-none"><?= $icon ?></span>
                <span class="truncate"><?= htmlspecialchars($label, ENT_QUOTES, 'UTF-8') ?></span>
              </span>
              <?php if ($href === '/governance' && $alertsTotal > 0): ?>
                <span class="ml-2 shrink-0 rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-extrabold text-white"><?= $alertsTotal ?></span>
              <?php endif; ?>
            </a>
          <?php endforeach; ?>
        </div>
      </div>

      <div>
        <div class="px-2.5 pb-2 text-[10px] font-bold uppercase tracking-wider text-stone-500">Màn hình bán hàng</div>
        <div class="space-y-1">
          <?php foreach ($posSwitchNavs as [$href, $icon, $label]): ?>
            <a
              href="<?= $href ?>"
              class="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-stone-300 hover:bg-stone-800 hover:text-white transition"
            >
              <span class="text-sm leading-none"><?= $icon ?></span>
              <span><?= htmlspecialchars($label, ENT_QUOTES, 'UTF-8') ?></span>
            </a>
          <?php endforeach; ?>
        </div>
      </div>
    </nav>

    <!-- Bottom AI Governance Controls Panel -->
    <div class="border-t border-stone-800 bg-stone-900/70 p-3 space-y-2 text-[11px]">
      <div class="text-[10px] font-bold uppercase tracking-wider text-stone-400">AI Governance Controls</div>

      <select id="global-actor" class="w-full rounded-lg border border-stone-700 bg-stone-800 px-2.5 py-1.5 font-medium text-stone-100 outline-none focus:border-amber-500">
        <?php foreach ($users as $u): ?>
          <option value="<?= htmlspecialchars($u['id'], ENT_QUOTES, 'UTF-8') ?>">
            Role: <?= htmlspecialchars($u['role'], ENT_QUOTES, 'UTF-8') ?> (<?= htmlspecialchars($u['name'], ENT_QUOTES, 'UTF-8') ?>)
          </option>
        <?php endforeach; ?>
      </select>

      <select id="global-policy" onchange="updatePosSetting({ policy_mode: this.value })" class="w-full rounded-lg border border-stone-700 bg-stone-800 px-2.5 py-1.5 font-medium text-stone-100 outline-none focus:border-amber-500">
        <option value="safe" <?= $settings['policy_mode'] === 'safe' ? 'selected' : '' ?>>Policy: An toàn</option>
        <option value="balanced" <?= $settings['policy_mode'] === 'balanced' ? 'selected' : '' ?>>Policy: Cân bằng</option>
        <option value="advanced" <?= $settings['policy_mode'] === 'advanced' ? 'selected' : '' ?>>Policy: Nâng cao</option>
      </select>

      <select id="global-model" onchange="updatePosSetting({ active_model: this.value })" class="w-full rounded-lg border border-stone-700 bg-stone-800 px-2.5 py-1.5 font-medium text-amber-300 outline-none focus:border-amber-500">
        <option value="deepseek-flash" <?= $settings['active_model'] === 'deepseek-flash' ? 'selected' : '' ?>>DeepSeek-V4.1-Flash</option>
        <option value="deepseek-v4-pro" <?= $settings['active_model'] === 'deepseek-v4-pro' ? 'selected' : '' ?>>DeepSeek-V4-Pro</option>
      </select>

      <div class="grid grid-cols-2 gap-1.5">
        <button
          id="btn-offline-mode"
          type="button"
          onclick="toggleOfflineMode(<?= $settings['ai_offline_mode'] ? 'false' : 'true' ?>)"
          class="rounded-lg px-2 py-1.5 font-semibold border transition truncate <?= $settings['ai_offline_mode'] ? 'bg-amber-900/60 border-amber-500 text-amber-200' : 'bg-emerald-950/70 border-emerald-700 text-emerald-300' ?>"
          title="Giả lập mất kết nối AI để kiểm chứng POS vẫn chạy ổn định"
        >
          <?= $settings['ai_offline_mode'] ? 'Offline Mode' : 'Online · AI' ?>
        </button>

        <button
          type="button"
          onclick="toggleKillSwitch(<?= $settings['kill_switch'] ? 'false' : 'true' ?>)"
          class="rounded-lg px-2 py-1.5 font-semibold transition truncate <?= $settings['kill_switch'] ? 'bg-rose-600 text-white' : 'border border-stone-700 bg-stone-800 text-stone-200 hover:bg-stone-700' ?>"
        >
          <?= $settings['kill_switch'] ? 'KILL: ON' : 'Kill Switch' ?>
        </button>
      </div>

      <button
        type="button"
        onclick="resetDemoDatabase()"
        class="w-full rounded-lg border border-stone-700 bg-stone-800/80 px-2.5 py-1.5 font-medium text-stone-300 hover:bg-stone-700 hover:text-white transition"
      >
        Reset Demo Data
      </button>
    </div>
  </aside>

  <!-- Mobile Sidebar Toggle Button (No Header Bar) -->
  <button
    type="button"
    onclick="toggleAdminSidebar(true)"
    class="lg:hidden fixed bottom-4 left-4 z-50 flex items-center gap-1.5 rounded-full bg-stone-950 px-4 py-2.5 text-xs font-bold text-white shadow-lg border border-stone-700 hover:bg-stone-800"
  >
    ☰ Menu Admin
  </button>

  <main class="flex-1 min-w-0 p-4 sm:p-5 overflow-x-hidden">
    <div class="mx-auto max-w-[1200px]">
      <?= $content ?>
    </div>
  </main>

  <?php require __DIR__ . '/_admin_chat.php'; ?>

  <div id="toast-box" class="fixed top-4 right-4 z-50 space-y-2"></div>
  <script src="/assets/js/pos-app.js"></script>
  <script>
    function toggleAdminSidebar(open) {
      const aside = document.getElementById('admin-sidebar');
      const backdrop = document.getElementById('admin-sidebar-backdrop');
      if (!aside || !backdrop) return;
      if (open) {
        aside.classList.remove('-translate-x-full');
        backdrop.classList.remove('hidden');
      } else {
        aside.classList.add('-translate-x-full');
        backdrop.classList.add('hidden');
      }
    }
  </script>
</body>
</html>
