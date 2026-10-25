import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { ArrowUpDown, ArrowUp, ArrowDown, Columns3, Rows3, Download, X, Check, Pencil, Filter, ChevronLeft, ChevronRight, SlidersHorizontal, CircleSlash, Eye, RotateCcw, CalendarRange, Lock, GripVertical } from "lucide-react";
import { cn, useHotkeys, useLocalPref, exportCsv } from "@/lib/cmd";
import { IconButton } from "./base";
import { Menu, useContextMenu, type MenuItem } from "./menu";
import { ClearIcon } from "./icons";

export interface Column<T> {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  exportValue?: (row: T) => unknown;
  sortValue?: (row: T) => string | number;
  align?: "left" | "right" | "center";
  width?: string;
  alwaysVisible?: boolean;
  defaultHidden?: boolean;
  /** Inline tahrirlash — katakni ikki marta bosib tahrirlash. */
  editable?: { type?: "text" | "number"; initial: (row: T) => string; save: (row: T, value: string) => void };
  /** Google Sheets uslubidagi pastdagi "Jami" qatori uchun ustun jamlanmasi. */
  footer?: (rows: T[]) => ReactNode;
  /** Ustun filtri turi (default "text"). "date" → dan/gacha/aniq; "select" → ikonli, qidiriladigan ro'yxat; "none" → filtr yo'q. */
  filterType?: "text" | "number" | "date" | "select" | "none";
  /** Filtr/qidiruv qiymati manbai (default: exportValue → sortValue). */
  filterValue?: (row: T) => string | number;
  /** "select" filtri uchun variantlar (ikon + rang bilan). value = filterValue bilan aniq mos kelishi kerak. */
  filterOptions?: { value: string; label: string; icon?: ReactNode; dot?: string }[];
  /** Filtrni vaqtincha o'chirish (masalan yuqoridagi tab holatni allaqachon cheklaganda). */
  filterDisabled?: boolean;
}

/** Bo'sh (qiymatsiz) qatorlarni filtrlash uchun maxsus belgi. */
const EMPTY_FILTER = "__EMPTY__";

type Id = number | string;
type DateFilter = { from?: string; to?: string };

interface Props<T> {
  rows: T[];
  columns: Column<T>[];
  getId: (row: T) => Id;
  storageKey: string;
  loading?: boolean;
  onRowClick?: (row: T) => void;
  activeId?: Id | null;
  rowMenu?: (row: T) => MenuItem[];
  selection?: Set<Id>;
  onSelectionChange?: (s: Set<Id>) => void;
  bulkBar?: (ids: Id[], clear: () => void) => ReactNode;
  toolbarLeft?: ReactNode;
  toolbarRight?: ReactNode;
  exportName?: string;
  emptyState?: ReactNode;
  onEditRow?: (row: T) => void;
  hotkeys?: boolean;
  /** Ustun filtr qatori (default true). */
  filterRow?: boolean;
  /** Client-side sahifalash o'lchami (default 20). 0 → o'chirilgan. */
  pageSize?: number;
  /** Shu indeksdan boshlab qatorlar ochilish animatsiyasi bilan chiqadi ("Ko'proq ko'rish" uchun). */
  animatedTailFrom?: number;
}

const alignCls = { left: "text-left", right: "text-right", center: "text-center" } as const;

export function DataTable<T>(p: Props<T>) {
  const {
    rows, columns, getId, storageKey, loading, onRowClick, activeId, rowMenu, selection, onSelectionChange, bulkBar,
    toolbarLeft, toolbarRight, exportName, emptyState, onEditRow, hotkeys = true, filterRow = true, pageSize = 20,
    animatedTailFrom,
  } = p;

  const [hidden, setHidden] = useLocalPref<string[]>(`${storageKey}:cols`, columns.filter((c) => c.defaultHidden).map((c) => c.key));
  const [colOrder, setColOrder] = useLocalPref<string[]>(`${storageKey}:colOrder`, []);
  const dragColRef = useRef<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<string | null>(null);
  const [density, setDensity] = useLocalPref<"compact" | "comfortable">(`${storageKey}:density`, "comfortable");
  const [showFilters, setShowFilters] = useLocalPref<boolean>(`${storageKey}:filterRow`, true);
  const [sort, setSort] = useState<{ key: string; dir: "asc" | "desc" } | null>(null);
  const [colFilters, setColFilters] = useState<Record<string, string | DateFilter>>({});
  const [page, setPage] = useState(1);
  const [activeIdx, setActiveIdx] = useState(-1);
  const [editCell, setEditCell] = useState<{ id: Id; key: string; value: string } | null>(null);
  const ctx = useContextMenu();

  function commitEdit<R>(col: Column<R>, row: R) {
    if (editCell && col.editable) col.editable.save(row, editCell.value);
    setEditCell(null);
  }

  // Ustunlarni foydalanuvchi tartibiga solish (sarlavhani sudrab). Ro'yxatda yo'q kalitlar oxiriga tushadi.
  const orderedColumns = useMemo(() => {
    if (!colOrder.length) return columns;
    const pos = (k: string) => { const i = colOrder.indexOf(k); return i < 0 ? 1000 : i; };
    return [...columns].sort((a, b) => pos(a.key) - pos(b.key));
  }, [columns, colOrder]);
  const moveColumn = (from: string, to: string) => {
    if (from === to) return;
    const keys = orderedColumns.map((c) => c.key);
    const fi = keys.indexOf(from);
    if (fi < 0) return;
    keys.splice(fi, 1);
    const ti = keys.indexOf(to);
    keys.splice(ti < 0 ? keys.length : ti, 0, from);
    setColOrder(keys);
  };
  const visibleCols = orderedColumns.filter((c) => c.alwaysVisible || !hidden.includes(c.key));

  const getVal = (c: Column<T>, row: T): string => {
    const v = c.filterValue ? c.filterValue(row) : c.exportValue ? c.exportValue(row) : c.sortValue ? c.sortValue(row) : "";
    return v == null ? "" : String(v);
  };

  // 1) Ustun filtrlari
  const activeFilterCount = Object.entries(colFilters).filter(([, f]) => (typeof f === "string" ? f.trim() !== "" : !!(f?.from || f?.to))).length;
  const filtered = useMemo(() => {
    if (activeFilterCount === 0) return rows;
    return rows.filter((row) => columns.every((c) => {
      const f = colFilters[c.key];
      if (!f) return true;
      if (c.filterType === "date") {
        const df = f as DateFilter;
        if (!df.from && !df.to) return true;
        const d = getVal(c, row);
        if (df.from && d < df.from) return false;
        if (df.to && d > df.to) return false;
        return true;
      }
      if (c.filterType === "number") {
        const nf = f as DateFilter;
        if (!nf.from && !nf.to) return true;
        const raw = getVal(c, row);
        if (raw === "") return false;
        const n = Number(raw);
        if (nf.from !== undefined && nf.from !== "" && n < Number(nf.from)) return false;
        if (nf.to !== undefined && nf.to !== "" && n > Number(nf.to)) return false;
        return true;
      }
      const s = typeof f === "string" ? f : "";
      if (s === EMPTY_FILTER) return getVal(c, row).trim() === "";
      if (!s.trim()) return true;
      if (c.filterType === "select") return getVal(c, row) === s;
      return getVal(c, row).toLowerCase().includes(s.trim().toLowerCase());
    }));
  }, [rows, colFilters, columns, activeFilterCount]);

  // 2) Saralash
  const sorted = useMemo(() => {
    if (!sort) return filtered;
    const col = columns.find((c) => c.key === sort.key);
    if (!col?.sortValue) return filtered;
    const dir = sort.dir === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => { const av = col.sortValue!(a), bv = col.sortValue!(b); return (av < bv ? -1 : av > bv ? 1 : 0) * dir; });
  }, [filtered, sort, columns]);

  // 3) Sahifalash
  const totalPages = pageSize > 0 ? Math.max(1, Math.ceil(sorted.length / pageSize)) : 1;
  const pageRows = pageSize > 0 ? sorted.slice((page - 1) * pageSize, page * pageSize) : sorted;
  useEffect(() => { setPage(1); }, [colFilters, sort, rows]);
  useEffect(() => { if (page > totalPages) setPage(totalPages); }, [totalPages, page]);

  const sel = selection ?? new Set<Id>();
  const allSelected = sorted.length > 0 && sorted.every((r) => sel.has(getId(r)));
  const someSelected = sorted.some((r) => sel.has(getId(r)));
  const headRef = useRef<HTMLInputElement>(null);
  useEffect(() => { if (headRef.current) headRef.current.indeterminate = someSelected && !allSelected; }, [someSelected, allSelected]);

  const toggleAll = () => { if (!onSelectionChange) return; onSelectionChange(allSelected ? new Set() : new Set(sorted.map(getId))); };
  const toggleOne = (id: Id) => { if (!onSelectionChange) return; const n = new Set(sel); n.has(id) ? n.delete(id) : n.add(id); onSelectionChange(n); };
  const clearSel = () => onSelectionChange?.(new Set());
  const toggleSort = (key: string) => setSort((s) => (s?.key !== key ? { key, dir: "asc" } : s.dir === "asc" ? { key, dir: "desc" } : null));

  useHotkeys(
    {
      "j": () => setActiveIdx((i) => Math.min(i + 1, pageRows.length - 1)),
      "k": () => setActiveIdx((i) => Math.max(i - 1, 0)),
      "x": () => { const r = pageRows[activeIdx]; if (r) toggleOne(getId(r)); },
      "enter": () => { const r = pageRows[activeIdx]; if (r) onRowClick?.(r); },
      "e": () => { const r = pageRows[activeIdx]; if (r) onEditRow?.(r); },
      "escape": () => { if (sel.size) clearSel(); },
    },
    { enabled: hotkeys && pageRows.length > 0 },
  );
  useEffect(() => { if (activeIdx >= pageRows.length) setActiveIdx(pageRows.length - 1); }, [pageRows.length, activeIdx]);

  const py = density === "compact" ? "py-1.5" : "py-2.5";
  const selCount = sel.size;
  const colCount = visibleCols.length + (onSelectionChange ? 1 : 0) + (rowMenu ? 1 : 0);

  const toggleableCols = columns.filter((c) => !c.alwaysVisible);
  const allShown = toggleableCols.every((c) => !hidden.includes(c.key));
  const columnsMenu: MenuItem[] = [
    { header: "Ustunlar" },
    { id: "__all", label: allShown ? "Hammasini yashirish" : "Hammasini ko'rsatish", icon: allShown ? <CircleSlash className="w-4 h-4 text-gray-400" /> : <Eye className="w-4 h-4 text-primary-600" />, onSelect: () => setHidden(allShown ? toggleableCols.map((c) => c.key) : []) },
    { id: "__reset", label: "Standart holat", icon: <RotateCcw className="w-4 h-4 text-gray-400" />, onSelect: () => { setHidden(columns.filter((c) => c.defaultHidden).map((c) => c.key)); setColOrder([]); } },
    { separator: true },
    ...toggleableCols.map((c) => ({
      id: c.key, label: c.header,
      icon: hidden.includes(c.key) ? <span className="w-4" /> : <Check className="w-4 h-4 text-primary-600" />,
      onSelect: () => setHidden((h) => (h.includes(c.key) ? h.filter((k) => k !== c.key) : [...h, c.key])),
    })),
  ];
  const densityMenu: MenuItem[] = [
    { header: "Zichlik" },
    { id: "comfortable", label: "Qulay", icon: density === "comfortable" ? <Check className="w-4 h-4 text-primary-600" /> : <span className="w-4" />, onSelect: () => setDensity("comfortable") },
    { id: "compact", label: "Ixcham", icon: density === "compact" ? <Check className="w-4 h-4 text-primary-600" /> : <span className="w-4" />, onSelect: () => setDensity("compact") },
  ];

  const doExport = () => {
    const cols = visibleCols.map((c) => ({ key: c.key, label: c.header, value: (r: T) => (c.exportValue ? c.exportValue(r) : "") }));
    exportCsv(exportName || "export", sorted, cols);
  };

  const setFilter = (key: string, val: string | DateFilter) => setColFilters((f) => ({ ...f, [key]: val }));

  return (
    <div>
      {/* Toolbar / Selection toolbar */}
      <div className="flex items-center gap-2 mb-3 min-h-[36px]">
        {selCount > 0 ? (
          <div className="flex items-center gap-2 w-full animate-fade-in">
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary-700 bg-primary-50 border border-primary-200 rounded-lg px-3 h-9">{selCount} tanlandi</span>
            <div className="flex items-center gap-1.5 flex-1">{bulkBar?.(Array.from(sel), clearSel)}</div>
            <IconButton label="Bekor qilish (Esc)" size="sm" onClick={clearSel}><X className="w-4 h-4" /></IconButton>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-2 flex-1 min-w-0">{toolbarLeft}</div>
            {toolbarRight}
            <div className="flex items-center gap-1.5">
              {filterRow && <IconButton label="Ustun filtrlari" size="sm" active={showFilters || activeFilterCount > 0} onClick={() => setShowFilters(!showFilters)}><SlidersHorizontal className="w-4 h-4" /></IconButton>}
              <Menu align="right" items={columnsMenu} trigger={({ toggle, open }) => <IconButton label="Ustunlar" size="sm" active={open} onClick={toggle}><Columns3 className="w-4 h-4" /></IconButton>} />
              <Menu align="right" items={densityMenu} trigger={({ toggle, open }) => <IconButton label="Zichlik" size="sm" active={open} onClick={toggle}><Rows3 className="w-4 h-4" /></IconButton>} />
              {exportName && <span data-tour="dt-export" className="inline-flex"><IconButton label="CSV eksport" size="sm" onClick={doExport}><Download className="w-4 h-4" /></IconButton></span>}
            </div>
          </>
        )}
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-100 sticky top-0 z-10">
            <tr>
              {onSelectionChange && (
                <th className="w-10 px-3 py-2.5">
                  <input ref={headRef} type="checkbox" checked={allSelected} onChange={toggleAll} className="rounded border-gray-300 text-primary-600 focus:ring-primary-500/40 cursor-pointer" />
                </th>
              )}
              {visibleCols.map((c) => (
                <th
                  key={c.key}
                  draggable
                  onDragStart={(e) => { dragColRef.current = c.key; e.dataTransfer.effectAllowed = "move"; }}
                  onDragOver={(e) => { if (dragColRef.current && dragColRef.current !== c.key) { e.preventDefault(); if (dragOverCol !== c.key) setDragOverCol(c.key); } }}
                  onDragLeave={() => setDragOverCol((d) => (d === c.key ? null : d))}
                  onDrop={() => { if (dragColRef.current) moveColumn(dragColRef.current, c.key); dragColRef.current = null; setDragOverCol(null); }}
                  onDragEnd={() => { dragColRef.current = null; setDragOverCol(null); }}
                  className={cn("group/th relative px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-gray-500 cursor-grab active:cursor-grabbing select-none", alignCls[c.align ?? "left"], c.width)}
                >
                  {dragOverCol === c.key && dragColRef.current && dragColRef.current !== c.key && (
                    <span className="absolute left-0 top-1 bottom-1 w-0.5 rounded-full bg-primary-500 z-10" />
                  )}
                  <span className={cn("inline-flex items-center gap-1", c.align === "center" && "justify-center", c.align === "right" && "flex-row-reverse")}>
                    <GripVertical className="w-3 h-3 text-gray-300 opacity-0 group-hover/th:opacity-100 transition-opacity shrink-0 -ml-1" />
                    {c.sortValue ? (
                      <button onClick={() => toggleSort(c.key)} className={cn("inline-flex items-center gap-1 hover:text-gray-800", c.align === "right" && "flex-row-reverse")}>
                        {c.header}{sort?.key === c.key ? (sort.dir === "asc" ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />) : <ArrowUpDown className="w-3 h-3 opacity-40" />}
                      </button>
                    ) : c.header}
                  </span>
                </th>
              ))}
              {rowMenu && <th className="w-10" />}
            </tr>
            {/* Excel uslubidagi ustun filtr qatori */}
            {filterRow && showFilters && (
              <tr data-tour="dt-filterrow" className="bg-white border-b border-gray-100">
                {onSelectionChange && <th className="px-2 py-1.5" />}
                {visibleCols.map((c) => {
                  const isEmpty = colFilters[c.key] === EMPTY_FILTER;
                  return (
                  <th key={c.key} className="px-2 py-1.5 align-top">
                    {c.filterType === "none" ? null : c.filterDisabled ? (
                      <div className="h-7 w-full rounded border border-dashed border-gray-200 bg-gray-50/60 text-gray-300 inline-flex items-center justify-center cursor-not-allowed" title="Yuqoridagi tab tanlangani uchun bu ustun filtri o'chirilgan">
                        <Lock className="w-3.5 h-3.5" />
                      </div>
                    ) : c.filterType === "date" ? (
                      <DateFilterCell value={(colFilters[c.key] as DateFilter) || {}} onChange={(v) => setFilter(c.key, v)} />
                    ) : c.filterType === "number" ? (
                      <NumberFilterCell value={(colFilters[c.key] as DateFilter) || {}} onChange={(v) => setFilter(c.key, v)} />
                    ) : c.filterType === "select" ? (
                      <SelectFilterCell value={(colFilters[c.key] as string) || ""} options={c.filterOptions || []} onChange={(v) => setFilter(c.key, v)} />
                    ) : (
                      <div className="relative flex items-center gap-1">
                        <div className="relative flex-1 min-w-0">
                          <input
                            value={isEmpty ? "" : ((colFilters[c.key] as string) || "")}
                            disabled={isEmpty}
                            onChange={(e) => setFilter(c.key, e.target.value)}
                            placeholder={isEmpty ? "faqat bo'shlar" : "filtr…"}
                            className={cn("w-full h-7 pl-2 pr-5 rounded border text-xs font-normal normal-case tracking-normal text-gray-700 placeholder:text-gray-300 focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-400", isEmpty ? "border-primary-300 bg-primary-50/50 placeholder:text-primary-500" : "border-gray-200")}
                          />
                          {!isEmpty && (colFilters[c.key] as string) && <button onClick={() => setFilter(c.key, "")} className="absolute right-1 top-1/2 -translate-y-1/2 text-gray-300 hover:text-gray-600"><X className="w-3 h-3" /></button>}
                        </div>
                        <button title="Faqat bo'sh (qiymatsiz) qatorlar" onClick={() => setFilter(c.key, isEmpty ? "" : EMPTY_FILTER)} className={cn("w-7 h-7 shrink-0 inline-flex items-center justify-center rounded border", isEmpty ? "border-primary-400 bg-primary-600 text-white" : "border-gray-200 text-gray-400 hover:text-gray-700 hover:bg-gray-50")}><CircleSlash className="w-3.5 h-3.5" /></button>
                      </div>
                    )}
                  </th>
                  );
                })}
                {rowMenu && (
                  <th className="px-1 py-1.5 text-center">
                    {activeFilterCount > 0 && <IconButton label="Filtrlarni tozalash" size="sm" onClick={() => setColFilters({})}><ClearIcon className="w-4 h-4" /></IconButton>}
                  </th>
                )}
              </tr>
            )}
          </thead>
          <tbody>
            {loading && [...Array(8)].map((_, i) => (
              <tr key={i} className="border-b border-gray-100 animate-pulse">
                {onSelectionChange && <td className="px-3 py-3"><div className="h-4 w-4 bg-gray-100 rounded" /></td>}
                {visibleCols.map((c) => <td key={c.key} className="px-4 py-3"><div className="h-4 bg-gray-100 rounded" /></td>)}
                {rowMenu && <td />}
              </tr>
            ))}
            {!loading && rows.length === 0 && (<tr><td colSpan={colCount}>{emptyState}</td></tr>)}
            {!loading && rows.length > 0 && sorted.length === 0 && (
              <tr><td colSpan={colCount}>
                <div className="text-center py-10 text-gray-400"><Filter className="w-6 h-6 mx-auto mb-2 opacity-40" /><p className="text-sm">Filtr bo'yicha topilmadi</p><button onClick={() => setColFilters({})} className="mt-1 text-sm text-primary-600 hover:underline inline-flex items-center gap-1"><ClearIcon className="w-3.5 h-3.5" /> Filtrlarni tozalash</button></div>
              </td></tr>
            )}
            {!loading && pageRows.map((row, idx) => {
              const id = getId(row);
              const isSel = sel.has(id);
              const isActive = activeId === id || activeIdx === idx;
              return (
                <tr
                  key={id}
                  onClick={() => { setActiveIdx(idx); onRowClick?.(row); }}
                  onContextMenu={(e) => rowMenu && ctx.open(e, rowMenu(row))}
                  className={cn("border-b border-gray-100 last:border-0 cursor-pointer transition-colors", isSel ? "bg-primary-50/60" : isActive ? "bg-gray-50" : "hover:bg-gray-50", animatedTailFrom !== undefined && idx >= animatedTailFrom && "animate-slide-up")}
                >
                  {onSelectionChange && (
                    <td className="px-3" onClick={(e) => { e.stopPropagation(); toggleOne(id); }}>
                      <input type="checkbox" checked={isSel} readOnly className="rounded border-gray-300 text-primary-600 focus:ring-primary-500/40 cursor-pointer" />
                    </td>
                  )}
                  {visibleCols.map((c) => {
                    const isEditing = c.editable && editCell?.id === id && editCell.key === c.key;
                    return (
                      <td
                        key={c.key}
                        className={cn("px-4 text-gray-700", py, alignCls[c.align ?? "left"], c.editable && "cursor-text")}
                        onClick={c.editable ? (e) => { e.stopPropagation(); if (!isEditing) setEditCell({ id, key: c.key, value: c.editable!.initial(row) }); } : undefined}
                      >
                        {isEditing ? (
                          <input
                            autoFocus type={c.editable!.type ?? "text"} value={editCell!.value}
                            onClick={(e) => e.stopPropagation()} onChange={(e) => setEditCell({ id, key: c.key, value: e.target.value })}
                            onKeyDown={(e) => { if (e.key === "Enter") commitEdit(c, row); else if (e.key === "Escape") setEditCell(null); }}
                            onBlur={() => commitEdit(c, row)}
                            className={cn("w-full h-7 px-2 rounded-md border border-primary-400 bg-white text-sm outline-none focus:ring-2 focus:ring-primary-500/30", c.align === "right" && "text-right")}
                          />
                        ) : c.editable ? (
                          <span className={cn("inline-flex items-center gap-1.5 px-1.5 py-0.5 -mx-1.5 rounded-md hover:bg-primary-50 hover:ring-1 hover:ring-primary-200/70 transition-colors group/cell", c.align === "right" && "flex-row-reverse")} title="Tahrirlash uchun bosing">
                            {c.cell(row)}<Pencil className="w-3 h-3 text-primary-400 opacity-0 group-hover/cell:opacity-100 shrink-0" />
                          </span>
                        ) : (
                          c.cell(row)
                        )}
                      </td>
                    );
                  })}
                  {rowMenu && (
                    <td className={cn("px-2", py)} onClick={(e) => e.stopPropagation()}>
                      <Menu align="right" items={rowMenu(row)} trigger={({ toggle }) => (
                        <button onClick={toggle} aria-label="Amallar" className="w-7 h-7 rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700 inline-flex items-center justify-center">⋯</button>
                      )} />
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
          {!loading && sorted.length > 0 && visibleCols.some((c) => c.footer) && (
            <tfoot className="sticky bottom-0 z-[5]">
              <tr className="bg-gray-50 border-t-2 border-gray-200 font-semibold text-gray-800 shadow-[0_-1px_2px_rgba(20,20,30,0.04)]">
                {onSelectionChange && <td className="px-3 py-2.5" />}
                {visibleCols.map((c) => <td key={c.key} className={cn("px-4 py-2.5 tabular-nums", alignCls[c.align ?? "left"])}>{c.footer ? c.footer(sorted) : null}</td>)}
                {rowMenu && <td />}
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {/* Sahifalash */}
      {pageSize > 0 && !loading && sorted.length > pageSize && (
        <div className="flex items-center justify-between mt-3">
          <p className="text-xs text-gray-500 tabular-nums">{(page - 1) * pageSize + 1}–{Math.min(page * pageSize, sorted.length)} / {sorted.length}{activeFilterCount > 0 ? " (filtrlangan)" : ""}</p>
          <div className="flex items-center gap-1">
            <IconButton label="Oldingi" size="sm" disabled={page === 1} onClick={() => setPage((p) => Math.max(1, p - 1))}><ChevronLeft className="w-4 h-4" /></IconButton>
            <span className="text-xs text-gray-600 px-2 tabular-nums">{page} / {totalPages}</span>
            <IconButton label="Keyingi" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}><ChevronRight className="w-4 h-4" /></IconButton>
          </div>
        </div>
      )}
      {ctx.menu}
    </div>
  );
}

const toISODate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const fmtDMY = (iso?: string) => (iso ? iso.split("-").reverse().join(".") : "");

// Ustun uchun ikonli, qidiriladigan tanlov filtri
function SelectFilterCell({ value, options, onChange }: { value: string; options: { value: string; label: string; icon?: ReactNode; dot?: string }[]; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const sel = options.find((o) => o.value === value);
  const W = 208, H = 300;
  function openMenu() {
    const r = btnRef.current?.getBoundingClientRect();
    if (r) {
      const left = Math.min(r.left, window.innerWidth - W - 8);
      const top = r.bottom + H > window.innerHeight ? Math.max(8, r.top - H - 4) : r.bottom + 4;
      setPos({ left: Math.max(8, left), top });
    }
    setQ(""); setOpen(true);
  }
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  const shown = options.filter((o) => o.label.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <>
      <button ref={btnRef} onClick={() => (open ? setOpen(false) : openMenu())} className={cn("h-7 w-full px-2 rounded border text-[11px] font-normal normal-case tracking-normal text-left inline-flex items-center gap-1.5 truncate", value ? "border-primary-300 text-primary-700 bg-primary-50" : "border-gray-200 text-gray-400")}>
        {sel ? <>{sel.dot && <span className="w-2 h-2 rounded-full shrink-0" style={{ background: sel.dot }} />}{sel.icon}<span className="truncate">{sel.label}</span></> : <><Filter className="w-3 h-3 shrink-0" /><span className="truncate">filtr…</span></>}
      </button>
      {open && pos && createPortal(
        <>
          <div className="fixed inset-0 z-[70]" onClick={() => setOpen(false)} />
          <div style={{ position: "fixed", left: pos.left, top: pos.top, width: W }} className="z-[71] bg-white border border-gray-200 rounded-xl shadow-xl normal-case tracking-normal font-normal text-gray-700 overflow-hidden">
            <div className="p-1.5 border-b border-gray-100">
              <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Qidirish…" className="w-full h-7 px-2 rounded border border-gray-200 text-xs focus:outline-none focus:ring-2 focus:ring-primary-500/20" />
            </div>
            <div className="max-h-56 overflow-y-auto py-1">
              <button onClick={() => { onChange(""); setOpen(false); }} className={cn("w-full text-left px-2.5 py-1.5 text-xs inline-flex items-center gap-2 hover:bg-gray-50", !value && "text-primary-700 font-medium")}>
                <span className="w-2 h-2 rounded-full bg-gray-300 shrink-0" /> Barchasi{!value && <Check className="w-3.5 h-3.5 ml-auto" />}
              </button>
              {shown.map((o) => (
                <button key={o.value} onClick={() => { onChange(o.value); setOpen(false); }} className={cn("w-full text-left px-2.5 py-1.5 text-xs inline-flex items-center gap-2 hover:bg-gray-50", value === o.value && "text-primary-700 font-medium bg-primary-50/50")}>
                  {o.dot && <span className="w-2 h-2 rounded-full shrink-0" style={{ background: o.dot }} />}{o.icon}<span className="truncate">{o.label}</span>{value === o.value && <Check className="w-3.5 h-3.5 ml-auto shrink-0" />}
                </button>
              ))}
              {shown.length === 0 && <p className="px-2.5 py-2 text-xs text-gray-400 text-center">Topilmadi</p>}
            </div>
          </div>
        </>,
        document.body,
      )}
    </>
  );
}

// Raqamli oraliq filtri — dan/gacha yoki aniq qiymat
function NumberFilterCell({ value, onChange }: { value: DateFilter; onChange: (v: DateFilter) => void }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const [mode, setMode] = useState<"range" | "exact">(value.from && value.to && value.from !== value.to ? "range" : "exact");
  const active = !!(value.from || value.to);
  const label = !active ? "Filtr"
    : value.from && value.to && value.from === value.to ? value.from
    : `${value.from ? value.from : "…"} – ${value.to ? value.to : "…"}`;
  const W = 220, H = 190;
  function openMenu() {
    const r = btnRef.current?.getBoundingClientRect();
    if (r) {
      const left = Math.min(r.left, window.innerWidth - W - 8);
      const top = r.bottom + H > window.innerHeight ? Math.max(8, r.top - H - 4) : r.bottom + 4;
      setPos({ left: Math.max(8, left), top });
    }
    setOpen(true);
  }
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  return (
    <>
      <button ref={btnRef} onClick={() => (open ? setOpen(false) : openMenu())} className={cn("h-7 w-full px-2 rounded border text-[11px] font-medium normal-case tracking-normal text-left inline-flex items-center gap-1.5 truncate", active ? "border-primary-300 text-primary-700 bg-primary-50" : "border-gray-200 text-gray-500 hover:border-gray-300")}>
        <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" /><span className="truncate">{label}</span>
      </button>
      {open && pos && createPortal(
        <>
          <div className="fixed inset-0 z-[70]" onClick={() => setOpen(false)} />
          <div style={{ position: "fixed", left: pos.left, top: pos.top, width: W }} className="z-[71] bg-white border border-gray-200 rounded-xl shadow-xl p-3 space-y-2.5 normal-case tracking-normal font-normal text-gray-700">
            <div className="inline-flex w-full rounded-lg border border-gray-200 p-0.5">
              {(["exact", "range"] as const).map((m) => (
                <button key={m} onClick={() => { setMode(m); if (m === "exact" && value.from) onChange({ from: value.from, to: value.from }); }} className={cn("flex-1 h-7 rounded-md text-xs font-medium", mode === m ? "bg-primary-50 text-primary-700" : "text-gray-500 hover:text-gray-800")}>
                  {m === "range" ? "Oraliq" : "Aniq"}
                </button>
              ))}
            </div>
            {mode === "exact" ? (
              <div><label className="block text-[10px] text-gray-400 mb-0.5">Qiymat</label><input type="number" value={value.from || ""} onChange={(e) => onChange({ from: e.target.value, to: e.target.value })} className="w-full h-8 border border-gray-200 rounded-lg px-2 text-xs" /></div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <div><label className="block text-[10px] text-gray-400 mb-0.5">Dan (≥)</label><input type="number" value={value.from || ""} onChange={(e) => onChange({ ...value, from: e.target.value })} className="w-full h-8 border border-gray-200 rounded-lg px-2 text-xs" /></div>
                <div><label className="block text-[10px] text-gray-400 mb-0.5">Gacha (≤)</label><input type="number" value={value.to || ""} onChange={(e) => onChange({ ...value, to: e.target.value })} className="w-full h-8 border border-gray-200 rounded-lg px-2 text-xs" /></div>
              </div>
            )}
            <div className="flex items-center justify-end gap-1.5 pt-1.5 border-t border-gray-100">
              <button onClick={() => onChange({})} className="h-8 px-2.5 inline-flex items-center gap-1.5 rounded-lg text-xs font-medium border border-gray-200 text-gray-600 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 transition-colors"><ClearIcon className="w-3.5 h-3.5" /> Tozalash</button>
              <button onClick={() => setOpen(false)} className="h-8 px-3 inline-flex items-center gap-1.5 rounded-lg text-xs font-medium bg-primary-600 text-white hover:bg-primary-700 transition-colors"><Check className="w-3.5 h-3.5" /> Tayyor</button>
            </div>
          </div>
        </>,
        document.body,
      )}
    </>
  );
}

function DateFilterCell({ value, onChange }: { value: DateFilter; onChange: (v: DateFilter) => void }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const [mode, setMode] = useState<"range" | "exact">(value.from && value.to && value.from === value.to ? "exact" : "range");
  const active = !!(value.from || value.to);
  const label = !active ? "Sana"
    : value.from && value.to && value.from === value.to ? fmtDMY(value.from)
    : `${value.from ? fmtDMY(value.from) : "…"} – ${value.to ? fmtDMY(value.to) : "…"}`;

  const W = 264, H = 320;
  function openMenu() {
    const r = btnRef.current?.getBoundingClientRect();
    if (r) {
      const left = Math.min(r.left, window.innerWidth - W - 8);
      const top = r.bottom + H > window.innerHeight ? Math.max(8, r.top - H - 4) : r.bottom + 4;
      setPos({ left: Math.max(8, left), top });
    }
    setOpen(true);
  }
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const ago = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return toISODate(d); };
  const presets = (() => {
    const now = new Date();
    const t = toISODate(now);
    const monthStart = toISODate(new Date(now.getFullYear(), now.getMonth(), 1));
    const monthEnd = toISODate(new Date(now.getFullYear(), now.getMonth() + 1, 0));
    const prevStart = toISODate(new Date(now.getFullYear(), now.getMonth() - 1, 1));
    const prevEnd = toISODate(new Date(now.getFullYear(), now.getMonth(), 0));
    const yearStart = toISODate(new Date(now.getFullYear(), 0, 1));
    return [
      { l: "Bugun", from: t, to: t },
      { l: "Oxirgi 7 kun", from: ago(6), to: t },
      { l: "Oxirgi 30 kun", from: ago(29), to: t },
      { l: "Bu oy", from: monthStart, to: monthEnd },
      { l: "O'tgan oy", from: prevStart, to: prevEnd },
      { l: "Bu yil", from: yearStart, to: t },
    ];
  })();
  const exactPresets = [
    { l: "Bugun", d: ago(0) },
    { l: "Kecha", d: ago(1) },
    { l: "Kechadan avvalgi", d: ago(2) },
  ];

  return (
    <>
      <button ref={btnRef} onClick={() => (open ? setOpen(false) : openMenu())} className={cn("h-7 w-full px-2 rounded border text-[11px] font-medium normal-case tracking-normal text-left inline-flex items-center gap-1.5 truncate", active ? "border-primary-300 text-primary-700 bg-primary-50" : "border-gray-200 text-gray-500 hover:border-gray-300")}>
        <CalendarRange className="w-3.5 h-3.5 shrink-0" /><span className="truncate">{label}</span>
      </button>
      {open && pos && createPortal(
        <>
          <div className="fixed inset-0 z-[70]" onClick={() => setOpen(false)} />
          <div style={{ position: "fixed", left: pos.left, top: pos.top, width: W }} className="z-[71] bg-white border border-gray-200 rounded-xl shadow-xl p-3 space-y-2.5 normal-case tracking-normal font-normal text-gray-700">
            {/* Rejim */}
            <div className="inline-flex w-full rounded-lg border border-gray-200 p-0.5">
              {(["range", "exact"] as const).map((m) => (
                <button key={m} onClick={() => { setMode(m); if (m === "exact" && value.from) onChange({ from: value.from, to: value.from }); }} className={cn("flex-1 h-7 rounded-md text-xs font-medium", mode === m ? "bg-primary-50 text-primary-700" : "text-gray-500 hover:text-gray-800")}>
                  {m === "range" ? "Oraliq" : "Aniq sana"}
                </button>
              ))}
            </div>

            {/* Tez tanlov */}
            <div>
              <p className="text-[10px] text-gray-400 mb-1">Tez tanlov</p>
              <div className="flex flex-wrap gap-1">
                {mode === "range"
                  ? presets.map((pr) => {
                      const on = value.from === pr.from && value.to === pr.to;
                      return <button key={pr.l} onClick={() => { if (on) { onChange({}); } else { onChange({ from: pr.from, to: pr.to }); } }} className={cn("text-[11px] px-2 py-1 rounded-full border transition-colors", on ? "border-primary-500 bg-primary-600 text-white" : "border-gray-200 text-gray-600 hover:border-primary-300")}>{pr.l}</button>;
                    })
                  : exactPresets.map((pr) => {
                      const on = value.from === pr.d && value.to === pr.d;
                      return <button key={pr.l} onClick={() => { if (on) { onChange({}); } else { onChange({ from: pr.d, to: pr.d }); } }} className={cn("text-[11px] px-2 py-1 rounded-full border transition-colors", on ? "border-primary-500 bg-primary-600 text-white" : "border-gray-200 text-gray-600 hover:border-primary-300")}>{pr.l}</button>;
                    })}
              </div>
            </div>

            {/* Sana kiritish */}
            {mode === "exact" ? (
              <div><label className="block text-[10px] text-gray-400 mb-0.5">Sana</label><input type="date" value={value.from || ""} onChange={(e) => onChange({ from: e.target.value, to: e.target.value })} className="w-full h-8 border border-gray-200 rounded-lg px-2 text-xs" /></div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <div><label className="block text-[10px] text-gray-400 mb-0.5">Dan (≥)</label><input type="date" value={value.from || ""} onChange={(e) => onChange({ ...value, from: e.target.value })} className="w-full h-8 border border-gray-200 rounded-lg px-2 text-xs" /></div>
                <div><label className="block text-[10px] text-gray-400 mb-0.5">Gacha (≤)</label><input type="date" value={value.to || ""} onChange={(e) => onChange({ ...value, to: e.target.value })} className="w-full h-8 border border-gray-200 rounded-lg px-2 text-xs" /></div>
              </div>
            )}

            <div className="flex items-center justify-between pt-1.5 border-t border-gray-100">
              <span className="text-[11px] text-gray-400 truncate">{active ? label : "Tanlanmagan"}</span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button onClick={() => onChange({})} className="h-8 px-2.5 inline-flex items-center gap-1.5 rounded-lg text-xs font-medium border border-gray-200 text-gray-600 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 transition-colors"><ClearIcon className="w-3.5 h-3.5" /> Tozalash</button>
                <button onClick={() => setOpen(false)} className="h-8 px-3 inline-flex items-center gap-1.5 rounded-lg text-xs font-medium bg-primary-600 text-white hover:bg-primary-700 transition-colors"><Check className="w-3.5 h-3.5" /> Tayyor</button>
              </div>
            </div>
          </div>
        </>,
        document.body,
      )}
    </>
  );
}
