import { z } from 'zod';
import { filename, type BusinessDocument } from './business-document';

export const letterSchema = z.strictObject({
  to: z.email().max(254),
  subject: z
    .string()
    .trim()
    .min(1)
    .max(260)
    .regex(/^[^\x00-\x1f\x7f]+$/),
  body: z.string().trim().min(1).max(4000),
});
export type Letter = z.infer<typeof letterSchema>;
const encoder = new TextEncoder();
function encode(data: string | Uint8Array) {
  const bytes = typeof data === 'string' ? encoder.encode(data) : data;
  let raw = '';
  for (let i = 0; i < bytes.length; i += 8192)
    raw += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return (
    btoa(raw)
      .match(/.{1,76}/g)
      ?.join('\r\n') || ''
  );
}
// Fold long UTF-8 subject lines without splitting a code point.
function subjectLine(value: string) {
  const pieces: string[] = [];
  let part = '';
  for (const ch of value) {
    if (encoder.encode(part + ch).length > 42) {
      pieces.push(part);
      part = '';
    }
    part += ch;
  }
  pieces.push(part);
  return pieces.map((p) => '=?UTF-8?B?' + encode(p) + '?=').join('\r\n ');
}
export function emailDraft(letter: Letter, doc: BusinessDocument, pdf: Uint8Array) {
  const boundary = 'egaile-' + crypto.randomUUID(),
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
