import { z } from 'zod';

export const templates = {
  invoice: {
    title: 'Invoice',
    to: 'Bill to',
    due: 'Payment due',
    reference: 'PO / project reference',
    terms: 'Please quote the invoice number with your payment.',
  },
  quotation: {
    title: 'Quotation',
    to: 'Prepared for',
    due: 'Valid until',
    reference: 'Project / enquiry',
    terms:
      'Prices apply to the quantities and scope listed above. Please confirm acceptance in writing.',
  },
  order: {
    title: 'Purchase order',
    to: 'Supplier',
    due: 'Deliver by',
    reference: 'Delivery site / reference',
    terms: 'Please confirm the delivery schedule and quote the order number on your invoice.',
  },
  requisition: {
    title: 'Purchase requisition',
    to: 'Requested from',
    due: 'Required by',
    reference: 'Department / purpose',
    terms: 'Please obtain approval before placing the order.',
  },
  bom: {
    title: 'Bill of materials',
    to: 'Prepared for',
    due: 'Required by',
    reference: 'Assembly / revision',
    terms: 'Confirm the current drawing revision before issuing materials.',
  },
};
export type Kind = keyof typeof templates;
export const kinds = Object.keys(templates) as Kind[];
export const taxOptions = { none: 'No GST', split: 'CGST + SGST', integrated: 'IGST' };
export const maxItems = 60;
const short = z
  .string()
  .max(140)
  .regex(/^[^\x00-\x1f\x7f]*$/);
const text = (n: number) =>
  z
    .string()
    .max(n)
    .regex(/^[^\x00-\x08\x0b\x0c\x0e-\x1f\x7f]*$/);
const party = z
  .object({ name: short, address: text(480), gstin: short.max(15), email: short })
  .strict();
const date = z.union([z.literal(''), z.iso.date()]);
const item = z
  .object({
    description: text(300),
    code: short.max(40),
    qty: z.string().max(11),
    unit: short.max(16),
    rate: z.string().max(12),
    tax: z.string().max(6),
  })
  .strict();
export const businessDocument = z
  .object({
    kind: z.enum(kinds),
    number: short.max(40),
    date,
    due: date,
    reference: short,
    from: party,
    to: party,
    place: short,
    delivery: text(480),
    reverse: z.enum(['', 'Yes', 'No']),
    taxMode: z.enum(['none', 'split', 'integrated']),
    items: z.array(item).min(1).max(maxItems),
    payment: text(800),
    notes: text(1500),
    terms: text(3000),
    signer: short,
  })
  .strict();
export type BusinessDocument = z.infer<typeof businessDocument>;
export type Line = BusinessDocument['items'][number];
export type Party = BusinessDocument['from'];
export type Saved = { id: string; version: number; updated: string; doc: BusinessDocument };
export function newLine(): Line {
  return { description: '', code: '', qty: '1', unit: '', rate: '', tax: '' };
}
export function newDocument(kind: Kind = 'invoice'): BusinessDocument {
  const empty = { name: '', address: '', gstin: '', email: '' };
  return {
    kind,
    number: '',
    date: '',
    due: '',
    reference: '',
    from: { ...empty, name: 'EGAILE' },
    to: empty,
    place: '',
    delivery: '',
    reverse: '',
    taxMode: 'none',
    items: [newLine()],
    payment: '',
    notes: '',
    terms: '',
    signer: '',
  };
}
const formatter = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
export const money = (paise: number) => formatter.format(paise / 100);
export function priced(d: BusinessDocument) {
  return !['bom', 'requisition'].includes(d.kind) || d.items.some((i) => i.rate.trim() !== '');
}
export function hasTax(d: BusinessDocument) {
  return priced(d) && d.taxMode !== 'none';
}
// Work in paise, thousandths of a unit and hundredths of a percent.
// Half-up rounding is applied per line and per tax component.
function scaled(raw: string, places: number) {
  const [whole, fraction = ''] = raw.split('.');
  return BigInt((whole || '0') + fraction.padEnd(places, '0'));
}
function rounded(n: bigint, divisor: bigint) {
  return (n + divisor / 2n) / divisor;
}
export function calculate(doc: BusinessDocument) {
  const prices = priced(doc),
    gst = hasTax(doc),
    split = doc.taxMode === 'split';
  let subtotal = 0n,
    component = 0n,
    error = '';
  if (gst && doc.reverse === 'Yes')
    error =
      'Select No GST to leave tax out of the reverse charge total, or change Reverse charge under supply details.';
  const rows = doc.items.map((line, i) => {
    const bad = (message: string) => {
      error ||= 'Item ' + (i + 1) + ' — ' + message;
      return { base: 0, tax: 0, total: 0 };
    };
    if (!/^\d{1,7}(?:\.\d{1,3})?$/.test(line.qty) || !Number(line.qty))
      return bad('enter a positive quantity with up to three decimal places.');
    if (prices && !/^\d{1,9}(?:\.\d{1,2})?$/.test(line.rate))
      return bad('enter the unit rate with up to two decimal places.');
    if (gst && (!/^\d{1,3}(?:\.\d{1,2})?$/.test(line.tax) || Number(line.tax) > 100))
      return bad('enter the total GST percentage, including 0 if applicable.');
    const base = prices ? rounded(scaled(line.qty, 3) * scaled(line.rate, 2), 1000n) : 0n;
    const amount = gst ? rounded(base * scaled(line.tax, 2), split ? 20000n : 10000n) : 0n;
    const tax = split ? amount * 2n : amount;
    subtotal += base;
    component += amount;
    return { base: Number(base), tax: Number(tax), total: Number(base + tax) };
  });
  const tax = split ? component * 2n : component;
  if (subtotal + tax > 99999999999999n) error = 'The document total must be below INR 1 trillion.';
  return {
    rows,
    subtotal: Number(subtotal),
    tax: Number(tax),
    component: Number(component),
    total: Number(subtotal + tax),
    prices,
    gst,
    split,
    error,
  };
}
export function documentProblem(doc: BusinessDocument) {
  if (!doc.number.trim()) return 'Enter a document number.';
  if (!doc.date) return 'Choose the document date.';
  if (doc.due && doc.due < doc.date)
    return 'The second date cannot be earlier than the document date.';
  if (!doc.from.name.trim()) return 'Enter the issuing company.';
  if (!['bom', 'requisition'].includes(doc.kind) && !doc.to.name.trim())
    return 'Enter the recipient company.';
  for (const p of [doc.from, doc.to]) {
    if (p.gstin && !/^[0-9A-Z]{15}$/.test(p.gstin))
      return 'Enter a 15-character GSTIN or leave it blank.';
    if (p.email && !z.email().safeParse(p.email).success)
      return 'Check the email address or leave it blank.';
  }
  const empty = doc.items.findIndex((i) => !i.description.trim());
  if (empty !== -1) return 'Enter a description for item ' + (empty + 1) + '.';
  return calculate(doc).error;
}
export function filename(d: BusinessDocument) {
  return (
    templates[d.kind].title.replaceAll(' ', '-') +
    '-' +
    (d.number.replace(/[^a-zA-Z0-9_-]+/g, '-') || 'document') +
    '.pdf'
  );
}
export function emailText(d: BusinessDocument) {
  const title = templates[d.kind].title;
  return {
    subject: title + ' ' + d.number + ' from ' + d.from.name,
    body:
      'Hello,\n\nPlease find the attached ' +
      title.toLowerCase() +
      ' ' +
      d.number +
      (d.reference ? ' for ' + d.reference : '') +
      '.\n\nRegards,\n' +
      d.from.name,
  };
}
