import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { renderPdf } from '../lib/render-document';
import type { BusinessDocument } from '../lib/business-document';

// Email delivery uses the trusted template. A missing optional mark leaves the wordmark intact.
export async function makePdf(doc: BusinessDocument) {
  const mark = await readFile(path.join(process.cwd(), 'public/brand/egaile-mark.png'))
    .then((bytes) => 'data:image/png;base64,' + bytes.toString('base64'))
    .catch(() => undefined);
  return Buffer.from(await renderPdf(doc, mark));
}
