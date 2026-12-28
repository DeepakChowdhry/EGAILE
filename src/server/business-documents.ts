import { randomUUID } from 'node:crypto';
import { readStore, transaction } from './db';
import { filename, type BusinessDocument, type Saved } from '../lib/business-document';
import { supportEmail } from '../lib/enquiry-options';

const collection = 'businessDocuments';
export async function recentDocuments(afterId?: string) {
  const rows = await (await readStore()).list<Saved>(collection, 51, 'updated', afterId);
  const recent = rows.slice(0, 50).map(({ id, doc, updated }) => ({
    id,
    updated,
    kind: doc.kind,
    number: doc.number,
    company: doc.to.name || doc.reference,
  }));
  return { recent, hasMore: rows.length > 50 };
}
export async function openDocument(id: string) {
  const row = await (await readStore()).get<Saved>(collection, id);
  if (!row) throw new Error('NOT_FOUND');
  return row;
}
export async function saveDocument(doc: BusinessDocument, id?: string, version = 0) {
  const key = id || randomUUID();
  return transaction(async (db) => {
    const current = await db.get<Saved>(collection, key);
    if ((id && !current) || current?.version !== (id ? version : undefined))
      throw new Error('VERSION_CONFLICT');
    const saved = { id: key, doc, version: version + 1, updated: new Date().toISOString() };
    await db.set(collection, key, saved);
    return saved;
  });
}
export async function removeDocument(id: string, version: number) {
  await transaction(async (db) => {
    const current = await db.get<Saved>(collection, id);
    if (current?.version !== version) throw new Error('VERSION_CONFLICT');
    await db.delete(collection, id);
  });
}
export type Letter = { to: string; subject: string; body: string };
const encode = (data: string | Buffer) =>
  Buffer.from(data)
    .toString('base64')
    .match(/.{1,76}/g)
    ?.join('\r\n') || '';
// Fold long UTF-8 subject lines without splitting a code point.
function subjectLine(value: string) {
  const pieces: string[] = [];
  let part = '';
  for (const ch of value) {
    if (Buffer.byteLength(part + ch) > 42) {
      pieces.push(part);
      part = '';
    }
    part += ch;
  }
  pieces.push(part);
  return pieces.map((p) => '=?UTF-8?B?' + encode(p) + '?=').join('\r\n ');
}
export function emailDraft(letter: Letter, doc: BusinessDocument, pdf: Buffer) {
  const boundary = 'egaile-' + randomUUID(),
    file = filename(doc);
  return [
    'X-Unsent: 1',
    'To: ' + letter.to,
    'Subject: ' + subjectLine(letter.subject),
    'MIME-Version: 1.0',
    'Content-Type: multipart/mixed; boundary="' + boundary + '"',
    '',
    '--' + boundary,
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    encode(letter.body),
    '--' + boundary,
    'Content-Type: application/pdf; name="' + file + '"',
    'Content-Transfer-Encoding: base64',
    'Content-Disposition: attachment; filename="' + file + '"',
    '',
    encode(pdf),
    '--' + boundary + '--',
    '',
  ].join('\r\n');
}
export function canSend() {
  return !!process.env.RESEND_API_KEY;
}
export async function sendDocument(
  letter: Letter,
  doc: BusinessDocument,
  pdf: Buffer,
  requestId: string,
) {
  if (!canSend()) throw new Error('MAIL_NOT_CONFIGURED');
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    signal: AbortSignal.timeout(12000),
    headers: {
      Authorization: 'Bearer ' + process.env.RESEND_API_KEY,
      'Content-Type': 'application/json',
      'Idempotency-Key': 'document-' + requestId,
    },
    body: JSON.stringify({
      from: process.env.NOTIFICATION_FROM || 'EGAILE Support Team <' + supportEmail + '>',
      to: [letter.to],
      subject: letter.subject,
      text: letter.body,
      reply_to: doc.from.email || supportEmail,
      attachments: [{ filename: filename(doc), content: pdf.toString('base64') }],
    }),
  });
  if (!res.ok) throw new Error('MAIL_FAILED');
}
