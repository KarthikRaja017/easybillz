"use client";
import { forwardRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { EmptyIllustration, ErrorIllustration } from "@/components/illustrations";

const btn = cva("inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-all duration-200 hover:-translate-y-px active:translate-y-0 active:scale-[.98] disabled:opacity-50 disabled:pointer-events-none disabled:hover:translate-y-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/50", {
  variants: {
    variant: {
      primary: "bg-brand text-white hover:bg-brand-deep shadow-[0_10px_24px_-10px_rgba(109,74,255,.8)]",
      accent: "bg-accent text-white shadow-[0_10px_24px_-10px_rgba(249,115,22,.8)] hover:brightness-110",
      outline: "border border-slate-200 bg-white text-ink hover:border-brand/40 hover:text-brand dark:bg-slate-900 dark:border-slate-700 dark:text-slate-100",
      ghost: "text-muted hover:bg-brand-soft hover:text-brand dark:hover:bg-slate-800",
      danger: "bg-danger text-white hover:brightness-110",
      success: "bg-success text-white hover:brightness-110",
      soft: "bg-brand-soft text-brand hover:bg-brand/15 dark:bg-brand/20",
    },
    size: { sm: "h-9 px-3.5 text-[13px]", md: "h-11 px-5 text-sm", lg: "h-[52px] px-7 text-[15px]", icon: "h-10 w-10" },
  }, defaultVariants: { variant: "primary", size: "md" },
});
export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof btn> { loading?: boolean }
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(({ className, variant, size, loading, children, disabled, ...p }, ref) => (
  <button ref={ref} className={cn(btn({ variant, size }), className)} disabled={disabled || loading} {...p}>
    {loading && <Loader2 className="h-4 w-4 animate-spin" />}{children}
  </button>));
Button.displayName = "Button";

export const Card = ({ className, children }: { className?: string; children: ReactNode }) => (
  <div className={cn("rounded-xl2 border border-slate-200/80 bg-white shadow-card transition-shadow duration-300 dark:border-slate-800 dark:bg-slate-900", className)}>{children}</div>);

const field = "tnum w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-ink placeholder:font-normal placeholder:text-slate-400 outline-none transition hover:border-slate-300 focus:border-brand focus:ring-4 focus:ring-brand/10 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100";
export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(({ className, ...p }, ref) => <input ref={ref} className={cn(field, "h-11", className)} {...p} />);
Input.displayName = "Input";
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...p }, ref) => <textarea ref={ref} className={cn(field, "py-2.5 min-h-24", className)} {...p} />);
Textarea.displayName = "Textarea";
export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(({ className, children, ...p }, ref) => <select ref={ref} className={cn(field, "h-11 pr-8", className)} {...p}>{children}</select>);
Select.displayName = "Select";
export const Label = ({ children, className }: { children: ReactNode; className?: string }) => <label className={cn("mb-1.5 block text-[13px] font-semibold text-ink dark:text-slate-200", className)}>{children}</label>;
export const FieldError = ({ msg }: { msg?: string }) => msg ? <p className="mt-1 text-xs font-medium text-danger">{msg}</p> : null;

const tones: Record<string, string> = {
  violet: "bg-brand-soft text-brand dark:bg-brand/20", green: "bg-emerald-50 text-success dark:bg-emerald-500/15",
  amber: "bg-amber-50 text-amber-600 dark:bg-amber-500/15", red: "bg-red-50 text-danger dark:bg-red-500/15",
  blue: "bg-sky-50 text-sky-600 dark:bg-sky-500/15", orange: "bg-orange-50 text-accent dark:bg-orange-500/15",
  slate: "bg-slate-100 text-muted dark:bg-slate-800", pink: "bg-pink-50 text-pink-600 dark:bg-pink-500/15",
  teal: "bg-teal-50 text-teal-600 dark:bg-teal-500/15",
};
export function statusTone(s: string): string {
  const v = s.toLowerCase();
  if (/(paid|completed|delivered|served|active|approved|success|available|ready|received|present)/.test(v)) return "green";
  if (/(pending|preparing|processing|partial|low|warning|draft|sent|partially)/.test(v)) return "amber";
  if (/(cancel|reject|failed|overdue|absent|inactive|suspended|expired|wast)/.test(v)) return "red";
  if (/(new|confirmed|open|in_progress|cooking)/.test(v)) return "blue";
  return "slate";
}
export const Badge = ({ children, tone = "slate", className }: { children: ReactNode; tone?: string; className?: string }) => (
  <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold capitalize", tones[tone] ?? tones.slate, className)}>{children}</span>);

export const Spinner = ({ label = "Loading…" }: { label?: string }) => (
  <div className="flex flex-col items-center gap-3 py-16 text-muted"><Loader2 className="h-8 w-8 animate-spin text-brand" /><p className="text-sm font-medium">{label}</p></div>);
export const Skeleton = ({ className }: { className?: string }) => <div className={cn("animate-pulse rounded-xl bg-slate-200/70 dark:bg-slate-800", className)} />;
export const EmptyState = ({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) => (
  <div className="flex flex-col items-center px-6 py-12 text-center">
    <EmptyIllustration className="h-36 w-48" />
    <h3 className="mt-4 font-display text-lg font-bold text-ink dark:text-white">{title}</h3>
    {hint && <p className="mt-1 max-w-sm text-sm text-muted">{hint}</p>}
    {action && <div className="mt-5">{action}</div>}
  </div>);
export const ErrorState = ({ message, onRetry }: { message: string; onRetry?: () => void }) => (
  <div className="flex flex-col items-center px-6 py-12 text-center">
    <ErrorIllustration className="h-36 w-48" />
    <h3 className="mt-4 font-display text-lg font-bold text-ink dark:text-white">Something went wrong</h3>
    <p className="mt-1 max-w-md text-sm text-muted">{message}</p>
    {onRetry && <Button variant="soft" className="mt-5" onClick={onRetry}>Try again</Button>}
  </div>);
export const PageHead = ({ title, sub, action }: { title: string; sub?: string; action?: ReactNode }) => (
  <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
    <div><h1 className="font-display text-2xl font-extrabold tracking-tight text-navy dark:text-white sm:text-[28px]">{title}</h1>
    {sub && <p className="mt-1 text-sm text-muted">{sub}</p>}</div>{action}
  </div>);
export const Stat = ({ label, value, hint, icon, tone = "violet" }: { label: string; value: string; hint?: string; icon: ReactNode; tone?: string }) => (
  <Card className="p-5 hover:shadow-lift"><div className="flex items-start justify-between">
    <div><p className="text-[13px] font-semibold text-muted">{label}</p>
    <p className="tnum mt-1.5 font-display text-[26px] font-extrabold leading-none text-navy dark:text-white">{value}</p>
    {hint && <p className="mt-2 text-xs text-muted">{hint}</p>}</div>
    <span className={cn("grid h-11 w-11 place-items-center rounded-2xl", tones[tone])}>{icon}</span></div></Card>);
