<?php
$t = $sales['today'];
?>

<div class="space-y-5">
  <div>
    <h1 class="text-lg font-extrabold text-stone-900">AI Manager · Dự Báo Nhu Cầu · Nhân Sự · Gian Lận &amp; Text-to-SQL</h1>
    <p class="text-xs text-stone-500">
      Chủ quán quản lý bằng ngôn ngữ tự nhiên; hệ thống kết hợp số liệu thật SQLite, Time-Series Demand Forecast (07h–17h), AI Workforce &amp; Fraud Detection.
    </p>
  </div>

  <!-- 4 Executive KPIs -->
  <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
    <div class="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
      <div class="text-xs text-stone-500">Doanh thu hôm nay</div>
      <div class="mt-1 text-2xl font-extrabold text-stone-900"><?= number_format($t['revenue_vnd'], 0, ',', '.') ?>đ</div>
      <div class="mt-1 text-xs font-semibold <?= $t['revenue_delta_pct'] >= 0 ? 'text-emerald-700' : 'text-rose-600' ?>">
        <?= ($t['revenue_delta_pct'] >= 0 ? '+' : '') . $t['revenue_delta_pct'] ?>% so với hôm qua
      </div>
    </div>
    <div class="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
      <div class="text-xs text-stone-500">Đơn hàng hôm nay</div>
      <div class="mt-1 text-2xl font-extrabold text-stone-900"><?= $t['orders_count'] ?></div>
      <div class="mt-1 text-xs font-semibold <?= $t['orders_delta_pct'] >= 0 ? 'text-emerald-700' : 'text-rose-600' ?>">
        <?= ($t['orders_delta_pct'] >= 0 ? '+' : '') . $t['orders_delta_pct'] ?>% so với hôm qua
      </div>
    </div>
    <div class="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
      <div class="text-xs text-stone-500">Giá trị đơn trung bình (AOV)</div>
      <div class="mt-1 text-2xl font-extrabold text-stone-900"><?= number_format($t['aov_vnd'], 0, ',', '.') ?>đ</div>
      <div class="mt-1 text-xs font-semibold text-stone-500">So với hôm qua: <?= ($t['aov_delta_pct'] >= 0 ? '+' : '') . $t['aov_delta_pct'] ?>%</div>
    </div>
    <div class="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-sm">
      <div class="text-xs text-emerald-800 font-semibold">Tỷ suất lợi nhuận gộp</div>
      <div class="mt-1 text-2xl font-extrabold text-emerald-900"><?= $t['gross_margin_pct'] ?>%</div>
      <div class="mt-1 text-xs text-emerald-700">Tính trên giá vốn BOM từng món</div>
    </div>
  </div>

  <!-- Charts Row: Category Revenue + Hourly Demand Forecast -->
  <div class="grid gap-5 lg:grid-cols-2">
    <div class="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm space-y-2">
      <div class="text-sm font-bold text-stone-900">Cơ cấu doanh thu theo nhóm món</div>
      <canvas id="catChart" height="170"></canvas>
    </div>
    <div class="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm space-y-2">
      <div class="flex items-center justify-between">
        <div class="text-sm font-bold text-stone-900">Dự báo lượng khách theo giờ (07h – 17h)</div>
        <span class="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900"><?= htmlspecialchars($forecast['peak_window'], ENT_QUOTES, 'UTF-8') ?></span>
      </div>
      <canvas id="forecastChart" height="170"></canvas>
      <div class="rounded-xl bg-amber-50 p-2.5 text-xs text-amber-950">💡 <?= htmlspecialchars($forecast['insight'], ENT_QUOTES, 'UTF-8') ?></div>
    </div>
  </div>

  <!-- Quick AI Analysis Bar -> Opens Full Right Admin Chat Panel -->
  <div class="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
    <div>
      <div class="text-xs font-extrabold text-amber-950">✨ Chạy phân tích nhanh bằng AI Admin Copilot bên phải</div>
      <div class="text-[11px] text-stone-600">Kết quả Markdown, Bảng đầy đủ, Text-to-SQL &amp; X-Ray JSON sẽ hiển thị trọn vẹn ở khung chat bên phải.</div>
    </div>
    <div class="flex flex-wrap gap-1.5 text-[11px]">
      <button type="button" onclick="window.askAdminCopilot('Hôm nay quán bán thế nào? Món nào lợi nhuận gộp cao nhất? Có cần nhập thêm nguyên liệu không?')" class="rounded-xl border border-amber-300 bg-white px-3 py-1.5 font-semibold text-amber-900 hover:bg-amber-100">
        Báo cáo kinh doanh &amp; biên lợi nhuận
      </button>
      <button type="button" onclick="window.askAdminCopilot('Dùng Text-to-SQL thống kê top 5 món bán chạy nhất và doanh thu từng món')" class="rounded-xl border border-stone-200 bg-white px-3 py-1.5 font-semibold text-stone-700 hover:bg-amber-50">
        Text-to-SQL Top món bán chạy
      </button>
      <button type="button" onclick="window.askAdminCopilot('Kiểm tra tồn kho và tạo đơn nhập nháp cho các nguyên liệu sắp hết')" class="rounded-xl border border-stone-200 bg-white px-3 py-1.5 font-semibold text-stone-700 hover:bg-amber-50">
        AI Tạo đơn nhập nguyên liệu nháp
      </button>
    </div>
  </div>

  <!-- Workforce + Fraud Detection + Marketing -->
  <div class="grid gap-5 lg:grid-cols-3">
    <!-- AI Workforce -->
    <div class="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm space-y-2.5">
      <div class="text-sm font-bold text-stone-900">AI Workforce (Đề xuất lịch nhân sự)</div>
      <?php foreach ($forecast['workforce_plan'] as $w): ?>
        <div class="rounded-xl border border-stone-100 bg-stone-50 p-3 text-xs">
          <div class="font-bold text-stone-900"><?= htmlspecialchars($w['shift'], ENT_QUOTES, 'UTF-8') ?></div>
          <div class="text-stone-600 mt-0.5">Dự kiến: <b><?= $w['expected_cups'] ?> ly</b> · <?= htmlspecialchars($w['recommended_staff'], ENT_QUOTES, 'UTF-8') ?></div>
          <div class="mt-1 font-semibold <?= str_contains($w['status'], 'Cần') ? 'text-amber-700' : 'text-emerald-700' ?>"><?= htmlspecialchars($w['status'], ENT_QUOTES, 'UTF-8') ?></div>
        </div>
      <?php endforeach; ?>
    </div>

    <!-- AI Fraud Detection -->
    <div class="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm space-y-2.5">
      <div class="text-sm font-bold text-stone-900">AI Fraud Detection (Giám sát gian lận)</div>
      <?php if (empty($fraud['anomalies'])): ?>
        <div class="text-xs text-emerald-700">Không phát hiện bất thường hôm nay.</div>
      <?php else: ?>
        <?php foreach ($fraud['anomalies'] as $a): ?>
          <div class="rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-900 space-y-1">
            <div class="font-bold">🚨 <?= htmlspecialchars($a['title'], ENT_QUOTES, 'UTF-8') ?></div>
            <div><?= htmlspecialchars($a['detail'], ENT_QUOTES, 'UTF-8') ?></div>
            <div class="font-semibold text-rose-800">Đề xuất: <?= htmlspecialchars($a['recommended_action'], ENT_QUOTES, 'UTF-8') ?></div>
          </div>
        <?php endforeach; ?>
      <?php endif; ?>
    </div>

    <!-- AI Marketing -->
    <div class="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm space-y-2.5">
      <div class="text-sm font-bold text-stone-900">AI Marketing (Khuyến mãi thông minh)</div>
      <?php foreach ($marketing as $mk): ?>
        <div class="rounded-xl border border-amber-200 bg-amber-50/50 p-3 text-xs space-y-1">
          <div class="font-bold text-amber-950"><?= htmlspecialchars($mk['campaign'], ENT_QUOTES, 'UTF-8') ?></div>
          <div class="text-stone-600">Đối tượng: <?= htmlspecialchars($mk['target_segment'], ENT_QUOTES, 'UTF-8') ?></div>
          <div class="font-semibold text-emerald-700">Kỳ vọng: <?= htmlspecialchars($mk['expected_lift'], ENT_QUOTES, 'UTF-8') ?></div>
        </div>
      <?php endforeach; ?>
    </div>
  </div>
</div>

<script>
const catData = <?= json_encode($sales['by_category'], JSON_UNESCAPED_UNICODE) ?>;
const fcData = <?= json_encode($forecast['hourly_series'], JSON_UNESCAPED_UNICODE) ?>;

new Chart(document.getElementById('catChart'), {
  type: 'bar',
  data: {
    labels: catData.map(c => c.category),
    datasets: [{ label: 'Doanh thu (VNĐ)', data: catData.map(c => Number(c.revenue_vnd)), backgroundColor: '#92400e', borderRadius: 8 }]
  },
  options: { plugins: { legend: { display: false } } }
});

new Chart(document.getElementById('forecastChart'), {
  type: 'line',
  data: {
    labels: fcData.map(h => h.hour),
    datasets: [
      { label: 'Khách thực tế', data: fcData.map(h => h.actual), borderColor: '#10b981', tension: 0.3 },
      { label: 'AI Dự báo', data: fcData.map(h => h.forecast), borderColor: '#d97706', borderDash: [5, 5], tension: 0.3 }
    ]
  }
});
</script>
