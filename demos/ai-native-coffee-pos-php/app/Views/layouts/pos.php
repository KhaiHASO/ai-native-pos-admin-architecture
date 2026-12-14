<!DOCTYPE html>
<html lang="vi">
<?php require __DIR__ . '/_head.php'; ?>
<body class="min-h-screen bg-[#faf8f5] text-stone-900 flex">
  <?php
  $alertsTotal = ($pendingApprovalsCount ?? 0) + ($openAlertsCount ?? 0);
  $posNavs = [
      ['/', 'POS', '🖥️'],
      ['/kds', 'KDS', '🔥'],
      ['/kiosk', 'Kiosk', '📱'],
      ['/manager', 'Admin', '📊'],
      ['/governance', 'AI Log', '🛡️'],
  ];
  $isOffline = !empty($settings['ai_offline_mode']);
  $isKill = !empty($settings['kill_switch']);
  ?>
  <!-- Compact Left Vertical POS Rail -->
  <aside class="sticky top-0 h-screen w-[74px] shrink-0 bg-stone-950 text-stone-300 flex flex-col items-center justify-between py-3.5 border-r border-stone-800 z-30">
    <a href="/" class="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-600 text-white text-lg font-extrabold shadow-md hover:bg-amber-500 transition" title="COFFEE POS AI-Native">
      ☕
    </a>

    <nav class="flex flex-col items-center gap-2 w-full px-1.5">
      <?php foreach ($posNavs as [$href, $label, $icon]):
        $isActive = ($activeRoute ?? '/') === $href;
      ?>
        <a
          href="<?= $href ?>"
          class="relative flex w-full flex-col items-center justify-center gap-0.5 rounded-xl py-2 px-1 text-[10px] font-bold transition <?= $isActive ? 'bg-amber-700 text-white shadow' : 'text-stone-400 hover:bg-stone-800 hover:text-white' ?>"
          title="<?= htmlspecialchars($label, ENT_QUOTES, 'UTF-8') ?>"
        >
          <span class="text-base leading-none"><?= $icon ?></span>
          <span><?= htmlspecialchars($label, ENT_QUOTES, 'UTF-8') ?></span>
          <?php if ($href === '/governance' && $alertsTotal > 0): ?>
            <span class="absolute top-1 right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-extrabold text-white">
              <?= $alertsTotal ?>
            </span>
          <?php endif; ?>
        </a>
      <?php endforeach; ?>
    </nav>

    <a
      href="/governance"
      class="flex flex-col items-center gap-1 rounded-xl border border-stone-800 bg-stone-900 px-2 py-2 text-[9px] font-bold text-stone-300 hover:border-stone-700 hover:text-white transition"
      title="Trạng thái AI & Governance"
    >
      <span class="h-2.5 w-2.5 rounded-full <?= $isKill ? 'bg-rose-500 animate-pulse' : ($isOffline ? 'bg-amber-400' : 'bg-emerald-400') ?>"></span>
      <span><?= $isKill ? 'Kill' : ($isOffline ? 'Offline' : 'Online') ?></span>
    </a>
  </aside>

  <main class="flex-1 min-w-0 p-3.5">
    <?= $content ?>
  </main>

  <div id="toast-box" class="fixed bottom-4 right-4 z-50 space-y-2"></div>
  <script src="/assets/js/pos-app.js"></script>
</body>
</html>
