'use client';

import { useEffect, useRef, useState } from 'react';
import {
  businessDocument,
  calculate,
  documentProblem,
  emailText,
  filename,
  kinds,
  maxItems,
  money,
  newDocument,
  newLine,
  templates,
  taxOptions,
  type BusinessDocument,
  type Kind,
  type Line,
  type Saved,
  type Party,
} from '@/lib/business-document';
import { emailDraft, letterSchema, type Letter } from '@/lib/document-email';
import styles from './DocumentsPanel.module.css';

const api = '/api/admin/documents';
type Summary = { id: string; kind: Kind; number: string; company: string; updated: string };
type Props = { dirty: boolean; setDirty: (dirty: boolean) => void; signout: () => void };
async function request(data?: unknown, query?: { id: string } | { after: string }) {
  const r = await fetch(api + (query ? '?' + new URLSearchParams(query) : ''), {
    cache: 'no-store',
    ...(data
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        }
      : {}),
  });
  if (!r.ok) {
    const result = await r.json().catch(() => ({}));
    throw new Error(
      result.message ||
        (r.status === 409
          ? 'The saved draft changed. Reopen it before editing, or use Make a copy.'
          : r.status === 401
            ? 'Your session expired. Sign in again in another tab and retry.'
            : r.status === 403
              ? 'Only an EGAILE owner can manage documents.'
              : 'Could not complete the action. Please try again.'),
    );
  }
  return r;
}
async function brandMark() {
  const response = await fetch('/brand/egaile-mark.png');
  if (!response.ok) return undefined;
  const blob = await response.blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
async function localPdf(doc: BusinessDocument) {
  const [{ renderPdf }, mark] = await Promise.all([
    import('@/lib/render-document'),
    brandMark().catch(() => undefined),
  ]);
  return renderPdf(doc, mark);
}
function fileDownload(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
function Field({
  label,
  value,
  onChange,
  rows,
  max = 140,
  type = 'text',
  hint,
  decimal = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  rows?: number;
  max?: number;
  type?: string;
  hint?: string;
  decimal?: boolean;
}) {
  const props = {
    value,
    maxLength: max,
    placeholder: hint,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      onChange(e.target.value),
  };
  return (
    <label className="editor-field">
      <span>{label}</span>
      {rows ? (
        <textarea rows={rows} {...props} />
      ) : (
        <input type={type} inputMode={decimal ? 'decimal' : undefined} {...props} />
      )}
    </label>
  );
}
function PartyFields({
  title,
  value,
  change,
}: {
  title: string;
  value: Party;
  change: (p: Party) => void;
}) {
  return (
    <section aria-label={title} className={styles.card}>
      <h2>{title}</h2>
      <Field
        label="Company / name"
        value={value.name}
        onChange={(name) => change({ ...value, name })}
      />
      <div className={styles.two}>
        <Field
          label="GSTIN"
          max={15}
          value={value.gstin}
          onChange={(gstin) => change({ ...value, gstin: gstin.toUpperCase().trim() })}
        />
        <Field
          type="email"
          label="Email"
          value={value.email}
          onChange={(email) => change({ ...value, email: email.trim() })}
        />
      </div>
      <Field
        label="Address"
        rows={2}
        max={480}
        hint="Street, city, state and PIN code"
        value={value.address}
        onChange={(address) => change({ ...value, address })}
      />
    </section>
  );
}
export default function DocumentsPanel({ dirty, setDirty, signout }: Props) {
  const [doc, setDoc] = useState(() => newDocument());
  const [saved, setSaved] = useState<Saved | null>(null);
  const [recent, setRecent] = useState<Summary[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [sendingEnabled, setSendingEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [composing, setComposing] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const requestId = useRef('');
  const [letter, setLetter] = useState<Letter>({ to: '', subject: '', body: '' });
  const t = templates[doc.kind],
    c = calculate(doc);
  const optional = ['bom', 'requisition'].includes(doc.kind);
  const caption = doc.kind === 'bom' ? 'Material / part' : 'Item description';
  const heading = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let active = true;
    request()
      .then((r) => r.json())
      .then((data) => {
        if (active) {
          setRecent((current) => [
            ...current,
            ...data.recent.filter((r: Summary) => !current.some((v) => v.id === r.id)),
          ]);
          setHasMore(data.hasMore);
          setSendingEnabled(data.canSend);
        }
      })
      .catch(() => {
        if (active) setError('Saved documents could not be loaded. Reload to try again.');
      });
    return () => {
      active = false;
    };
  }, []);
  function edit(patch: Partial<BusinessDocument>) {
    setDoc({ ...doc, ...patch });
    setDirty(true);
    setNotice('');
    setError('');
  }
  function changeRow(index: number, patch: Partial<Line>) {
    edit({ items: doc.items.map((r, i) => (i === index ? { ...r, ...patch } : r)) });
  }
  function start(next: BusinessDocument, record: Saved | null = null, changed = false) {
    setDoc(next);
    setSaved(record);
    setDirty(changed);
    setNotice('');
    setError('');
    heading.current?.scrollIntoView({ block: 'start' });
  }
  function canReplace() {
    return !dirty || confirm('Discard your unsaved document changes?');
  }
  async function run(action: () => Promise<void>) {
    if (busy) return;
    setError('');
    setNotice('');
    setBusy(true);
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  }
  function save() {
    if (!businessDocument.safeParse(doc).success) {
      setError('Check the dates and field lengths.');
      return;
    }
    void run(async () => {
      const row: Saved = await (
        await request({
          action: 'save',
          doc,
          previous: saved ? { id: saved.id, version: saved.version } : undefined,
        })
      ).json();
      setSaved(row);
      setDirty(false);
      setNotice('Draft saved privately.');
      setRecent((list) => [
        {
          id: row.id,
          updated: row.updated,
          kind: doc.kind,
          number: doc.number,
          company: doc.to.name || doc.reference,
        },
        ...list.filter((v) => v.id !== row.id),
      ]);
    });
  }
  function loadOlder() {
    void run(async () => {
      const after = recent.at(-1)?.id;
      const data = await (await request(undefined, after ? { after } : undefined)).json();
      setRecent((list) => [
        ...list,
        ...data.recent.filter((r: Summary) => !list.some((v) => v.id === r.id)),
      ]);
      setHasMore(data.hasMore);
      setNotice('Older drafts are available in the saved draft menu.');
    });
  }
  function open(id: string) {
    if (!id || !canReplace()) return;
    void run(async () => {
      const row: Saved = await (await request(undefined, { id })).json();
      start(row.doc, row);
    });
  }
  function remove() {
    if (
      !saved ||
      !confirm('Delete this saved draft and its unsaved changes? This cannot be undone.')
    )
      return;
    void run(async () => {
      await request({ action: 'delete', id: saved.id, version: saved.version });
      setRecent((list) => list.filter((r) => r.id !== saved.id));
      start(newDocument(doc.kind));
      setNotice('Draft deleted.');
    });
  }
  function ready() {
    const problem = businessDocument.safeParse(doc).success
      ? documentProblem(doc)
      : 'Check the dates and field lengths.';
    if (problem) {
      setError(problem);
      setNotice('');
      return false;
    }
    return true;
  }
  function pdf(preview = false) {
    if (!ready()) return;
    const tab = preview ? window.open('about:blank', '_blank') : null;
    if (tab) {
      tab.opener = null;
      tab.document.title = 'Preparing PDF';
      tab.document.body.innerText = 'Preparing your PDF…';
    }
    void run(async () => {
      try {
        const blob = new Blob([await localPdf(doc)], { type: 'application/pdf' });
        if (tab && !tab.closed) {
          const url = URL.createObjectURL(blob);
          tab.location.replace(url);
          setTimeout(() => URL.revokeObjectURL(url), 120000);
        } else fileDownload(blob, filename(doc));
      } catch (e) {
        tab?.close();
        throw e;
      }
    });
  }
  function compose() {
    if (!ready()) return;
    setLetter({ to: doc.to.email, ...emailText(doc) });
    requestId.current = crypto.randomUUID();
    setError('');
    setNotice('');
    setComposing(true);
    dialog.current?.showModal();
  }
  function email(direct: boolean) {
    const parsed = letterSchema.safeParse(letter);
    if (!parsed.success) {
      setError('Check the recipient email address, subject and message.');
      return;
    }
    if (direct && !confirm('Send ' + filename(doc) + ' to ' + letter.to + ' now?')) return;
    void run(async () => {
      if (direct) {
        await request({
          action: 'send',
          confirm: true,
          requestId: requestId.current,
          doc,
          letter: parsed.data,
        });
      } else {
        const message = emailDraft(parsed.data, doc, await localPdf(doc));
        fileDownload(
          new Blob([message], { type: 'message/rfc822' }),
          filename(doc).replace(/\.pdf$/, '.eml'),
        );
      }
      dialog.current?.close();
      setNotice(
        direct
          ? 'Email accepted for delivery to ' + letter.to + '.'
          : 'Email draft downloaded. Open the .eml file in a compatible mail app to review and send.',
      );
    });
  }
  const feedback = error ? (
    <p role="alert" className={styles.error}>
      {error}
    </p>
  ) : notice ? (
    <p role="status" className={styles.success}>
      {notice}
    </p>
  ) : null;
  return (
    <div ref={heading} className={styles.panel}>
      <div className={styles.bar}>
        <div className={styles.actions}>
          <span>
            {busy ? 'Working…' : dirty ? 'Unsaved changes' : saved ? 'Saved draft' : 'New document'}
          </span>
          <button className="editor-button" disabled={busy} onClick={save}>
            Save draft
          </button>
          <button className="editor-button" disabled={busy} onClick={() => pdf(true)}>
            Preview PDF
          </button>
          <button className="editor-button filled" disabled={busy} onClick={() => pdf()}>
            Download PDF
          </button>
          <button className="editor-button" disabled={busy} onClick={compose}>
            Email PDF
          </button>
          <button className={styles.link} disabled={busy} onClick={signout}>
            Sign out
          </button>
        </div>
        {!composing && feedback}
      </div>
      <fieldset disabled={busy} className={styles.form}>
        <div className={styles.actions}>
          <select aria-label="Open a saved draft" value="" onChange={(e) => open(e.target.value)}>
            <option value="" disabled>
              {recent.length ? 'Open a saved draft' : 'No saved drafts yet'}
            </option>
            {recent.map((r) => (
              <option key={r.id} value={r.id}>
                {[templates[r.kind].title, r.number, r.company, r.updated.slice(0, 10)]
                  .filter(Boolean)
                  .join(' · ')}
              </option>
            ))}
          </select>
          {hasMore && (
            <button className={styles.link} onClick={loadOlder}>
              Load older drafts
            </button>
          )}
          <button
            className="editor-button"
            onClick={() => {
              if (canReplace()) start(newDocument(doc.kind));
            }}
          >
            + New
          </button>
          <button
            className="editor-button"
            disabled={!saved}
            onClick={() => {
              if (
                !dirty ||
                confirm(
                  'Copy the current details and clear the document number and dates? The saved draft will stay unchanged.',
                )
              )
                start({ ...doc, number: '', date: '', due: '' }, null, true);
            }}
          >
            Make a copy
          </button>
          {saved && (
            <button className={styles.remove} onClick={remove}>
              Delete draft
            </button>
          )}
        </div>
        <section className={styles.card}>
          <div className={styles.four}>
            <label className="editor-field">
              <span>Document type</span>
              <select value={doc.kind} onChange={(e) => edit({ kind: e.target.value as Kind })}>
                {kinds.map((k) => (
                  <option key={k} value={k}>
                    {templates[k].title}
                  </option>
                ))}
              </select>
            </label>
            <Field
              label="Document number"
              max={40}
              value={doc.number}
              onChange={(number) => edit({ number })}
            />
            <Field
              label="Document date"
              type="date"
              value={doc.date}
              onChange={(date) => edit({ date })}
            />
            <Field label={t.due} type="date" value={doc.due} onChange={(due) => edit({ due })} />
          </div>
          <Field
            label={t.reference}
            value={doc.reference}
            onChange={(reference) => edit({ reference })}
          />
        </section>
        <div className={styles.parties}>
          <PartyFields
            title={doc.kind === 'requisition' ? 'Requested by' : 'From'}
            value={doc.from}
            change={(from) => edit({ from })}
          />
          <PartyFields title={t.to} value={doc.to} change={(to) => edit({ to })} />
        </div>
        <section className={styles.card}>
          <div className={styles.itemHeader}>
            <h2>{doc.kind === 'bom' ? 'Materials' : 'Line items'}</h2>
            <label>
              GST treatment
              <select
                value={doc.taxMode}
                onChange={(e) => edit({ taxMode: e.target.value as BusinessDocument['taxMode'] })}
              >
                {Object.entries(taxOptions).map(([mode, title]) => (
                  <option key={mode} value={mode}>
                    {title}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className={styles.help}>
            {optional ? 'Leave all rates blank for a quantity-only list. ' : ''}Enter rates in INR
            before tax.
            {doc.taxMode !== 'none' ? ' Enter the combined GST percentage for each line.' : ''}
          </p>
          {doc.items.map((row, i) => (
            <div key={i} className={styles.item} role="group" aria-label={'Item ' + (i + 1)}>
              <Field
                label={caption}
                value={row.description}
                max={300}
                onChange={(description) => changeRow(i, { description })}
              />
              <Field
                label={['invoice', 'quotation'].includes(doc.kind) ? 'HSN / SAC' : 'Part code'}
                value={row.code}
                max={40}
                onChange={(code) => changeRow(i, { code })}
              />
              <Field
                decimal
                label="Quantity"
                value={row.qty}
                max={11}
                onChange={(qty) => changeRow(i, { qty })}
              />
              <Field
                label="Unit"
                value={row.unit}
                max={16}
                onChange={(unit) => changeRow(i, { unit })}
              />
              <Field
                decimal
                label="Rate (₹)"
                max={12}
                value={row.rate}
                onChange={(rate) => changeRow(i, { rate })}
              />
              {doc.taxMode !== 'none' ? (
                <Field
                  decimal
                  label="GST %"
                  value={row.tax}
                  max={6}
                  onChange={(tax) => changeRow(i, { tax })}
                />
              ) : (
                <span className={styles.spacer} />
              )}
              <div className={styles.amount}>
                Amount (₹)<strong>{row.rate && !c.error ? money(c.rows[i].total) : '—'}</strong>
              </div>
              <button
                disabled={doc.items.length === 1}
                aria-label={'Remove item ' + (i + 1)}
                className={styles.remove}
                onClick={() => edit({ items: doc.items.filter((_, j) => j !== i) })}
              >
                ×
              </button>
            </div>
          ))}
          <div className={styles.summary}>
            <button
              className="editor-button"
              disabled={doc.items.length >= maxItems}
              onClick={() => edit({ items: [...doc.items, newLine()] })}
            >
              + Add item
            </button>
            <div aria-live="polite">
              {c.error ? (
                <span>
                  {doc.items.some((i) => i.rate)
                    ? c.error
                    : 'Enter unit rates to calculate the total.'}
                </span>
              ) : !c.prices ? (
                <b>Quantity only</b>
              ) : (
                <>
                  {c.gst && (
                    <>
                      <span>
                        Subtotal <b>₹{money(c.subtotal)}</b>
                      </span>
                      {c.split ? (
                        <>
                          <span>
                            CGST <b>₹{money(c.component)}</b>
                          </span>
                          <span>
                            SGST <b>₹{money(c.component)}</b>
                          </span>
                        </>
                      ) : (
                        <span>
                          IGST <b>₹{money(c.tax)}</b>
                        </span>
                      )}
                    </>
                  )}
                  <strong>
                    Total <b>₹{money(c.total)}</b>
                  </strong>
                </>
              )}
            </div>
          </div>
        </section>
        <section className={styles.card}>
          <details>
            <summary>Supply, delivery and payment details</summary>
            <div className={styles.two}>
              <Field
                label="Place of supply / state code"
                value={doc.place}
                onChange={(place) => edit({ place })}
              />
              <label className="editor-field">
                <span>Reverse charge</span>
                <select
                  value={doc.reverse}
                  onChange={(e) => edit({ reverse: e.target.value as BusinessDocument['reverse'] })}
                >
                  <option value="">Leave blank</option>
                  <option>Yes</option>
                  <option>No</option>
                </select>
              </label>
              <Field
                label="Delivery address"
                value={doc.delivery}
                max={480}
                rows={3}
                onChange={(delivery) => edit({ delivery })}
              />
              <Field
                label="Payment / bank details"
                value={doc.payment}
                max={800}
                rows={3}
                onChange={(payment) => edit({ payment })}
              />
            </div>
          </details>
          <div className={styles.two}>
            <Field
              label="Notes"
              rows={4}
              max={1500}
              value={doc.notes}
              onChange={(notes) => edit({ notes })}
            />
            <div>
              <Field
                label="Terms and conditions"
                rows={4}
                max={3000}
                value={doc.terms}
                onChange={(terms) => edit({ terms })}
              />
              {!doc.terms && (
                <button className={styles.link} onClick={() => edit({ terms: t.terms })}>
                  Insert suggested wording
                </button>
              )}
            </div>
          </div>
          <Field label="Authorised by" value={doc.signer} onChange={(signer) => edit({ signer })} />
          <p className={styles.help}>
            Review the document number, amounts, GST details and terms before sharing. Saving a
            draft keeps it private to EGAILE owners.
          </p>
        </section>
      </fieldset>
      <dialog
        ref={dialog}
        className={styles.dialog}
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
        onClose={() => {
          setComposing(false);
          setError('');
        }}
      >
        <h2>Email PDF</h2>
        <p className={styles.help}>Attachment · {filename(doc)}</p>
        <fieldset className={styles.form} disabled={busy}>
          <Field
            label="Recipient email"
            type="email"
            max={254}
            value={letter.to}
            onChange={(to) => setLetter({ ...letter, to: to.trim() })}
          />
          <Field
            label="Subject"
            max={260}
            value={letter.subject}
            onChange={(subject) => setLetter({ ...letter, subject })}
          />
          <Field
            label="Message"
            rows={5}
            max={4000}
            value={letter.body}
            onChange={(body) => setLetter({ ...letter, body })}
          />
          <p className={styles.help}>
            Open the downloaded .eml draft in a compatible email app to send it with the PDF
            attached.{!sendingEnabled && ' Direct sending is not configured.'}
          </p>
          {composing && error && feedback}
          <div className={styles.actions}>
            <button className="editor-button" onClick={() => dialog.current?.close()}>
              Cancel
            </button>
            <button
              className={'editor-button' + (sendingEnabled ? '' : ' filled')}
              onClick={() => email(false)}
            >
              Download email draft
            </button>
            {sendingEnabled && (
              <button className="editor-button filled" onClick={() => email(true)}>
                Send email
              </button>
            )}
          </div>
        </fieldset>
      </dialog>
    </div>
  );
}
