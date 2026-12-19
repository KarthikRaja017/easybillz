"use client";
import { motion } from "framer-motion";
import { Printer, X } from "lucide-react";
import { Button } from "./ui";
import { SuccessIllustration } from "./illustrations";
import { asList, inr, num, pick, str, type Row } from "@/lib/utils";

export function ReceiptModal({ receipt, onClose }: { receipt: Row; onClose: () => void }) {
  const r = pick<Row>(receipt, ["receipt", "order", "data"], receipt) as Row;
  const items = asList(pick(r, ["items", "order_items", "lines"]));
  const totals = ([["Subtotal", num(r, ["subtotal"])], ["Discount", -num(r, ["discount_amount", "discount"])],
    ["CGST", num(r, ["cgst", "cgst_amount"])], ["SGST", num(r, ["sgst", "sgst_amount"])],
    ["Round-off", num(r, ["round_off", "roundoff"])]] as [string, number][]).filter(([, v]) => v !== 0);

  return (
    <motion.div className="fixed inset-0 z-50 grid place-items-end bg-ink/50 backdrop-blur-[2px] sm:place-items-center sm:p-4"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div onClick={(e) => e.stopPropagation()} initial={{ y: 48 }} animate={{ y: 0 }} exit={{ y: 48 }}
        transition={{ type: "spring", damping: 28, stiffness: 320 }}
        className="flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white shadow-pop dark:bg-slate-900 sm:rounded-3xl">
        {/* Header — pinned */}
        <div className="relative shrink-0 px-6 pt-5 text-center">
          <button onClick={onClose} aria-label="Close"
            className="absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-lg text-muted transition hover:bg-slate-100 hover:text-navy dark:hover:bg-slate-800">
            <X className="h-5 w-5" />
          </button>
          <SuccessIllustration className="mx-auto h-24 w-36 max-w-full" />
          <h3 className="mt-1 font-display text-xl font-extrabold text-navy dark:text-white">Order placed!</h3>
          <p className="mt-0.5 text-sm text-muted">Receipt is ready to print or share.</p>
        </div>

        {/* Receipt — the only scrolling part */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-5">
          <div className="print-area rounded-2xl border border-dashed border-slate-300 bg-canvas/60 p-5 font-mono text-[13px] dark:border-slate-700 dark:bg-slate-800/40">
            <p className="break-words text-center font-display text-base font-extrabold text-navy dark:text-white">
              {str(pick<Row>(r, ["branch"], {}), ["name"], str(pick<Row>(r, ["organization"], {}), ["name"], str(r, ["branch_name", "restaurant_name", "org_name"], "EasyBillz")))}
            </p>
            <p className="mt-1 break-all text-center text-muted">{str(r, ["order_number", "invoice_number", "id"], "")}</p>
            <div className="my-3 border-t border-dashed border-slate-300 dark:border-slate-700" />
            {items.length === 0
              ? <p className="py-2 text-center text-muted">Item details on the order.</p>
              : items.map((it, i) => (
                  <div key={i} className="flex items-start justify-between gap-3 py-1">
                    <span className="min-w-0 break-words">
                      <span className="tabular-nums">{num(it, ["quantity", "qty"], 1)} ×</span> {str(it, ["product_name", "name", "item_name"])}
                    </span>
                    <span className="shrink-0 tabular-nums">
                      {inr(num(it, ["line_total", "total", "amount"], num(it, ["unit_price", "price"]) * num(it, ["quantity", "qty"], 1)))}
                    </span>
                  </div>
                ))}
            <div className="my-3 border-t border-dashed border-slate-300 dark:border-slate-700" />
            {totals.map(([l, v]) => (
              <div key={l} className="flex justify-between gap-3 py-0.5">
                <span>{l}</span><span className="tabular-nums">{inr(v)}</span>
              </div>
            ))}
            <div className="mt-2 flex justify-between gap-3 border-t border-slate-300 pt-2 text-base font-extrabold text-navy dark:border-slate-700 dark:text-white">
              <span>TOTAL</span>
              <span className="tabular-nums">{inr(num(r, ["total", "grand_total", "total_amount"]))}</span>
            </div>
            <p className="mt-3 text-center text-muted">Thank you! Please visit again.</p>
          </div>
        </div>

        {/* Actions — pinned */}
        <div className="no-print flex shrink-0 gap-3 border-t border-slate-100 px-6 py-4 dark:border-slate-800">
          <Button className="flex-1" variant="outline" onClick={() => window.print()}>
            <Printer className="h-4 w-4" /> Print receipt
          </Button>
          <Button className="flex-1" onClick={onClose}>New bill</Button>
        </div>
      </motion.div>
    </motion.div>
  );
}
