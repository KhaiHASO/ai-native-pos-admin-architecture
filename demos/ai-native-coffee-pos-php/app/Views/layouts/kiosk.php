<!DOCTYPE html>
<html lang="vi">
<?php require __DIR__ . '/_head.php'; ?>
<body class="min-h-screen bg-[#faf8f5] text-stone-900">
  <main class="w-full max-w-[1680px] mx-auto px-4 py-3.5">
    <?= $content ?>
  </main>

  <!-- Subtle Demo Switcher (Bottom-Left) -->
  <div class="fixed bottom-3 left-3 z-40 flex items-center gap-1.5 rounded-full border border-stone-200 bg-white/80 px-2.5 py-1 text-[11px] font-semibold text-stone-500 shadow-sm backdrop-blur opacity-60 hover:opacity-100 transition">
    <a href="/" class="rounded-full px-2 py-0.5 hover:bg-stone-100 hover:text-stone-900">POS</a>
    <span class="text-stone-300">·</span>
    <a href="/manager" class="rounded-full px-2 py-0.5 hover:bg-stone-100 hover:text-stone-900">Admin</a>
  </div>

  <div id="toast-box" class="fixed bottom-4 right-4 z-50 space-y-2"></div>
  <script src="/assets/js/pos-app.js"></script>
</body>
</html>
