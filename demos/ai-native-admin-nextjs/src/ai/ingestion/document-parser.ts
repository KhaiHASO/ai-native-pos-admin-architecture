import path from 'node:path';

export interface ParsedDocumentResult {
  filename: string;
  format: 'docx' | 'pdf' | 'xlsx' | 'csv' | 'text';
  text: string;
  detected_urls: string[];
  detected_image_urls: string[];
  metadata: Record<string, unknown>;
}

const URL_REGEX = /https?:\/\/[^\s<>"')\]\}]+/gi;
const IMAGE_EXT_REGEX = /\.(png|jpe?g|webp|gif|svg|bmp|avif)(\?.*)?$/i;

function dedupeUrls(urls: string[]): string[] {
  const cleaned = urls
    .map((u) => u.trim().replace(/[.,;]+$/, ''))
    .filter((u) => /^https?:\/\//i.test(u));
  return Array.from(new Set(cleaned));
}

function filterImageUrls(urls: string[]): string[] {
  const imageLike = urls.filter(
    (u) =>
      IMAGE_EXT_REGEX.test(u) ||
      u.includes('images.unsplash.com') ||
      u.includes('cdn') ||
      u.includes('img') ||
      u.includes('photo') ||
      u.includes('pos')
  );
  return imageLike.length > 0 ? imageLike : urls;
}

export async function parseUploadedDocument(buffer: Buffer, filename: string): Promise<ParsedDocumentResult> {
  const ext = path.extname(filename).toLowerCase();

  // 1. Word (.docx)
  if (ext === '.docx') {
    const mammoth = await import('mammoth');
    const rawRes = await mammoth.extractRawText({ buffer });
    const htmlRes = await mammoth.convertToHtml({ buffer });

    const hrefMatches = Array.from(htmlRes.value.matchAll(/href="(https?:\/\/[^"]+)"/gi)).map((m) => m[1]);
    const textMatches = Array.from(rawRes.value.matchAll(URL_REGEX)).map((m) => m[0]);
    const detectedUrls = dedupeUrls([...hrefMatches, ...textMatches]);

    const combinedText =
      hrefMatches.length > 0
        ? `${rawRes.value}\n\n[Hyperlinks tìm thấy trong file Word]:\n${dedupeUrls(hrefMatches).join('\n')}`
        : rawRes.value;

    return {
      filename,
      format: 'docx',
      text: combinedText.trim(),
      detected_urls: detectedUrls,
      detected_image_urls: filterImageUrls(detectedUrls),
      metadata: {
        char_count: combinedText.length,
        hyperlinks_count: hrefMatches.length,
      },
    };
  }

  // 2. Excel (.xlsx, .xls) & CSV (.csv)
  if (ext === '.xlsx' || ext === '.xls' || ext === '.csv') {
    const XLSX = await import('xlsx');
    const workbook = XLSX.read(buffer, { type: 'buffer' });
    const sheetTexts: string[] = [];
    const cellLinks: string[] = [];

    for (const sheetName of workbook.SheetNames) {
      const sheet = workbook.Sheets[sheetName];
      if (!sheet) continue;

      // Scan cells for explicit Excel hyperlinks (cell.l.Target)
      for (const key of Object.keys(sheet)) {
        if (key.startsWith('!')) continue;
        const cell = sheet[key] as { l?: { Target?: string }; v?: unknown } | undefined;
        if (cell?.l?.Target && /^https?:\/\//i.test(cell.l.Target)) {
          cellLinks.push(cell.l.Target);
        }
      }

      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
      sheetTexts.push(`[Sheet: ${sheetName} (${rows.length} dòng)]\n${JSON.stringify(rows, null, 2)}`);
    }

    const joined = sheetTexts.join('\n\n');
    const textMatches = Array.from(joined.matchAll(URL_REGEX)).map((m) => m[0]);
    const detectedUrls = dedupeUrls([...cellLinks, ...textMatches]);

    return {
      filename,
      format: ext === '.csv' ? 'csv' : 'xlsx',
      text: joined,
      detected_urls: detectedUrls,
      detected_image_urls: filterImageUrls(detectedUrls),
      metadata: {
        sheet_names: workbook.SheetNames,
        char_count: joined.length,
        cell_hyperlinks: cellLinks.length,
      },
    };
  }

  // 3. PDF (.pdf)
  if (ext === '.pdf') {
    const unpdf = await import('unpdf');
    const uint8 = new Uint8Array(buffer);
    const textResult = await unpdf.extractText(uint8, { mergePages: true });
    let linkUrls: string[] = [];
    try {
      const linksResult = await unpdf.extractLinks(uint8);
      if (Array.isArray(linksResult.links)) {
        linkUrls = (linksResult.links as unknown[]).flat(2).filter((l): l is string => typeof l === 'string');
      }
    } catch {
      // Fallback: scan raw PDF bytes for /URI (https://...)
      const rawAscii = buffer.toString('latin1');
      linkUrls = Array.from(rawAscii.matchAll(/\/URI\s*\((https?:\/\/[^)]+)\)/gi)).map((m) => m[1]);
    }

    const pageText = Array.isArray(textResult.text) ? textResult.text.join('\n') : String(textResult.text || '');
    const textUrls = Array.from(pageText.matchAll(URL_REGEX)).map((m) => m[0]);
    const detectedUrls = dedupeUrls([...linkUrls, ...textUrls]);

    const combinedText =
      linkUrls.length > 0
        ? `${pageText}\n\n[Link URL đính kèm trong PDF]:\n${dedupeUrls(linkUrls).join('\n')}`
        : pageText;

    return {
      filename,
      format: 'pdf',
      text: combinedText.trim(),
      detected_urls: detectedUrls,
      detected_image_urls: filterImageUrls(detectedUrls),
      metadata: {
        total_pages: textResult.totalPages ?? 1,
        char_count: combinedText.length,
        pdf_links_count: linkUrls.length,
      },
    };
  }

  // 4. Plain text / Markdown / JSON
  const rawText = buffer.toString('utf-8');
  const textUrls = dedupeUrls(Array.from(rawText.matchAll(URL_REGEX)).map((m) => m[0]));
  return {
    filename,
    format: 'text',
    text: rawText.trim(),
    detected_urls: textUrls,
    detected_image_urls: filterImageUrls(textUrls),
    metadata: { char_count: rawText.length },
  };
}
