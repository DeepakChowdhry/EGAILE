import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { can, roles } from '../src/lib/permissions';
import {
  newDocument,
  newLine,
  businessDocument,
  calculate,
  documentProblem,
  emailText,
  filename,
  kinds,
  type Kind,
} from '../src/lib/business-document';
import {
  openDocument,
  recentDocuments,
  removeDocument,
  saveDocument,
  sendDocument,
} from '../src/server/business-documents';
import { transaction } from '../src/server/db';
import { emailDraft, letterSchema } from '../src/lib/document-email';
import { makePdf } from '../src/server/document-pdf';

process.env.EGAILE_DATA_DIR = '.data/doc-test-' + randomUUID();

function sample(kind: Kind = 'invoice') {
  const doc = newDocument(kind);
  doc.date = '2026-12-28';
  doc.number = 'EGA/01';
  doc.to.name = 'Example Industries';
  doc.items = [
    { ...newLine(), description: 'Service', qty: '2', rate: '1250.50', tax: '18' },
    { ...newLine(), description: 'Assessment', rate: '15000', tax: '18' },
  ];
  return doc;
}

test('documents stay private to owners', () => {
  assert.equal(can(null, 'documents.manage'), false);
  for (const role of roles)
    assert.equal(
      can({ uid: 'u', email: 'test@example.com', roles: [role] }, 'documents.manage'),
      role === 'owner',
    );
});

test('partial drafts are allowed but exports require document details and valid inputs', () => {
  assert.ok(businessDocument.safeParse(newDocument()).success);
  assert.match(documentProblem(newDocument()), /number/);
  const doc = sample();
  assert.equal(documentProblem(doc), '');
  assert.ok(!businessDocument.safeParse({ ...doc, number: '1\nBCC: example' }).success);
  assert.ok(!businessDocument.safeParse({ ...doc, date: '2026-02-30' }).success);
  assert.ok(!businessDocument.safeParse({ ...doc, items: Array(61).fill(doc.items[0]) }).success);
  assert.match(documentProblem({ ...doc, due: '2026-01-20' }), /earlier/);
  doc.to.gstin = 'IN';
  assert.match(documentProblem(doc), /GSTIN/);
  doc.to.gstin = '06ABCDE1234F1Z5';
  doc.to.email = 'invalid';
  assert.match(documentProblem(doc), /email/);
});

test('per-line paise math handles split, integrated, zero and fractional quantities', () => {
  const doc = sample();
  assert.equal(calculate(doc).total, 1750100);
  doc.taxMode = 'split';
  const split = calculate(doc);
  assert.equal(split.component, 157509);
  assert.equal(split.tax, 315018);
  assert.equal(split.total, 2065118);
  assert.equal(split.rows[0].total, 295118);
  doc.taxMode = 'integrated';
  assert.equal(calculate(doc).tax, 315018);
  assert.match(documentProblem({ ...doc, reverse: 'Yes' }), /reverse charge/);
  doc.items = [{ ...doc.items[0], qty: '0.125', rate: '1.00', tax: '0' }];
  assert.equal(calculate(doc).total, 13);
  for (const change of [
    { qty: '0' },
    { qty: '1e3' },
    { rate: '-1' },
    { rate: '0.123' },
    { tax: '101' },
    { tax: '' },
    { qty: '9999999', rate: '999999999' },
  ])
    assert.ok(documentProblem({ ...doc, items: [{ ...doc.items[0], ...change }] }));
});

test('quantity-only lists are supported for requisitions and BOMs, with no partial pricing', () => {
  for (const kind of kinds) {
    const doc = sample(kind);
    doc.items[0].rate = '';
    assert.ok(documentProblem(doc));
    doc.items[1].rate = '';
    doc.to.name = '';
    const optional = kind === 'bom' || kind === 'requisition';
    assert.equal(!calculate(doc).prices, optional);
    assert.equal(documentProblem(doc) === '', optional);
  }
});

test('only the latest version can be updated or removed', async () => {
  if (process.env.EGAILE_BACKEND === 'firebase') assert.ok(process.env.FIRESTORE_EMULATOR_HOST);
  const a = await saveDocument(newDocument());
  const b = await saveDocument(sample(), a.id, a.version);
  assert.deepEqual(await openDocument(b.id), b);
  const entry = (await recentDocuments()).recent.find((r) => r.id === a.id);
  assert.equal(entry?.company, b.doc.to.name);
  assert.ok(entry && !('doc' in entry));
  const older = await recentDocuments(b.id);
  assert.ok(!older.recent.some((r) => r.id === b.id));
  await assert.rejects(saveDocument(a.doc, a.id, a.version), /VERSION_CONFLICT/);
  await assert.rejects(removeDocument(a.id, a.version), /VERSION_CONFLICT/);
  await removeDocument(b.id, b.version);
  await assert.rejects(openDocument(b.id), /NOT_FOUND/);
  await assert.rejects(saveDocument(b.doc, b.id, b.version), /VERSION_CONFLICT/);
});

test('older drafts remain available past the first 50, even with identical timestamps', async () => {
  if (process.env.EGAILE_BACKEND === 'firebase') assert.ok(process.env.FIRESTORE_EMULATOR_HOST);
  const ids = Array.from({ length: 51 }, () => randomUUID());
  await transaction(async (db) => {
    for (const id of ids)
      await db.set('businessDocuments', id, {
        id,
        version: 1,
        updated: '2026-12-28T12:00:00.000Z',
        doc: newDocument(),
      });
  });
  try {
    const a = await recentDocuments();
    assert.equal(a.recent.length, 50);
    assert.equal(a.hasMore, true);
    const b = await recentDocuments(a.recent[49].id);
    const all = new Set([...a.recent, ...b.recent].map((r) => r.id));
    assert.ok(ids.every((id) => all.has(id)));
    assert.equal(b.hasMore, false);
  } finally {
    await transaction(async (db) => {
      for (const id of ids) await db.delete('businessDocuments', id);
    });
  }
});

test('a long invoice exports as PDF and attaches to the unsent draft and mocked email', async (t) => {
  const doc = sample();
  doc.taxMode = 'split';
  doc.items = Array.from({ length: 60 }, (_, i) => ({
    ...doc.items[0],
    description: 'Service ' + i,
  }));
  const pdf = await makePdf(doc);
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
  assert.ok((pdf.toString('latin1').match(/\/Type \/Page\b/g) || []).length > 1);
  const letter = { to: 'accounts@example.com', ...emailText(doc) };
  assert.ok(!letterSchema.safeParse({ ...letter, to: 'invalid' }).success);
  assert.ok(!letterSchema.safeParse({ ...letter, subject: 'Hi\r\nBcc: test@example.com' }).success);
  const draft = emailDraft(letter, doc, pdf);
  assert.match(draft, /^X-Unsent: 1\r\nTo: accounts@example.com/);
  assert.match(draft, /filename="Invoice-EGA-01.pdf"/);
  assert.ok(draft.replaceAll('\r\n', '').includes(pdf.toString('base64')));
  const original = process.env.RESEND_API_KEY;
  const key = randomUUID();
  try {
    delete process.env.RESEND_API_KEY;
    await assert.rejects(sendDocument(letter, doc, pdf, key), /MAIL_NOT_CONFIGURED/);
    t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
      assert.equal(url, 'https://api.resend.com/emails');
      assert.equal(new Headers(init.headers).get('Idempotency-Key'), 'document-' + key);
      const data = JSON.parse(String(init.body));
      assert.deepEqual(data.to, [letter.to]);
      assert.deepEqual(data.attachments, [
        { filename: filename(doc), content: pdf.toString('base64') },
      ]);
      return new Response('{}');
    });
    process.env.RESEND_API_KEY = 'mock-only';
    await sendDocument(letter, doc, pdf, key);
  } finally {
    if (original === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = original;
  }
});
