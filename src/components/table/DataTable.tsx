import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type PaginationState,
  type SortingState,
  type VisibilityState,
} from "@tanstack/react-table";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Columns3,
  Filter,
  Pencil,
  Search,
  Settings2,
  Trash2,
  X,
} from "lucide-react";
import type { ColumnMeta, RowRecord } from "@/types/dataset";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";

interface DataTableProps {
  columns: ColumnMeta[];
  rows: RowRecord[];
  onEditRow: (row: RowRecord, displayIndex: number) => void;
  onDeleteRow: (row: RowRecord) => void;
  onManageColumns: () => void;
}

export function DataTable({
  columns,
  rows,
  onEditRow,
  onDeleteRow,
  onManageColumns,
}: DataTableProps) {
  // Pending (typing) state — never triggers filtering on its own
  const [searchText, setSearchText] = useState("");
  const [selectedColumnIds, setSelectedColumnIds] = useState<Set<string>>(() => new Set());
  // Committed search — only updated when "Ara" is pressed or Enter is hit in the input
  const [appliedSearch, setAppliedSearch] = useState<{ query: string; columnIds: string[] }>({
    query: "",
    columnIds: [],
  });
  const [sorting, setSorting] = useState<SortingState>([]);
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 50,
  });
  const [showColumnsMenu, setShowColumnsMenu] = useState(false);
  const [showScopeMenu, setShowScopeMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const scopeRef = useRef<HTMLDivElement | null>(null);

  // Reset table state when a brand-new column schema is loaded
  const schemaSignature = useMemo(
    () => columns.map((c) => `${c.id}:${c.label}`).join("|"),
    [columns]
  );

  useEffect(() => {
    setColumnVisibility({});
    setSorting([]);
    setSearchText("");
    setSelectedColumnIds(new Set());
    setAppliedSearch({ query: "", columnIds: [] });
    setPagination((prev) => ({ ...prev, pageIndex: 0 }));
  }, [schemaSignature]);

  // Close the dropdown menus on outside click
  useEffect(() => {
    if (!showColumnsMenu && !showScopeMenu) return;
    const handleClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setShowColumnsMenu(false);
      }
      if (scopeRef.current && !scopeRef.current.contains(e.target as Node)) {
        setShowScopeMenu(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [showColumnsMenu, showScopeMenu]);

  const tableColumns = useMemo<ColumnDef<RowRecord>[]>(() => {
    return columns.map((col) => ({
      id: col.id,
      accessorFn: (row) => row[col.id] ?? "",
      header: col.label,
      cell: (info) => {
        const raw = String(info.getValue() ?? "");
        if (!raw) {
          return <span className="text-slate-300 dark:text-slate-600">—</span>;
        }
        const singleLine = raw.replace(/\r?\n/g, " ↵ ");
        return (
          <span className="block max-w-[260px] truncate" title={raw}>
            {singleLine}
          </span>
        );
      },
      sortingFn: (rowA, rowB, columnId) => {
        const a = String(rowA.getValue(columnId) ?? "");
        const b = String(rowB.getValue(columnId) ?? "");
        return a.localeCompare(b, "tr", { numeric: true, sensitivity: "base" });
      },
    }));
  }, [columns]);

  // The filter runs only when the committed search changes (on "Ara"/Enter), never per keystroke
  const filteredRows = useMemo(() => {
    const needle = appliedSearch.query.trim().toLocaleLowerCase("tr");
    if (!needle) return rows;
    const scope =
      appliedSearch.columnIds.length > 0 ? appliedSearch.columnIds : columns.map((c) => c.id);
    return rows.filter((row) => {
      for (const id of scope) {
        const value = row[id];
        if (value && value.toLocaleLowerCase("tr").includes(needle)) return true;
      }
      return false;
    });
  }, [rows, columns, appliedSearch]);

  // Belirtilen sorguyu anında uygular (Enter/buton veya toplu giriş için ortak yol)
  const commitSearch = useCallback(
    (query: string) => {
      setAppliedSearch({ query, columnIds: [...selectedColumnIds] });
      setPagination((prev) => ({ ...prev, pageIndex: 0 }));
    },
    [selectedColumnIds]
  );

  const runSearch = useCallback(() => {
    commitSearch(searchText);
  }, [commitSearch, searchText]);

  const clearSearch = useCallback(() => {
    setSearchText("");
    setSelectedColumnIds(new Set());
    setAppliedSearch({ query: "", columnIds: [] });
    setPagination((prev) => ({ ...prev, pageIndex: 0 }));
  }, []);

  // "Tümü" behaves as "no explicit scope" — selecting it clears any specific column picks
  const selectAllColumns = () => setSelectedColumnIds(new Set());

  const toggleColumnScope = (id: string) => {
    setSelectedColumnIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const table = useReactTable({
    data: filteredRows,
    columns: tableColumns,
    state: {
      sorting,
      columnVisibility,
      pagination,
    },
    onSortingChange: setSorting,
    onColumnVisibilityChange: setColumnVisibility,
    onPaginationChange: setPagination,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  const filteredCount = filteredRows.length;
  const pageCount = table.getPageCount();
  const visibleColumnsCount = table.getVisibleLeafColumns().length;
  const hiddenColumnsCount = columns.length - visibleColumnsCount;

  const startRow = filteredCount === 0 ? 0 : pagination.pageIndex * pagination.pageSize + 1;
  const endRow = Math.min((pagination.pageIndex + 1) * pagination.pageSize, filteredCount);

  return (
    <div className="flex min-h-0 flex-1 flex-col p-4 sm:p-5">
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <div className="flex min-w-[260px] flex-1 flex-wrap items-center gap-2">
            {/* Search scope (multi-column) selector */}
            <div className="relative" ref={scopeRef}>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowScopeMenu((v) => !v)}
                title="Aramanın yapılacağı sütunları seçin"
              >
                <Filter className="h-3.5 w-3.5" />
                {selectedColumnIds.size === 0
                  ? "Tüm Sütunlar"
                  : `${selectedColumnIds.size} sütun`}
                <ChevronDown className="h-3 w-3" />
              </Button>

              {showScopeMenu && (
                <div className="absolute left-0 top-10 z-30 w-64 rounded-xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                  <div className="border-b border-slate-100 px-2 pb-2 pt-1 dark:border-slate-800">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Arama Kapsamı
                    </span>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      Birden fazla sütun seçilebilir.
                    </p>
                  </div>
                  <div className="mt-1 max-h-64 space-y-0.5 overflow-y-auto pr-1">
                    <label className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800">
                      <input
                        type="checkbox"
                        checked={selectedColumnIds.size === 0}
                        onChange={selectAllColumns}
                        className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 dark:border-slate-600 dark:bg-slate-800"
                      />
                      <span>Tümü (tüm sütunlar)</span>
                    </label>
                    <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                    {columns.map((col) => (
                      <label
                        key={col.id}
                        className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-xs text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        <input
                          type="checkbox"
                          checked={selectedColumnIds.has(col.id)}
                          onChange={() => toggleColumnScope(col.id)}
                          className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 dark:border-slate-600 dark:bg-slate-800"
                        />
                        <span className="truncate">{col.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Search input — commits only on Enter or the "Ara" button, not on every keystroke */}
            <div className="relative w-full max-w-sm flex-1 min-w-[200px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
              <input
                type="text"
                value={searchText}
                onChange={(e) => {
                  const value = e.target.value;

                  // Kutu elle tamamen boşaltılırsa, aktif filtreyi otomatik sıfırla
                  if (value === "") {
                    setSearchText("");
                    if (appliedSearch.query !== "") {
                      setAppliedSearch({ query: "", columnIds: [] });
                      setPagination((prev) => ({ ...prev, pageIndex: 0 }));
                    }
                    return;
                  }

                  // Tek seferde 1'den fazla karakter girildiyse (paste / barkod okuyucu)
                  // tek tek yazım beklemeden otomatik ara
                  const insertedLength = value.length - searchText.length;
                  setSearchText(value);
                  if (insertedLength > 1) {
                    commitSearch(value);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    runSearch();
                  }
                }}
                placeholder="Aramak için yazın, Enter'a basın..."
                className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50/60 pl-9 pr-8 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-800"
              />
              {searchText && (
                <button
                  type="button"
                  onClick={clearSearch}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded p-0.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:text-slate-500 dark:hover:bg-slate-700 dark:hover:text-slate-200"
                  aria-label="Aramayı temizle"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <Button variant="primary" size="sm" onClick={runSearch}>
              <Search className="h-3.5 w-3.5" />
              Ara
            </Button>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden text-xs text-slate-500 lg:inline dark:text-slate-400">
              Düzenlemek için satıra çift tıklayın
            </span>

            <Button variant="outline" size="sm" onClick={onManageColumns}>
              <Settings2 className="h-3.5 w-3.5" />
              Sütunları Yönet
            </Button>

            {/* Column Visibility Menu */}
            <div className="relative" ref={menuRef}>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowColumnsMenu((v) => !v)}
              >
                <Columns3 className="h-3.5 w-3.5" />
                Sütunlar
                {hiddenColumnsCount > 0 && (
                  <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                    -{hiddenColumnsCount}
                  </span>
                )}
              </Button>

              {showColumnsMenu && (
                <div className="absolute right-0 top-10 z-30 w-64 rounded-xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                  <div className="flex items-center justify-between border-b border-slate-100 px-2 pb-2 pt-1 dark:border-slate-800">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Görünür Sütunlar
                    </span>
                    <button
                      type="button"
                      onClick={() => table.toggleAllColumnsVisible(true)}
                      className="cursor-pointer text-[11px] font-medium text-blue-600 hover:underline dark:text-blue-400"
                    >
                      Tümünü Göster
                    </button>
                  </div>
                  <div className="mt-1 max-h-64 space-y-0.5 overflow-y-auto pr-1">
                    {table.getAllLeafColumns().map((column) => {
                      const meta = columns.find((c) => c.id === column.id);
                      return (
                        <label
                          key={column.id}
                          className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-xs text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                          <input
                            type="checkbox"
                            checked={column.getIsVisible()}
                            onChange={column.getToggleVisibilityHandler()}
                            className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 dark:border-slate-600 dark:bg-slate-800"
                          />
                          <span className="truncate">{meta?.label ?? column.id}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Scrollable Grid */}
        <div className="min-h-0 flex-1 overflow-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="sticky top-0 z-10 bg-slate-50/95 backdrop-blur-xs dark:bg-slate-800/95">
              {table.getHeaderGroups().map((headerGroup) => (
                <tr
                  key={headerGroup.id}
                  className="border-b border-slate-200 dark:border-slate-700"
                >
                  <th className="sticky left-0 z-20 w-12 border-r border-slate-200/70 bg-slate-50 px-3 py-2.5 text-center font-semibold text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                    #
                  </th>
                  {headerGroup.headers.map((header) => {
                    const sorted = header.column.getIsSorted();
                    return (
                      <th
                        key={header.id}
                        className="whitespace-nowrap border-r border-slate-100 px-3.5 py-2.5 font-semibold text-slate-700 last:border-r-0 dark:border-slate-800 dark:text-slate-300"
                      >
                        <button
                          type="button"
                          onClick={header.column.getToggleSortingHandler()}
                          className="inline-flex cursor-pointer items-center gap-1.5 text-left transition-colors hover:text-blue-700 dark:hover:text-blue-400"
                        >
                          <span>
                            {flexRender(header.column.columnDef.header, header.getContext())}
                          </span>
                          {sorted === "asc" ? (
                            <ArrowUp className="h-3 w-3 text-blue-600 dark:text-blue-400" />
                          ) : sorted === "desc" ? (
                            <ArrowDown className="h-3 w-3 text-blue-600 dark:text-blue-400" />
                          ) : (
                            <ArrowUpDown className="h-3 w-3 text-slate-300 dark:text-slate-600" />
                          )}
                        </button>
                      </th>
                    );
                  })}
                  <th className="sticky right-0 z-20 w-20 border-l border-slate-200/70 bg-slate-50 px-2.5 py-2.5 text-center font-semibold text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                    İşlem
                  </th>
                </tr>
              ))}
            </thead>

            <tbody className="divide-y divide-slate-100 bg-white dark:divide-slate-800 dark:bg-slate-900">
              {table.getRowModel().rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={visibleColumnsCount + 2}
                    className="px-6 py-16 text-center text-sm text-slate-500 dark:text-slate-400"
                  >
                    {appliedSearch.query
                      ? `"${appliedSearch.query}" aramasıyla eşleşen satır bulunamadı.`
                      : "Bu tabloda henüz gösterilecek satır yok."}
                  </td>
                </tr>
              ) : (
                table.getRowModel().rows.map((row, idx) => {
                  const absoluteNumber = pagination.pageIndex * pagination.pageSize + idx + 1;
                  return (
                    <tr
                      key={row.original.__id}
                      onDoubleClick={() => onEditRow(row.original, absoluteNumber)}
                      className="group cursor-default transition-colors hover:bg-blue-50/45 dark:hover:bg-blue-950/30"
                    >
                      <td className="sticky left-0 border-r border-slate-100 bg-white px-3 py-2 text-center font-mono text-[11px] text-slate-400 group-hover:bg-blue-50/60 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-500 dark:group-hover:bg-blue-950/40">
                        {absoluteNumber}
                      </td>
                      {row.getVisibleCells().map((cell) => (
                        <td
                          key={cell.id}
                          className="whitespace-nowrap border-r border-slate-50 px-3.5 py-2 text-slate-700 dark:border-slate-800 dark:text-slate-300"
                        >
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </td>
                      ))}
                      <td className="sticky right-0 border-l border-slate-100 bg-white px-2 py-1.5 group-hover:bg-blue-50/60 dark:border-slate-800 dark:bg-slate-900 dark:group-hover:bg-blue-950/40">
                        <div className="flex items-center justify-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => onEditRow(row.original, absoluteNumber)}
                            title="Düzenle"
                            className={cn(
                              "cursor-pointer rounded-md p-1.5 text-slate-500 transition-colors hover:bg-blue-100 hover:text-blue-700 dark:text-slate-400 dark:hover:bg-blue-900/50 dark:hover:text-blue-300"
                            )}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteRow(row.original)}
                            title="Sil"
                            className="cursor-pointer rounded-md p-1.5 text-slate-400 transition-colors hover:bg-red-100 hover:text-red-700 dark:text-slate-500 dark:hover:bg-red-900/50 dark:hover:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/70 px-4 py-2.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
          <div className="flex items-center gap-3">
            <span>
              <strong className="font-semibold text-slate-800 dark:text-slate-200">
                {startRow}-{endRow}
              </strong>{" "}
              / <strong className="font-semibold text-slate-800 dark:text-slate-200">{filteredCount}</strong> satır
              {filteredCount !== rows.length && (
                <span className="ml-1 text-slate-400 dark:text-slate-500">(toplam {rows.length})</span>
              )}
            </span>

            <select
              value={pagination.pageSize}
              onChange={(e) =>
                setPagination({ pageIndex: 0, pageSize: Number(e.target.value) })
              }
              className="h-7 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-700 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            >
              {[25, 50, 100, 250].map((size) => (
                <option key={size} value={size}>
                  {size} satır / sayfa
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="mr-1 text-slate-500 dark:text-slate-400">
              Sayfa{" "}
              <strong className="font-semibold text-slate-800 dark:text-slate-200">
                {pageCount === 0 ? 0 : pagination.pageIndex + 1}
              </strong>{" "}
              / {pageCount}
            </span>

            <Button
              variant="outline"
              size="icon"
              className="h-7 w-7"
              disabled={!table.getCanPreviousPage()}
              onClick={() => table.setPageIndex(0)}
              aria-label="İlk sayfa"
            >
              <ChevronsLeft className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="outline"
              size="icon"
              className="h-7 w-7"
              disabled={!table.getCanPreviousPage()}
              onClick={() => table.previousPage()}
              aria-label="Önceki sayfa"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="outline"
              size="icon"
              className="h-7 w-7"
              disabled={!table.getCanNextPage()}
              onClick={() => table.nextPage()}
              aria-label="Sonraki sayfa"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="outline"
              size="icon"
              className="h-7 w-7"
              disabled={!table.getCanNextPage()}
              onClick={() => table.setPageIndex(Math.max(0, pageCount - 1))}
              aria-label="Son sayfa"
            >
              <ChevronsRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
