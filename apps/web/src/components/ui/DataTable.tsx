"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import ChevronLeftRounded from "@mui/icons-material/ChevronLeftRounded";
import ChevronRightRounded from "@mui/icons-material/ChevronRightRounded";
import CloseRounded from "@mui/icons-material/CloseRounded";
import InboxOutlined from "@mui/icons-material/InboxOutlined";
import SearchRounded from "@mui/icons-material/SearchRounded";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import Pagination from "@mui/material/Pagination";
import PaginationItem from "@mui/material/PaginationItem";
import Paper from "@mui/material/Paper";
import Skeleton from "@mui/material/Skeleton";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { color, palette, radius } from "@/theme/tokens";

export interface DataColumn {
  key: string;
  label: string;
  align?: "start" | "center" | "end";
  width?: number | string;
  nowrap?: boolean;
  /** On phones each row becomes a card; the primary column is its title (shown without a label). */
  primary?: boolean;
  /** Hide the column label on the phone card (e.g. an actions column). */
  noMobileLabel?: boolean;
}

export interface DataRow {
  id: string;
  cells: Record<string, ReactNode>;
  testId?: string;
  /** Extra `data-*` attributes on the row (for tests and styling hooks). */
  data?: Record<`data-${string}`, string>;
}

/**
 * Search:
 * - `local`: filters data already on the page; the parent filters on every keystroke.
 * - `remote`: the parent asks the server; typing is debounced, Enter searches at once.
 * - `url`: writes `?param=` (server-rendered pages); the page number resets.
 */
export type DataTableSearch =
  | { mode: "local"; value: string; onChange: (q: string) => void; placeholder: string }
  | { mode: "remote"; value: string; onSearch: (q: string) => void; placeholder: string }
  | { mode: "url"; param: string; placeholder: string };

/**
 * Pagination:
 * - `pages`: known page count; the parent changes the page.
 * - `url`: known page count; each page is a link (server-rendered pages keep every filter in the URL).
 * - `cursor`: newest-first lists without a total; previous / next, with the page number shown.
 */
export type DataTablePagination =
  | { mode: "pages"; page: number; pageCount: number; onChange: (page: number) => void }
  | { mode: "url"; page: number; pageCount: number; param?: string }
  | { mode: "cursor"; page: number; hasNext: boolean; onChange: (page: number) => void; loading?: boolean };

/** A select in the toolbar that writes `?param=` (server-rendered pages only). */
export interface DataTableUrlFilter {
  param: string;
  label: string;
  options: { value: string; label: string }[];
}

export interface DataTableProps {
  /** The table's accessible name (and the region's). */
  ariaLabel: string;
  columns: DataColumn[];
  /** null while loading. */
  rows: DataRow[] | null;
  emptyText: ReactNode;
  error?: string | null;
  search?: DataTableSearch;
  filters?: DataTableUrlFilter[];
  /** Extra controls at the end of the toolbar (buttons, a select). */
  toolbar?: ReactNode;
  /** One line under the toolbar, e.g. "120 orders" or the active search. */
  summary?: ReactNode;
  pagination?: DataTablePagination;
  /** Rows of skeleton while loading. */
  loadingRows?: number;
  testId?: string;
}

const MOBILE = "@media (max-width: 899.95px)";
const fa = (n: number) => n.toLocaleString("fa-IR");
const alignOf = (a: DataColumn["align"]) => (a === "end" ? "left" : a === "center" ? "center" : "right"); // RTL: start = right

function useUrl() {
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const params = useSearchParams();
  const href = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params?.toString() ?? "");
    for (const [k, v] of Object.entries(changes)) {
      if (v === null || v === "") next.delete(k);
      else next.set(k, v);
    }
    const qs = next.toString();
    return qs ? `${pathname}?${qs}` : pathname;
  };
  return { router, params, href };
}

function SearchBox({ search }: { search: DataTableSearch }) {
  const url = useUrl();
  const initial = search.mode === "url" ? (url.params?.get(search.param) ?? "") : search.value;
  const [draft, setDraft] = useState(initial);
  const [seen, setSeen] = useState(initial);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Keep the box in step with outside changes (a cleared search, a new URL): derived during render, not in an effect.
  if (seen !== initial) {
    setSeen(initial);
    setDraft(initial);
  }
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  const commit = (q: string) => {
    if (timer.current) clearTimeout(timer.current);
    if (search.mode === "remote") search.onSearch(q.trim());
    if (search.mode === "url") url.router.push(url.href({ [search.param]: q.trim() || null, page: null }));
  };
  const onType = (q: string) => {
    setDraft(q);
    if (search.mode === "local") return search.onChange(q);
    if (search.mode === "remote") {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => commit(q), 450);
    }
  };
  return (
    <Box
      component="form"
      role="search"
      aria-label={search.placeholder}
      onSubmit={(e) => {
        e.preventDefault();
        commit(draft);
      }}
      sx={{ flex: "1 1 260px", maxWidth: 420 }}
    >
      <TextField
        size="small"
        fullWidth
        value={draft}
        onChange={(e) => onType(e.target.value)}
        placeholder={search.placeholder}
        slotProps={{
          htmlInput: { "aria-label": search.placeholder, maxLength: 60, enterKeyHint: "search" },
          input: {
            startAdornment: (
              <InputAdornment position="start" sx={{ color: color.textMuted }}>
                <SearchRounded fontSize="small" />
              </InputAdornment>
            ),
            endAdornment: draft ? (
              <InputAdornment position="end">
                <IconButton size="small" aria-label="پاک کردن جست‌وجو" onClick={() => (search.mode === "local" ? onType("") : (setDraft(""), commit("")))}>
                  <CloseRounded fontSize="small" />
                </IconButton>
              </InputAdornment>
            ) : undefined,
          },
        }}
        sx={{ "& .MuiOutlinedInput-root": { borderRadius: `${radius.pill}px`, bgcolor: color.surfaceMuted } }}
      />
    </Box>
  );
}

/**
 * The toolbar of a server-rendered table: a plain GET form (search + native selects + "اعمال"), so it works without JavaScript and every
 * filter stays in the URL; changing filters drops the page number. "پاک کردن فیلترها" appears while any of them is set.
 */
function UrlToolbarForm({ search, filters }: { search?: Extract<DataTableSearch, { mode: "url" }>; filters: DataTableUrlFilter[] }) {
  const url = useUrl();
  const pathname = usePathname() ?? "";
  const active = [search?.param, ...filters.map((f) => f.param)].some((k) => k && url.params?.get(k));
  return (
    <Box
      component="form"
      method="get"
      action={pathname}
      role="search"
      aria-label={search?.placeholder ?? "فیلترها"}
      key={url.params?.toString()}
      sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1.5, flex: "1 1 auto" }}
    >
      {search && (
        <TextField
          size="small"
          name={search.param}
          defaultValue={url.params?.get(search.param) ?? ""}
          placeholder={search.placeholder}
          slotProps={{
            htmlInput: { "aria-label": search.placeholder, maxLength: 100, enterKeyHint: "search" },
            input: {
              startAdornment: (
                <InputAdornment position="start" sx={{ color: color.textMuted }}>
                  <SearchRounded fontSize="small" />
                </InputAdornment>
              ),
            },
          }}
          sx={{ flex: "1 1 240px", maxWidth: 400, "& .MuiOutlinedInput-root": { borderRadius: `${radius.pill}px`, bgcolor: color.surfaceMuted } }}
        />
      )}
      {filters.map((f) => (
        <TextField
          key={f.param}
          select
          size="small"
          name={f.param}
          label={f.label}
          defaultValue={url.params?.get(f.param) ?? ""}
          sx={{ minWidth: 150 }}
          slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}
        >
          {f.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </TextField>
      ))}
      <Button type="submit" variant="contained" sx={{ height: 40 }}>
        اعمال
      </Button>
      {active && (
        <Button component={Link} href={pathname} sx={{ height: 40 }}>
          پاک کردن فیلترها
        </Button>
      )}
    </Box>
  );
}

function Pager({ p }: { p: DataTablePagination }) {
  const url = useUrl();
  if (p.mode === "cursor") {
    if (p.page === 1 && !p.hasNext) return null;
    return (
      <Box component="nav" aria-label="صفحه‌بندی" sx={{ display: "flex", alignItems: "center", gap: 1 }}>
        <IconButton aria-label="صفحهٔ قبل" disabled={p.page <= 1 || p.loading} onClick={() => p.onChange(p.page - 1)} sx={{ border: `1px solid ${color.border}` }}>
          <ChevronRightRounded />
        </IconButton>
        <Typography variant="body2" sx={{ minWidth: 72, textAlign: "center", color: color.textSecondary }} aria-live="polite">
          صفحهٔ {fa(p.page)}
        </Typography>
        <IconButton aria-label="صفحهٔ بعد" disabled={!p.hasNext || p.loading} onClick={() => p.onChange(p.page + 1)} sx={{ border: `1px solid ${color.border}` }}>
          <ChevronLeftRounded />
        </IconButton>
      </Box>
    );
  }
  if (p.pageCount <= 1) return null;
  const param = p.mode === "url" ? (p.param ?? "page") : "page";
  return (
    <Box component="nav" aria-label="صفحه‌بندی">
      <Pagination
        page={p.page}
        count={p.pageCount}
        shape="rounded"
        color="primary"
        siblingCount={1}
        onChange={p.mode === "pages" ? (_, n) => p.onChange(n) : undefined}
        hidePrevButton={p.page <= 1}
        hideNextButton={p.page >= p.pageCount}
        getItemAriaLabel={(type, page) => (type === "page" ? fa(page ?? 0) : type === "next" ? "بعدی" : type === "previous" ? "قبلی" : type === "first" ? "صفحهٔ اول" : "صفحهٔ آخر")}
        renderItem={(item) =>
          p.mode === "url" && item.page !== null && item.type !== "start-ellipsis" && item.type !== "end-ellipsis" ? (
            <PaginationItem component={Link} href={url.href({ [param]: item.page === 1 ? null : String(item.page) })} {...item} page={item.page === null ? null : fa(item.page)} />
          ) : (
            <PaginationItem {...item} page={item.page === null ? null : fa(item.page)} />
          )
        }
      />
    </Box>
  );
}

/**
 * The platform's data table: a search and filter toolbar, a clean table on desktop that becomes one card per row on phones (the same
 * markup, so links, buttons and test ids exist once), loading skeletons, an empty state and pagination by page, URL or cursor.
 * Cells are ready-made nodes, so server pages can pass server-rendered content (links, forms) and client pages their own controls.
 */
export default function DataTable({ ariaLabel, columns, rows, emptyText, error, search, filters, toolbar, summary, pagination, loadingRows = 5, testId }: DataTableProps) {
  const hasToolbar = Boolean(search || filters?.length || toolbar);
  return (
    <Paper variant="outlined" component="section" aria-label={ariaLabel} data-testid={testId} sx={{ borderRadius: `${radius.lg}px`, overflow: "hidden" }}>
      {hasToolbar && (
        <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1.5, p: { xs: 1.5, md: 2 }, borderBottom: `1px solid ${color.border}` }}>
          {search?.mode === "url" || filters?.length ? (
            <UrlToolbarForm search={search?.mode === "url" ? search : undefined} filters={filters ?? []} />
          ) : (
            search && <SearchBox search={search} />
          )}
          {toolbar && <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1, marginInlineStart: { md: "auto" } }}>{toolbar}</Box>}
        </Box>
      )}
      {summary && (
        <Typography variant="body2" aria-live="polite" sx={{ px: { xs: 1.5, md: 2 }, py: 1, color: color.textSecondary, bgcolor: color.surfaceMuted, borderBottom: `1px solid ${color.border}` }}>
          {summary}
        </Typography>
      )}
      {error && (
        <Alert severity="error" sx={{ m: 2 }}>
          {error}
        </Alert>
      )}
      {rows && rows.length === 0 && !error ? (
        <Box sx={{ py: 6, px: 2, textAlign: "center", color: color.textSecondary }}>
          <Box aria-hidden sx={{ width: 56, height: 56, mx: "auto", mb: 1.5, borderRadius: "50%", display: "grid", placeItems: "center", bgcolor: color.primarySoft, color: color.primary }}>
            <InboxOutlined />
          </Box>
          <Typography component="div" data-testid="table-empty">{emptyText}</Typography>
        </Box>
      ) : (
        <TableContainer>
          <Table
            aria-label={ariaLabel}
            role="table"
            sx={{
              "& th": { bgcolor: color.surfaceMuted, color: color.textSecondary, fontWeight: 700, fontSize: 13.5, whiteSpace: "nowrap", borderBottom: `1px solid ${color.border}`, py: 1.25 },
              "& td": { borderBottom: `1px solid ${color.border}`, py: 1.5, fontSize: 14.5 },
              "& tbody tr:last-of-type td": { borderBottom: 0 },
              "& tbody tr": { transition: "background-color 120ms ease" },
              "& tbody tr:hover": { bgcolor: palette.indigo[50] + "66" },
              [MOBILE]: {
                "& thead": { display: "none" },
                "& tbody tr": { display: "grid", gap: 0.75, px: 1.5, py: 1.5, borderBottom: `1px solid ${color.border}` },
                "& tbody tr:last-of-type": { borderBottom: 0 },
                "& tbody tr:hover": { bgcolor: "transparent" },
                "& td": { display: "flex", flexDirection: "row !important", alignItems: "center", justifyContent: "space-between", gap: 1.5, border: 0, p: 0, textAlign: "start !important", whiteSpace: "normal !important" },
                "& td[data-label]::before": { content: "attr(data-label)", color: color.textMuted, fontSize: 13, fontWeight: 500, flexShrink: 0 },
                "& td[data-primary]": { fontSize: 15.5, fontWeight: 700, mb: 0.25 },
              },
            }}
          >
            <TableHead role="rowgroup">
              <TableRow role="row">
                {columns.map((c) => (
                  <TableCell key={c.key} role="columnheader" align={alignOf(c.align)} sx={{ width: c.width }}>
                    {c.label}
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody role="rowgroup">
              {rows === null
                ? Array.from({ length: loadingRows }, (_, i) => (
                    <TableRow key={`s${i}`} role="row" aria-hidden>
                      {columns.map((c) => (
                        <TableCell key={c.key} role="cell">
                          <Skeleton variant="text" width={c.primary ? "70%" : "50%"} />
                        </TableCell>
                      ))}
                    </TableRow>
                  ))
                : rows.map((r) => (
                    <TableRow key={r.id} role="row" data-testid={r.testId} {...r.data}>
                      {columns.map((c) => (
                        <TableCell
                          key={c.key}
                          role="cell"
                          align={alignOf(c.align)}
                          data-label={c.primary || c.noMobileLabel ? undefined : c.label}
                          data-primary={c.primary ? "" : undefined}
                          sx={{ whiteSpace: c.nowrap ? "nowrap" : undefined, fontWeight: c.primary ? 600 : undefined }}
                        >
                          {r.cells[c.key] ?? "—"}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
      {pagination && (
        <Box sx={{ display: "flex", justifyContent: "center", px: 2, py: 1.5, borderTop: `1px solid ${color.border}`, "&:empty": { display: "none" } }}>
          <Pager p={pagination} />
        </Box>
      )}
    </Paper>
  );
}
