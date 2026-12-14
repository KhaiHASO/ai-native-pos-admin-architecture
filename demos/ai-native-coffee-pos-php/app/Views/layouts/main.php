<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title><?= htmlspecialchars($pageTitle ?? 'AI-Native Coffee POS', ENT_QUOTES, 'UTF-8') ?></title>
  <script src="https://cdn.tailwindcss.com"></script>
  <script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.3/dist/chart.umd.min.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/marked/marked.min.js"></script>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; background: #faf8f5; color: #1c1917; }
    .md-body { font-size: 0.8125rem; line-height: 1.62; color: #292524; }
    .md-body > *:first-child { margin-top: 0 !important; }
    .md-body > *:last-child { margin-bottom: 0 !important; }
    .md-body h1 { font-size: 1rem; font-weight: 800; color: #1c1917; border-bottom: 1px solid #e7e5e4; padding-bottom: 0.35rem; margin: 0.85rem 0 0.5rem; }
    .md-body h2 { font-size: 0.92rem; font-weight: 700; color: #1c1917; border-bottom: 1px solid #f5f5f4; padding-bottom: 0.25rem; margin: 0.75rem 0 0.45rem; }
    .md-body h3 { font-size: 0.85rem; font-weight: 700; color: #78350f; margin: 0.65rem 0 0.35rem; }
    .md-body h4 { font-size: 0.78rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.03em; color: #57534e; margin: 0.5rem 0 0.25rem; }
    .md-body p { margin-bottom: 0.5rem; }
    .md-body strong { font-weight: 700; color: #1c1917; }
    .md-body ul { list-style: disc; margin: 0.4rem 0 0.6rem 1.25rem; }
    .md-body ol { list-style: decimal; margin: 0.4rem 0 0.6rem 1.25rem; }
    .md-body li { margin-bottom: 0.25rem; padding-left: 0.15rem; }
    .md-body li::marker { color: #b45309; font-weight: 600; }
    .md-body blockquote { border-left: 3px solid #d97706; background: #fffbeb; padding: 0.5rem 0.75rem; border-radius: 0 0.75rem 0.75rem 0; margin: 0.55rem 0; color: #78350f; font-size: 0.78rem; }
    .md-body code { background: #fef3c7; border: 1px solid #fde68a; color: #92400e; padding: 0.08rem 0.35rem; border-radius: 0.375rem; font-size: 0.75rem; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .md-body pre { background: #0c0a09; color: #f5f5f4; border-radius: 0.75rem; padding: 0.75rem; overflow-x: auto; margin: 0.6rem 0; font-size: 0.73rem; line-height: 1.5; }
    .md-body pre code { background: transparent; border: none; color: inherit; padding: 0; font-size: inherit; }
    .md-body table { width: 100%; border-collapse: separate; border-spacing: 0; margin: 0.6rem 0; font-size: 0.76rem; border: 1px solid #e7e5e4; border-radius: 0.75rem; overflow: hidden; }
    .md-body th { background: #f5f5f4; font-weight: 700; color: #44403c; padding: 0.45rem 0.65rem; border-bottom: 1px solid #e7e5e4; text-align: left; }
    .md-body td { padding: 0.4rem 0.65rem; border-bottom: 1px solid #f5f5f4; color: #292524; font-variant-numeric: tabular-nums; }
    .md-body tr:last-child td { border-bottom: none; }
    .md-body tr:nth-child(even) td { background: #fafaf9; }
    .md-body hr { border: none; border-top: 1px solid #e7e5e4; margin: 0.75rem 0; }
  </style>
</head>
<body class="min-h-screen flex flex-col">

  <!-- Top Navigation & Governance Bar -->
  <header class="sticky top-0 z-40 border-b border-stone-200 bg-white/95 backdrop-blur">
    <div class="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-2.5">
      <div class="flex items-center gap-3">
        <a href="/" class="flex items-center gap-2">
          <div class="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-800 text-white font-bold shadow-sm">☕</div>
          <div>
            <div class="text-sm font-extrabold tracking-tight text-stone-900">COFFEE POS <span class="text-amber-700">AI-Native</span></div>
            <div class="text-[11px] text-stone-500">Full PHP 8 MVC · DeepSeek Platform</div>
          </div>
        </a>

        <nav class="ml-3 hidden lg:flex items-center gap-1 text-xs font-semibold">
          <?php
          $navs = [
              ['/', 'Bán hàng POS'],
              ['/kiosk', 'Self-Service Kiosk'],
              ['/kds', 'KDS Pha chế'],
              ['/inventory', 'Kho & BOM'],
              ['/manager', 'AI Manager & Dự báo'],
              ['/governance', 'Proactive & Governance'],
          ];
          foreach ($navs as [$href, $label]):
              $active = ($activeRoute ?? '/') === $href;
          ?>
            <a href="<?= $href ?>" class="rounded-xl px-3 py-1.5 transition <?= $active ? 'bg-amber-800 text-white shadow-sm' : 'text-stone-600 hover:bg-stone-100' ?>">
              <?= $label ?>
              <?php if ($href === '/governance' && (($pendingApprovalsCount ?? 0) + ($openAlertsCount ?? 0)) > 0): ?>
                <span class="ml-1 rounded-full bg-rose-500 px-1.5 py-0.2 text-[10px] text-white"><?= ($pendingApprovalsCount ?? 0) + ($openAlertsCount ?? 0) ?></span>
              <?php endif; ?>
            </a>
          <?php endforeach; ?>
        </nav>
      </div>

      <!-- Live Controls -->
      <div class="flex flex-wrap items-center gap-2 text-xs">
        <select id="global-actor" class="rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 font-medium text-stone-800">
          <?php foreach ($users as $u): ?>
            <option value="<?= htmlspecialchars($u['id'], ENT_QUOTES, 'UTF-8') ?>">
              Role: <?= htmlspecialchars($u['role'], ENT_QUOTES, 'UTF-8') ?> (<?= htmlspecialchars($u['name'], ENT_QUOTES, 'UTF-8') ?>)
            </option>
          <?php endforeach; ?>
        </select>

        <select id="global-policy" onchange="updatePosSetting({ policy_mode: this.value })" class="rounded-lg border border-stone-200 bg-stone-50 px-2 py-1.5 font-medium text-stone-800">
          <option value="safe" <?= $settings['policy_mode'] === 'safe' ? 'selected' : '' ?>>Policy: An toàn</option>
          <option value="balanced" <?= $settings['policy_mode'] === 'balanced' ? 'selected' : '' ?>>Policy: Cân bằng</option>
          <option value="advanced" <?= $settings['policy_mode'] === 'advanced' ? 'selected' : '' ?>>Policy: Nâng cao</option>
        </select>

        <select id="global-model" onchange="updatePosSetting({ active_model: this.value })" class="rounded-lg border border-stone-200 bg-stone-50 px-2 py-1.5 font-medium text-amber-800">
          <option value="deepseek-flash" <?= $settings['active_model'] === 'deepseek-flash' ? 'selected' : '' ?>>DeepSeek-V4.1-Flash</option>
          <option value="deepseek-v4-pro" <?= $settings['active_model'] === 'deepseek-v4-pro' ? 'selected' : '' ?>>DeepSeek-V4-Pro</option>
        </select>

        <button
          id="btn-offline-mode"
          onclick="toggleOfflineMode(<?= $settings['ai_offline_mode'] ? 'false' : 'true' ?>)"
          class="rounded-lg px-2.5 py-1.5 font-semibold border <?= $settings['ai_offline_mode'] ? 'bg-amber-100 border-amber-400 text-amber-900' : 'bg-emerald-50 border-emerald-200 text-emerald-800' ?>"
          title="Giả lập mất kết nối AI để kiểm chứng POS vẫn chạy ổn định"
        >
          <?= $settings['ai_offline_mode'] ? 'AI Offline Fallback' : 'Online · DeepSeek' ?>
        </button>

        <button
          onclick="toggleKillSwitch(<?= $settings['kill_switch'] ? 'false' : 'true' ?>)"
          class="rounded-lg px-2.5 py-1.5 font-semibold <?= $settings['kill_switch'] ? 'bg-rose-600 text-white' : 'border border-stone-200 bg-white text-stone-700 hover:bg-stone-100' ?>"
        >
          <?= $settings['kill_switch'] ? 'KILL SWITCH: ON' : 'Kill Switch' ?>
        </button>

        <button onclick="resetDemoDatabase()" class="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 font-medium text-stone-600 hover:bg-stone-100">
          Reset Demo
        </button>
      </div>
    </div>

    <!-- Mobile Nav -->
    <div class="flex lg:hidden gap-1 overflow-x-auto border-t border-stone-100 px-3 py-1.5 text-xs font-semibold">
      <a href="/" class="shrink-0 rounded-lg px-2.5 py-1 <?= ($activeRoute ?? '') === '/' ? 'bg-amber-800 text-white' : 'text-stone-600' ?>">POS</a>
      <a href="/kiosk" class="shrink-0 rounded-lg px-2.5 py-1 <?= ($activeRoute ?? '') === '/kiosk' ? 'bg-amber-800 text-white' : 'text-stone-600' ?>">Kiosk</a>
      <a href="/kds" class="shrink-0 rounded-lg px-2.5 py-1 <?= ($activeRoute ?? '') === '/kds' ? 'bg-amber-800 text-white' : 'text-stone-600' ?>">KDS</a>
      <a href="/inventory" class="shrink-0 rounded-lg px-2.5 py-1 <?= ($activeRoute ?? '') === '/inventory' ? 'bg-amber-800 text-white' : 'text-stone-600' ?>">Kho BOM</a>
      <a href="/manager" class="shrink-0 rounded-lg px-2.5 py-1 <?= ($activeRoute ?? '') === '/manager' ? 'bg-amber-800 text-white' : 'text-stone-600' ?>">AI Manager</a>
      <a href="/governance" class="shrink-0 rounded-lg px-2.5 py-1 <?= ($activeRoute ?? '') === '/governance' ? 'bg-amber-800 text-white' : 'text-stone-600' ?>">Governance</a>
    </div>
  </header>

  <main class="mx-auto w-full max-w-[1600px] flex-1 p-4">
    <?= $content ?>
  </main>

  <div id="toast-box" class="fixed bottom-4 right-4 z-50 space-y-2"></div>
  <script src="/assets/js/pos-app.js"></script>
</body>
</html>
