import { useEffect, type ButtonHTMLAttributes, type InputHTMLAttributes, type PropsWithChildren, type ReactNode } from "react";

let dialogScrollLocks = 0;
let previousBodyOverflow = "";
let previousRootOverflow = "";

function lockDialogScroll(): () => void {
  if (dialogScrollLocks === 0) {
    previousBodyOverflow = document.body.style.overflow;
    previousRootOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
  }
  dialogScrollLocks += 1;
  return () => {
    dialogScrollLocks = Math.max(0, dialogScrollLocks - 1);
    if (dialogScrollLocks === 0) {
      document.body.style.overflow = previousBodyOverflow;
      document.documentElement.style.overflow = previousRootOverflow;
    }
  };
}

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

const buttonStyles: Record<ButtonVariant, string> = {
  primary:
    "bg-[var(--navy-700)] text-white hover:bg-[var(--navy-800)] focus-visible:ring-[var(--navy-500)]",
  secondary:
    "border border-[var(--border)] bg-white text-[var(--navy-900)] hover:bg-[var(--navy-100)] focus-visible:ring-[var(--navy-500)]",
  ghost:
    "bg-transparent text-[var(--navy-900)] hover:bg-[var(--navy-100)] focus-visible:ring-[var(--navy-500)]",
  danger:
    "bg-[var(--danger)] text-white hover:opacity-90 focus-visible:ring-[var(--danger)]",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
}

export function Button({ className = "", type = "button", variant = "primary", ...props }: ButtonProps) {
  return (
    <button
      className={`interactive-control type-body inline-flex min-h-9 items-center justify-center gap-2 rounded-[var(--radius-control)] px-3 py-1.5 font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${buttonStyles[variant]} ${className}`}
      type={type}
      {...props}
    />
  );
}

export function Card({ children, className = "" }: PropsWithChildren<{ className?: string }>) {
  return (
    <section className={`ui-card rounded-[var(--radius-surface)] border border-[var(--border)] bg-white ${className}`}>{children}</section>
  );
}

export function CardHeader({
  action,
  description,
  title,
}: {
  action?: ReactNode;
  description?: string;
  title: string;
}) {
  return (
    <div className="flex min-h-12 flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] px-4 py-2.5">
      <div>
        <h2 className="type-section-title text-[var(--navy-900)]">{title}</h2>
        {description ? <p className="type-body mt-1 text-[var(--muted)]">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

type StatusTone = "neutral" | "info" | "success" | "warning" | "danger";

const statusStyles: Record<StatusTone, string> = {
  danger: "bg-red-50 text-[var(--danger)] ring-red-100",
  info: "bg-[var(--navy-100)] text-[var(--navy-800)] ring-[var(--border)]",
  neutral: "bg-[var(--canvas)] text-[var(--muted)] ring-[var(--border)]",
  success: "bg-emerald-50 text-[var(--success)] ring-emerald-100",
  warning: "bg-amber-50 text-[var(--warning)] ring-amber-100",
};

export function StatusBadge({ label, tone = "neutral" }: { label: string; tone?: StatusTone }) {
  return (
    <span className={`type-caption inline-flex rounded-full px-2 py-0.5 font-medium ring-1 ring-inset ${statusStyles[tone]}`}>
      {label.replaceAll("_", " ")}
    </span>
  );
}

export interface Column<T> {
  header: string;
  key: string;
  render: (row: T) => ReactNode;
}

export function DataTable<T>({
  caption,
  columns,
  getRowClassName,
  getRowId,
  getRowKey,
  getRowLabel,
  onRowClick,
  rows,
}: {
  caption: string;
  columns: ReadonlyArray<Column<T>>;
  getRowClassName?: (row: T) => string;
  getRowId?: (row: T) => string;
  getRowKey: (row: T) => string;
  getRowLabel?: (row: T) => string;
  onRowClick?: (row: T) => void;
  rows: ReadonlyArray<T>;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="type-body compact-table w-full min-w-[720px] border-collapse text-left">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="type-overline border-b border-[var(--border)] bg-[var(--canvas)] text-[var(--muted)]">
            {columns.map((column) => (
              <th className="px-3 py-2" key={column.key} scope="col">
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              aria-label={onRowClick ? getRowLabel?.(row) : undefined}
              className={`border-b border-[var(--border)] last:border-0 hover:bg-[var(--canvas)] ${onRowClick ? "cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--navy-500)]" : ""} ${getRowClassName?.(row) ?? ""}`}
              id={getRowId?.(row)}
              key={getRowKey(row)}
              onClick={onRowClick ? (event) => { if (!(event.target as HTMLElement).closest("button,a,input,select,textarea")) onRowClick(row); } : undefined}
              onKeyDown={onRowClick ? (event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onRowClick(row); } } : undefined}
              tabIndex={onRowClick ? 0 : undefined}
            >
              {columns.map((column) => (
                <td className="px-3 py-2 align-middle text-[var(--ink)]" key={column.key}>
                  {column.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function EmptyState({ description, title }: { description: string; title: string }) {
  return (
    <div className="px-4 py-8 text-center">
      <p className="type-section-title text-[var(--navy-900)]">{title}</p>
      <p className="type-body mx-auto mt-1 max-w-md text-[var(--muted)]">{description}</p>
    </div>
  );
}

export function Pagination({
  canNext,
  canPrevious,
  onNext,
  onPrevious,
    page,
}: {
  canNext: boolean;
  canPrevious: boolean;
  onNext: () => void;
  onPrevious: () => void;
    page: number;
}) {
  return (
    <nav aria-label="Table pagination" className="flex items-center justify-between gap-3 border-t border-[var(--border)] px-4 py-3">
        <p aria-live="polite" className="type-caption text-[var(--muted)]">Page {page}</p>
      <div className="flex gap-2">
        <Button disabled={!canPrevious} onClick={onPrevious} variant="secondary">Previous</Button>
          <span aria-current="page" className="grid min-w-9 place-items-center rounded-[var(--radius-control)] bg-[var(--navy-700)] px-2 type-label text-white">{page}</span>
        <Button disabled={!canNext} onClick={onNext} variant="secondary">Next</Button>
      </div>
    </nav>
  );
}

export function IconButton({ label, children, className = "", ...props }: PropsWithChildren<ButtonHTMLAttributes<HTMLButtonElement> & { label: string }>) {
  return (
    <button
      aria-label={label}
      className={`interactive-control inline-flex size-9 items-center justify-center rounded-[var(--radius-control)] border border-[var(--border)] bg-[var(--surface-strong)] text-[var(--navy-900)] hover:bg-[var(--navy-100)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--navy-500)] ${className}`}
      type="button"
      {...props}
    >
      {children}
    </button>
  );
}

interface CalendarInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
  label: string;
}

function CalendarInput({ className = "", id, label, ...props }: CalendarInputProps & { type: "date" | "month" }) {
  const inputId = id ?? props.name;
  if (!inputId) throw new Error("DatePicker and MonthPicker require an id or name");

  return (
    <label className="outlined-field block" htmlFor={inputId}>
      <span className="outlined-field-label type-label text-[var(--navy-900)]">{label}</span>
      <input
        className={`field-control interactive-control type-body min-h-10 w-full rounded-[var(--radius-control)] border border-[var(--border)] bg-transparent px-3 pb-1.5 pt-2 text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--navy-500)] ${className}`}
        id={inputId}
        {...props}
      />
    </label>
  );
}

export function DatePicker(props: CalendarInputProps) {
  return <CalendarInput {...props} type="date" />;
}

export function MonthPicker(props: CalendarInputProps) {
  return <CalendarInput {...props} type="month" />;
}

export function FileUpload({ accept, disabled, label = "Attach file", onSelect }: {
  accept: string;
  disabled?: boolean;
  label?: string;
  onSelect: (file: File) => void;
}) {
  return <label className={`interactive-control type-body inline-flex min-h-9 items-center justify-center rounded-[var(--radius-control)] border border-[var(--border)] bg-[var(--surface-strong)] px-3 py-1.5 font-medium text-[var(--navy-900)] hover:bg-[var(--navy-100)] ${disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer"}`}>
    {label}
    <input accept={accept} className="sr-only" disabled={disabled} onChange={(event)=>{const file=event.currentTarget.files?.[0];if(file)onSelect(file);event.currentTarget.value="";}} type="file"/>
  </label>;
}

export function Dialog({ children, footer, onClose, open, title }: {
  children: ReactNode;
  footer?: ReactNode;
  onClose: () => void;
  open: boolean;
  title: string;
}) {
  useEffect(() => open ? lockDialogScroll() : undefined, [open]);
  if (!open) return null;
  return <div className="dialog-backdrop fixed inset-0 z-50 grid place-items-center bg-[var(--navy-950)]/65 p-4 backdrop-blur-sm" onMouseDown={(event)=>{if(event.target===event.currentTarget)onClose();}}>
    <section aria-labelledby="shared-dialog-title" aria-modal="true" className="dialog-surface flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-[var(--radius-surface)] border border-[var(--border)] bg-white shadow-[var(--shadow-elevated)]" role="dialog">
      <header className="flex items-center justify-between gap-4 border-b border-[var(--border)] px-4 py-3">
        <h2 className="type-section-title text-[var(--navy-900)]" id="shared-dialog-title">{title}</h2>
        <Button aria-label="Close dialog" onClick={onClose} variant="ghost">Close</Button>
      </header>
      <div className="min-h-0 flex-1 overflow-auto p-4">{children}</div>
      {footer ? <footer className="flex flex-wrap justify-end gap-2 border-t border-[var(--border)] px-4 py-3">{footer}</footer> : null}
    </section>
  </div>;
}

export function SearchField({ label = "Search", onChange, placeholder = "Search…", value }: {
  label?: string;
  onChange: (value: string) => void;
  placeholder?: string;
  value: string;
}) {
  return <div className="relative block min-w-0 w-full flex-1" role="search">
    <svg aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--muted)]" fill="none" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2"/><path d="m20 20-4-4" stroke="currentColor" strokeLinecap="round" strokeWidth="2"/></svg>
    <input aria-label={label} className="interactive-control type-body min-h-9 w-full rounded-[var(--radius-control)] border border-[var(--border)] bg-transparent py-1.5 pl-9 pr-9 text-[var(--ink)] outline-none placeholder:text-[var(--muted)] focus:border-[var(--navy-500)] focus:ring-1 focus:ring-[var(--navy-500)]" onChange={(event)=>onChange(event.target.value)} placeholder={placeholder} type="search" value={value}/>
    {value ? <button aria-label="Clear search" className="absolute right-2 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-md text-[var(--muted)] hover:bg-[var(--navy-100)] hover:text-[var(--navy-900)]" onClick={()=>onChange("")} type="button"><svg aria-hidden="true" className="size-3.5" fill="none" viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18" stroke="currentColor" strokeLinecap="round" strokeWidth="2"/></svg></button> : null}
  </div>;
}

