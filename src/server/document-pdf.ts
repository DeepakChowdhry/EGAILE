import pdf from 'pdfmake';
import type { Content, TDocumentDefinitions, TableCell } from 'pdfmake/interfaces';
import path from 'node:path';
import {
  calculate,
  money,
  templates,
  type BusinessDocument,
  type Party,
} from '../lib/business-document';

const fontPath = path.join(process.cwd(), 'node_modules/pdfmake/fonts/Roboto');
const regular = path.join(fontPath, 'Roboto-Regular.ttf'),
  medium = path.join(fontPath, 'Roboto-Medium.ttf');
const mark = path.join(process.cwd(), 'public/brand/egaile-mark.png');
pdf.setUrlAccessPolicy(() => false);
pdf.setLocalAccessPolicy((file) => [regular, medium, mark].includes(file));
pdf.setFonts({ Roboto: { normal: regular, bold: medium, italics: regular, bolditalics: medium } });
const navy = '#0B263C',
  teal = '#007E74',
  grey = '#4E6577',
  line = '#DAE5EA';
const dateText = (date: string) =>
  new Date(date + 'T00:00:00Z').toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
const label = (text: string): Content => ({
  text: text.toUpperCase(),
  bold: true,
  color: teal,
  fontSize: 8,
  characterSpacing: 1,
  margin: [0, 0, 0, 5],
});
function company(title: string, p: Party): Content {
  return {
    stack: [
      label(title),
      { text: p.name, bold: true, fontSize: 12, margin: [0, 0, 0, 3] },
      {
        text: [p.address, p.gstin ? 'GSTIN  ' + p.gstin : '', p.email].filter(Boolean).join('\n'),
        color: grey,
        lineHeight: 1.28,
      },
    ],
  };
}
const rule: Content = {
  canvas: [{ type: 'line', x1: 0, x2: 515, y1: 0, y2: 0, lineWidth: 0.8, lineColor: line }],
  margin: [0, 14, 0, 14],
};
function block(title: string, value: string): Content[] {
  return value.trim()
    ? [
        { ...(label(title) as object), margin: [0, 14, 0, 5], headlineLevel: 1 } as Content,
        { text: value, lineHeight: 1.25, color: grey },
      ]
    : [];
}
export async function makePdf(d: BusinessDocument) {
  const t = templates[d.kind],
    c = calculate(d);
  if (c.error) throw new Error('INVALID_BODY');
  const cols = [
    '#',
    d.kind === 'bom' ? 'Material / part' : 'Description',
    'Qty',
    'Unit',
    ...(c.prices ? ['Rate', ...(c.gst ? ['GST %'] : []), c.gst ? 'Base amount' : 'Amount'] : []),
  ];
  const body: TableCell[][] = [
    cols.map((text, i) => ({
      text,
      alignment: i === 2 || i >= 4 ? 'right' : 'left',
      bold: true,
      fontSize: 8,
      color: '#FFFFFF',
      fillColor: navy,
    })),
  ];
  d.items.forEach((item, i) => {
    const row: TableCell[] = [
      { text: String(i + 1), color: grey },
      {
        stack: [
          { text: item.description, bold: true },
          ...(item.code
            ? [
                {
                  text:
                    (['invoice', 'quotation'].includes(d.kind) ? 'HSN / SAC  ' : 'Code  ') +
                    item.code,
                  fontSize: 8,
                  color: grey,
                  margin: [0, 3, 0, 0] as [number, number, number, number],
                },
              ]
            : []),
        ],
      },
      { text: item.qty, alignment: 'right' },
      { text: item.unit },
    ];
    if (c.prices) {
      row.push({ text: money(Math.round(Number(item.rate) * 100)), alignment: 'right' });
      if (c.gst) row.push({ text: item.tax, alignment: 'right' });
      row.push({ text: money(c.rows[i].base), alignment: 'right', bold: true });
    }
    body.push(row);
  });
  const totals: Content[] = [];
  function sum(name: string, amount: number, final = false) {
    totals.push({
      columns: [{ text: name }, { text: money(amount), alignment: 'right' }],
      color: final ? teal : navy,
      fontSize: final ? 12 : 9,
      bold: final,
      margin: [0, final ? 7 : 3, 0, 1],
    });
  }
  if (c.prices) {
    if (c.gst) {
      sum('Subtotal', c.subtotal);
      if (c.split) {
        sum('CGST', c.component);
        sum('SGST', c.component);
      } else sum('IGST', c.tax);
    }
    sum(d.kind === 'requisition' ? 'Estimate (INR)' : 'Total (INR)', c.total, true);
  }
  const facts = [
    [t.reference, d.reference],
    ['Place of supply', d.place],
    ['Reverse charge', d.reverse],
    ['Deliver to', d.delivery],
  ].filter(([, value]) => value);
  const showRecipient = Object.values(d.to).some(Boolean);
  const definition: TDocumentDefinitions = {
    pageSize: 'A4',
    pageMargins: [40, 44, 40, 62],
    defaultStyle: { font: 'Roboto', fontSize: 9.5, color: navy, lineHeight: 1.14 },
    info: { title: t.title + ' ' + d.number, author: d.from.name },
    footer: (page, count) => ({
      margin: [40, 14, 40, 0],
      fontSize: 8,
      color: grey,
      columns: [
        { text: d.from.name, width: '*' },
        { text: d.number + '    /    ' + page + ' of ' + count, alignment: 'right', width: 245 },
      ],
    }),
    content: [
      {
        columns: [
          { image: mark, width: 37 },
          {
            width: 136,
            stack: [
              {
                text: 'EGAILE',
                color: teal,
                characterSpacing: 2.4,
                fontSize: 16,
                bold: true,
                margin: [8, 4, 0, 2],
              },
              { text: 'www.egaile.com', fontSize: 8, color: grey, margin: [8, 0, 0, 0] },
            ],
          },
          {
            stack: [
              { text: t.title, fontSize: 22, bold: true },
              { text: d.number, fontSize: 11, color: teal, margin: [0, 3, 0, 0] },
            ],
            alignment: 'right',
          },
        ],
      },
      rule,
      {
        columns: [
          {
            width: '*',
            stack: [company(d.kind === 'requisition' ? 'Requested by' : 'From', d.from)],
          },
          ...(showRecipient ? [{ width: '*' as const, stack: [company(t.to, d.to)] }] : []),
          {
            width: 109,
            stack: [
              label('Date'),
              { text: dateText(d.date), bold: true, margin: [0, 0, 0, 10] },
              ...(d.due ? [label(t.due), { text: dateText(d.due), bold: true }] : []),
            ],
          },
        ],
        columnGap: 15,
      },
      ...(facts.length
        ? [
            rule,
            ...facts.map(
              ([key, value]) =>
                ({
                  columns: [
                    { text: key, width: 109, bold: true },
                    { text: value, color: grey },
                  ],
                  margin: [0, 0, 0, 4],
                }) as Content,
            ),
          ]
        : []),
      {
        margin: [0, 16, 0, 0],
        fontSize: 8.6,
        table: {
          headerRows: 1,
          keepWithHeaderRows: 1,
          widths: [15, '*', 41, 37, ...(c.prices ? [64, ...(c.gst ? [33] : []), 81] : [])],
          body,
        },
        layout: {
          vLineWidth: () => 0,
          hLineWidth: () => 0.45,
          hLineColor: () => line,
          paddingTop: () => 8,
          paddingBottom: () => 8,
          paddingLeft: () => 5,
          paddingRight: () => 5,
          fillColor: (i) => (i % 2 === 0 ? '#F4F8FA' : null),
        },
      },
      ...(totals.length
        ? [
            {
              unbreakable: true,
              margin: [0, 10, 0, 6],
              columns: [
                { text: '', width: '*' },
                { width: 246, stack: totals },
              ],
            } as Content,
          ]
        : []),
      ...block('Payment details', d.payment),
      ...block('Notes', d.notes),
      ...block('Terms and conditions', d.terms),
      ...(d.signer
        ? [
            {
              unbreakable: true,
              margin: [0, 26, 0, 0],
              stack: [label('Authorised by'), { text: d.signer, bold: true, fontSize: 11 }],
            } as Content,
          ]
        : []),
    ],
    pageBreakBefore: (node, ctx) =>
      node.headlineLevel === 1 && !ctx.getFollowingNodesOnPage().length,
  };
  return pdf.createPdf(definition).getBuffer();
}
