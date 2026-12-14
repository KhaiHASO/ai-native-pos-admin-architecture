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
