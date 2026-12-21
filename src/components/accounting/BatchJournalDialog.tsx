import React, { useMemo, useState } from "react";
import { AlertTriangle, ClipboardPaste, Copy, Plus, Trash2 } from "lucide-react";
import { useCreateManualEntriesBatch } from "../../hooks/useAccounting";
import {
  JOURNAL_ENTRY_TYPE_LABEL,
  MANUAL_ENTRY_TYPES,
  type Account,
  type JournalEntryType,
} from "../../api/endpoints/accounting";
import { apiErrorPayload, apiErrorMessage } from "../../api/endpoints/production";
import { formatNumber } from "../../lib/utils/format";
import { EMPLOYEE_ADVANCES_ROOT_CODE, accountSubtreeIds, isFrozenAccount, leafAccounts } from "../../lib/utils/coa";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogClose, DialogBody, DialogFooter } from "../ui/Dialog";

interface BatchLine {
  key: string;
  code: string;
  debit: string;
  credit: string;
  memo: string;
}

interface BatchEntry {
  key: string;
  description: string;
  date: string;
  lines: BatchLine[];
}

const newKey = () => Math.random().toString(36).slice(2);
const emptyLine = (): BatchLine => ({ key: newKey(), code: "", debit: "", credit: "", memo: "" });
const emptyEntry = (): BatchEntry => ({ key: newKey(), description: "", date: "", lines: [emptyLine(), emptyLine()] });

/** Excel and Arabic keyboards: «١٬٢٥٠٫٥» and «1,250.50» both read as 1250.5. */
const toNumber = (raw: string): number => {
  const ascii = raw
    .trim()
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/٫/g, ".")
    .replace(/[,٬\s]/g, "");
  const n = Number(ascii);
  return Number.isFinite(n) ? n : 0;
};

/** 2026-12-05, 5/12/2026 or 05-12-2026 → 2026-12-05; anything else → "". */
const toIsoDate = (raw: string): string => {
  const v = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  const m = v.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : "";
};

/**
 * Rows copied from Excel, one line per row: رقم القيد | التاريخ | الوصف | رمز
 * الحساب | مدين | دائن | البيان. Rows with the same entry number form one
 * entry; a header row (no account code) is skipped.
 */
const parsePaste = (text: string): BatchEntry[] => {
  const byNumber = new Map<string, BatchEntry>();
  for (const row of text.split(/\r?\n/)) {
    if (!row.trim()) continue;
    const cells = row.split("\t");
    const [number = "", date = "", description = "", code = "", debit = "", credit = "", memo = ""] = cells.map((c) => c.trim());
    if (!/^\d+$/.test(code.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))))) continue;
    const id = number || String(byNumber.size + 1);
    let entry = byNumber.get(id);
    if (!entry) {
      entry = { key: newKey(), description, date: toIsoDate(date), lines: [] };
      byNumber.set(id, entry);
    }
    if (!entry.description && description) entry.description = description;
    entry.lines.push({
      key: newKey(),
      code: code.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))),
      debit: toNumber(debit) ? String(toNumber(debit)) : "",
      credit: toNumber(credit) ? String(toNumber(credit)) : "",
      memo,
    });
  }
  return [...byNumber.values()];
};

interface Props {
  open: boolean;
  onClose: () => void;
  accounts: Account[];
}

/**
 * Several journal entries in one window (user note, Dec 20, 2026), simple or
 * compound, typed in or pasted from Excel. They post together or not at all.
 * Lines on employee advances need an employee, which only the single-entry
 * form asks for, so they are pointed there.
 */
export const BatchJournalDialog: React.FC<Props> = ({ open, onClose, accounts }) => {
  const [entries, setEntries] = useState<BatchEntry[]>([emptyEntry()]);
  const [entryType, setEntryType] = useState<JournalEntryType>("manual");
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [failedIndex, setFailedIndex] = useState<number | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const batch = useCreateManualEntriesBatch();

  const byCode = useMemo(() => new Map(accounts.map((a) => [a.account_code, a])), [accounts]);
  const postable = useMemo(() => new Set(leafAccounts(accounts, ["122"]).map((a) => a.account_code)), [accounts]);
  const advanceCodes = useMemo(() => {
    const ids = accountSubtreeIds(accounts, EMPLOYEE_ADVANCES_ROOT_CODE);
    return new Set(accounts.filter((a) => ids.has(a.id)).map((a) => a.account_code));
  }, [accounts]);

  const lineError = (line: BatchLine): string | null => {
    if (!line.code.trim()) return "أدخل رمز الحساب";
    const account = byCode.get(line.code.trim());
    if (!account) return "رمز غير موجود في الدليل";
    if (!postable.has(account.account_code)) {
      return isFrozenAccount(account, accounts) ? "الحساب موقوف" : "حساب رئيسي — اختر حسابًا فرعيًا";
    }
    if (advanceCodes.has(account.account_code)) return "سلف الموظفين تحتاج موظفًا — استخدم نموذج القيد المفرد";
    const d = toNumber(line.debit);
    const c = toNumber(line.credit);
    if (d > 0 && c > 0) return "السطر إما مدين أو دائن";
    if (d <= 0 && c <= 0) return "أدخل المبلغ";
    return null;
  };

  const totals = (entry: BatchEntry) => ({
    debit: entry.lines.reduce((s, l) => s + toNumber(l.debit), 0),
    credit: entry.lines.reduce((s, l) => s + toNumber(l.credit), 0),
  });

  const entryError = (entry: BatchEntry): string | null => {
    if (!entry.description.trim()) return "أدخل وصف القيد";
    if (entry.lines.length < 2) return "القيد يحتاج سطرين على الأقل";
    const t = totals(entry);
    if (Math.abs(t.debit - t.credit) > 0.0001 || t.debit <= 0) return "القيد غير متوازن";
    return null;
  };

  const ready =
    entries.length > 0 && entries.every((e) => !entryError(e) && e.lines.every((l) => !lineError(l)));

  const patchEntry = (key: string, patch: Partial<BatchEntry>) =>
    setEntries((list) => list.map((e) => (e.key === key ? { ...e, ...patch } : e)));
  const patchLine = (entryKey: string, lineKey: string, patch: Partial<BatchLine>) =>
    setEntries((list) =>
      list.map((e) =>
        e.key === entryKey ? { ...e, lines: e.lines.map((l) => (l.key === lineKey ? { ...l, ...patch } : l)) } : e,
      ),
    );

  const duplicate = (entry: BatchEntry) =>
    setEntries((list) => {
      const at = list.findIndex((e) => e.key === entry.key);
      const copy: BatchEntry = { ...entry, key: newKey(), lines: entry.lines.map((l) => ({ ...l, key: newKey() })) };
      return [...list.slice(0, at + 1), copy, ...list.slice(at + 1)];
    });

  /** Pasting several rows into a code cell fills lines from there: رمز | مدين | دائن | البيان. */
  const pasteIntoLines = (entryKey: string, lineKey: string, e: React.ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData("text");
    if (!text.includes("\t") && !text.includes("\n")) return;
    e.preventDefault();
    const rows = text
      .split(/\r?\n/)
      .filter((r) => r.trim())
      .map((r) => r.split("\t").map((c) => c.trim()));
    setEntries((list) =>
      list.map((entry) => {
        if (entry.key !== entryKey) return entry;
        const start = entry.lines.findIndex((l) => l.key === lineKey);
        const lines = [...entry.lines];
        rows.forEach(([code = "", debit = "", credit = "", memo = ""], i) => {
          const line: BatchLine = {
            key: lines[start + i]?.key ?? newKey(),
            code: code.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))),
            debit: toNumber(debit) ? String(toNumber(debit)) : "",
            credit: toNumber(credit) ? String(toNumber(credit)) : "",
            memo,
          };
          lines[start + i] = line;
        });
        return { ...entry, lines };
      }),
    );
  };

  const applyPaste = () => {
    const parsed = parsePaste(pasteText);
    if (parsed.length === 0) {
      setError("لم يُعثر على أسطر صالحة. الأعمدة: رقم القيد، التاريخ، الوصف، رمز الحساب، مدين، دائن، البيان.");
      return;
    }
    setError(null);
    const blank = entries.length === 1 && !entries[0].description && entries[0].lines.every((l) => !l.code);
    setEntries(blank ? parsed : [...entries, ...parsed]);
    setPasteText("");
    setPasteOpen(false);
  };

  const reset = () => {
    setEntries([emptyEntry()]);
    setError(null);
    setFailedIndex(null);
    setDone(null);
    setPasteText("");
    setPasteOpen(false);
  };

  const submit = () => {
    setError(null);
    setFailedIndex(null);
    batch.mutate(
      entries.map((entry) => ({
        entry_type: entryType,
        description: entry.description.trim(),
        entry_date: entry.date || undefined,
        lines: entry.lines.map((l) => ({
          account_code: l.code.trim(),
          ...(toNumber(l.debit) > 0 ? { debit: toNumber(l.debit) } : { credit: toNumber(l.credit) }),
          memo: l.memo.trim() || undefined,
        })),
      })),
      {
        onSuccess: (res) => {
          const refs = res.data.data.map((e) => e.reference).join("، ");
          reset();
          setDone(`رُحّلت ${res.data.count} قيود: ${refs}`);
        },
        onError: (err) => {
          const payload = apiErrorPayload(err) as { entry_index?: number; errors?: Record<string, string[]> } | null;
          if (payload?.entry_index !== undefined) {
            setFailedIndex(payload.entry_index);
            setError(apiErrorMessage(err, "تعذر ترحيل القيود."));
            return;
          }
          const firstKey = payload?.errors ? Object.keys(payload.errors)[0] : undefined;
          const match = firstKey?.match(/^entries\.(\d+)\./);
          if (match && payload?.errors && firstKey) {
            setFailedIndex(Number(match[1]));
            setError(`القيد رقم ${Number(match[1]) + 1}: ${payload.errors[firstKey][0]}`);
            return;
          }
          setError(apiErrorMessage(err, "تعذر ترحيل القيود."));
        },
      },
    );
  };

  const grand = entries.reduce(
    (s, e) => {
      const t = totals(e);
      return { debit: s.debit + t.debit, credit: s.credit + t.credit };
    },
    { debit: 0, credit: 0 },
  );

  const cell =
    "w-full rounded-lg border border-app-separator bg-app-bg-secondary px-2 py-1 text-xs focus:border-app-accent focus:outline-none";

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
    >
      <DialogContent size="2xl">
        <DialogHeader>
          <div>
            <DialogTitle>إدخال قيود متعددة</DialogTitle>
            <DialogDescription>
              أدخل عدة قيود بسيطة أو مركبة ثم رحّلها معًا. تُرحّل كلها أو لا يُرحّل شيء. يمكن اللصق من Excel.
            </DialogDescription>
          </div>
          <DialogClose />
        </DialogHeader>
        <DialogBody className="space-y-3">
          {done && (
            <div className="rounded-xl border border-app-status-positive/30 bg-app-status-positive/10 p-3 text-xs text-app-status-positive">
              {done}
            </div>
          )}
          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-app-status-danger/30 bg-app-status-danger/10 p-3 text-xs text-app-status-danger">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="flex items-center gap-2 text-app-label-secondary">
              نوع القيود
              <select
                value={entryType}
                onChange={(e) => setEntryType(e.target.value as JournalEntryType)}
                className="rounded-xl border border-app-separator bg-app-bg-secondary px-3 py-1.5 text-xs text-app-label-primary focus:border-app-accent focus:outline-none"
              >
                {MANUAL_ENTRY_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {JOURNAL_ENTRY_TYPE_LABEL[t]}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={() => setPasteOpen((v) => !v)}
              className="flex items-center gap-1.5 rounded-xl border border-app-separator px-3 py-1.5 font-semibold text-app-label-primary hover:bg-app-fill-f1"
            >
              <ClipboardPaste className="h-3.5 w-3.5" /> لصق من Excel
            </button>
            <span className="ms-auto font-mono text-app-label-secondary">
              {entries.length} قيد · مدين {formatNumber(grand.debit)} · دائن {formatNumber(grand.credit)}
            </span>
          </div>

          {pasteOpen && (
            <div className="space-y-2 rounded-xl border border-dashed border-app-separator p-3">
              <p className="text-[11px] text-app-label-secondary">
                انسخ الأسطر من Excel بهذه الأعمدة بالترتيب: رقم القيد، التاريخ، الوصف، رمز الحساب، مدين، دائن، البيان.
                الأسطر التي تحمل رقم القيد نفسه تكوّن قيدًا واحدًا. يُتجاهل سطر العناوين.
              </p>
              <textarea
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                rows={6}
                dir="ltr"
                placeholder={"1\t2026-12-05\tإيجار ديسمبر\t52\t900\t\t\n1\t2026-12-05\tإيجار ديسمبر\t121101\t\t900\t"}
                className="w-full rounded-lg border border-app-separator bg-app-bg-secondary p-2 font-mono text-[11px] focus:border-app-accent focus:outline-none"
              />
              <button
                type="button"
                onClick={applyPaste}
                disabled={!pasteText.trim()}
                className="rounded-xl bg-app-accent px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                إضافة القيود الملصقة
              </button>
            </div>
          )}

          <datalist id="batch-journal-accounts">
            {leafAccounts(accounts, ["122"]).map((a) => (
              <option key={a.id} value={a.account_code}>
                {a.name}
              </option>
            ))}
          </datalist>

          {entries.map((entry, index) => {
            const t = totals(entry);
            const problem = entryError(entry);
            return (
              <div
                key={entry.key}
                className={`space-y-2 rounded-xl border p-3 ${
                  failedIndex === index ? "border-app-status-danger" : "border-app-separator"
                } bg-app-bg-secondary/40`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-app-fill-f1 px-2 py-0.5 text-[11px] font-bold text-app-label-secondary">
                    قيد {index + 1}
                  </span>
                  <input
                    type="text"
                    value={entry.description}
                    onChange={(e) => patchEntry(entry.key, { description: e.target.value })}
                    placeholder="وصف القيد"
                    className={`${cell} min-w-[200px] flex-1`}
                  />
                  <input
                    type="date"
                    value={entry.date}
                    max={new Date().toISOString().slice(0, 10)}
                    onChange={(e) => patchEntry(entry.key, { date: e.target.value })}
                    title="تاريخ القيد (اليوم إن تُرك فارغًا)"
                    className={`${cell} w-36`}
                  />
                  <button
                    type="button"
                    onClick={() => duplicate(entry)}
                    title="نسخ القيد"
                    className="rounded-lg p-1.5 text-app-label-secondary hover:bg-app-fill-f1"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  {entries.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setEntries((list) => list.filter((e) => e.key !== entry.key))}
                      title="حذف القيد"
                      className="rounded-lg p-1.5 text-app-label-tertiary hover:text-app-status-danger"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-[10px] text-app-label-tertiary">
                      <th className="w-28 px-1 text-start font-semibold">رمز الحساب</th>
                      <th className="px-1 text-start font-semibold">اسم الحساب</th>
                      <th className="w-28 px-1 text-start font-semibold">مدين</th>
                      <th className="w-28 px-1 text-start font-semibold">دائن</th>
                      <th className="w-40 px-1 text-start font-semibold">البيان</th>
                      <th className="w-6" />
                    </tr>
                  </thead>
                  <tbody>
                    {entry.lines.map((line) => {
                      const account = byCode.get(line.code.trim());
                      const problemLine = line.code || line.debit || line.credit ? lineError(line) : null;
                      return (
                        <tr key={line.key} className="align-top">
                          <td className="px-1 py-0.5">
                            <input
                              list="batch-journal-accounts"
                              value={line.code}
                              onChange={(e) => patchLine(entry.key, line.key, { code: e.target.value })}
                              onPaste={(e) => pasteIntoLines(entry.key, line.key, e)}
                              placeholder="الرمز"
                              dir="ltr"
                              className={`${cell} font-mono ${problemLine ? "border-app-status-danger" : ""}`}
                            />
                          </td>
                          <td className="px-1 py-1">
                            <div className="truncate text-app-label-primary">{account?.name ?? ""}</div>
                            {problemLine && <div className="text-[10px] text-app-status-danger">{problemLine}</div>}
                          </td>
                          <td className="px-1 py-0.5">
                            <input
                              inputMode="decimal"
                              value={line.debit}
                              onChange={(e) => patchLine(entry.key, line.key, { debit: e.target.value })}
                              className={`${cell} font-mono`}
                            />
                          </td>
                          <td className="px-1 py-0.5">
                            <input
                              inputMode="decimal"
                              value={line.credit}
                              onChange={(e) => patchLine(entry.key, line.key, { credit: e.target.value })}
                              className={`${cell} font-mono`}
                            />
                          </td>
                          <td className="px-1 py-0.5">
                            <input
                              value={line.memo}
                              onChange={(e) => patchLine(entry.key, line.key, { memo: e.target.value })}
                              className={cell}
                            />
                          </td>
                          <td className="px-1 py-1">
                            {entry.lines.length > 2 && (
                              <button
                                type="button"
                                onClick={() =>
                                  patchEntry(entry.key, { lines: entry.lines.filter((l) => l.key !== line.key) })
                                }
                                className="text-app-label-tertiary hover:text-app-status-danger"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                <div className="flex flex-wrap items-center gap-3 text-[11px]">
                  <button
                    type="button"
                    onClick={() => patchEntry(entry.key, { lines: [...entry.lines, emptyLine()] })}
                    className="flex items-center gap-1 font-semibold text-app-accent hover:opacity-80"
                  >
                    <Plus className="h-3.5 w-3.5" /> سطر (قيد مركب)
                  </button>
                  <span className="ms-auto font-mono text-app-label-secondary">
                    مدين {formatNumber(t.debit)} · دائن {formatNumber(t.credit)}
                  </span>
                  <span className={problem ? "font-semibold text-app-status-yellow" : "font-semibold text-app-status-positive"}>
                    {problem ?? "متوازن"}
                  </span>
                </div>
              </div>
            );
          })}

          <button
            type="button"
            onClick={() => setEntries((list) => [...list, emptyEntry()])}
            className="flex items-center gap-1 text-xs font-semibold text-app-accent hover:opacity-80"
          >
            <Plus className="h-3.5 w-3.5" /> قيد جديد
          </button>
        </DialogBody>
        <DialogFooter>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-4 py-2 text-xs font-semibold text-app-label-secondary hover:bg-app-fill-f1"
          >
            إغلاق
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={!ready || batch.isPending}
            className="rounded-xl bg-app-accent px-4 py-2 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50"
          >
            {batch.isPending ? "جارٍ الترحيل…" : `ترحيل ${entries.length} قيد`}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
