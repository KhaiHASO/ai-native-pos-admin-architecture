import fs from 'node:fs';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { parseUploadedDocument, type ParsedDocumentResult } from '@/ai/ingestion/document-parser';
import { ingestProductsFromDocument } from '@/ai/ingestion/product-extractor';
import type { CreateProductInput } from '@/modules/products/service';

const SAMPLE_FILES: Record<string, string> = {
  xlsx: 'catalog_pos_mau.xlsx',
  docx: 'baogia_pos_mau.docx',
  pdf: 'catalog_pos_mau.pdf',
};

export async function POST(req: Request) {
  try {
    const contentType = req.headers.get('content-type') || '';

    let parsed: ParsedDocumentResult;
    let mode: 'auto_import' | 'preview_only' = 'auto_import';
    let userId = 'admin_01';
    let confirmedProducts: CreateProductInput[] | undefined;

    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      const file = formData.get('file');
      const sampleKey = String(formData.get('sample') || '').toLowerCase();
      mode = formData.get('mode') === 'preview_only' ? 'preview_only' : 'auto_import';
      userId = String(formData.get('user_id') || 'admin_01');

      if (file instanceof File && file.size > 0) {
        const arrayBuf = await file.arrayBuffer();
        parsed = await parseUploadedDocument(Buffer.from(arrayBuf), file.name);
      } else if (SAMPLE_FILES[sampleKey]) {
        const sampleName = SAMPLE_FILES[sampleKey];
        const samplePath = path.join(process.cwd(), 'public', 'samples', sampleName);
        if (!fs.existsSync(samplePath)) {
          return NextResponse.json({ error: `Không tìm thấy file mẫu ${sampleName}` }, { status: 404 });
        }
        const buffer = fs.readFileSync(samplePath);
        parsed = await parseUploadedDocument(buffer, sampleName);
      } else {
        return NextResponse.json({ error: 'Vui lòng đính kèm file Word (.docx), PDF (.pdf) hoặc Excel (.xlsx/.csv).' }, { status: 400 });
      }
    } else {
      const body = (await req.json()) as {
        raw_text?: string;
        filename?: string;
        mode?: 'auto_import' | 'preview_only';
        user_id?: string;
        confirmed_products?: CreateProductInput[];
      };
      mode = body.mode === 'preview_only' ? 'preview_only' : 'auto_import';
      userId = body.user_id || 'admin_01';
      confirmedProducts = body.confirmed_products;

      if (confirmedProducts && confirmedProducts.length > 0) {
        parsed = {
          filename: body.filename || 'confirmed_import.json',
          format: 'text',
          text: JSON.stringify(confirmedProducts),
          detected_urls: [],
          detected_image_urls: [],
          metadata: { confirmed_count: confirmedProducts.length },
        };
      } else if (body.raw_text && body.raw_text.trim()) {
        parsed = await parseUploadedDocument(
          Buffer.from(body.raw_text.trim(), 'utf-8'),
          body.filename || 'pasted_catalog.txt'
        );
      } else {
        return NextResponse.json({ error: 'Thiếu nội dung tài liệu hoặc danh sách sản phẩm.' }, { status: 400 });
      }
    }

    const result = await ingestProductsFromDocument({
      parsed,
      mode,
      userId,
      confirmedProducts,
    });

    return NextResponse.json({
      parsed_summary: {
        filename: parsed.filename,
        format: parsed.format,
        char_count: parsed.text.length,
        detected_urls: parsed.detected_urls,
        detected_image_urls: parsed.detected_image_urls,
        metadata: parsed.metadata,
        text_preview: parsed.text.slice(0, 600),
      },
      ...result,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Lỗi xử lý nhập sản phẩm từ tài liệu';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
