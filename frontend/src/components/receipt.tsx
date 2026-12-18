"use client";
import { motion } from "framer-motion";
import { Printer } from "lucide-react";
import { Button } from "./ui";
import { SuccessIllustration } from "./illustrations";
import { asList, inr, num, pick, str, type Row } from "@/lib/utils";
export function ReceiptModal({ receipt, onClose }: { receipt: Row; onClose: () => void }) {
  const r = (pick<Row>(receipt, ["receipt", "order", "data"], receipt)) as Row;
  const items = asList(pick(r, ["items", "order_items", "lines"]));
  return <motion.div className="fixed inset-0 z-50 grid place-items-center bg-ink/50 p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
    <motion.div onClick={(e) => e.stopPropagation()} initial={{ scale: 0.95 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }}
      className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-6 dark:bg-slate-900">
      <SuccessIllustration className="mx-auto h-28 w-40" />
      <h3 className="text-center font-display text-xl font-extrabold">Order placed!</h3>
      <div className="print-area mt-5 rounded-2xl border border-dashed border-slate-300 p-5 font-mono text-[13px] dark:border-slate-700">
        <p className="text-center font-display text-base font-extrabold">{str(pick<Row>(r, ["branch"], {}), ["name"], str(pick<Row>(r, ["organization"], {}), ["name"], str(r, ["branch_name", "restaurant_name", "org_name"], "EasyBillz")))}</p>
        <p className="mt-1 text-center text-muted">{str(r, ["order_number", "invoice_number", "id"], "")}</p>
        <div className="my-3 border-t border-dashed border-slate-300 dark:border-slate-700" />
        {items.map((it, i) => <div key={i} className="flex justify-between gap-3 py-1">
          <span>{num(it, ["quantity", "qty"], 1)} × {str(it, ["product_name", "name", "item_name"])}</span>
          <span>{inr(num(it, ["line_total", "total", "amount"], num(it, ["unit_price", "price"]) * num(it, ["quantity", "qty"], 1)))}</span></div>)}
        <div className="my-3 border-t border-dashed border-slate-300 dark:border-slate-700" />
        {[["Subtotal", num(r, ["subtotal"])], ["Discount", -num(r, ["discount_amount", "discount"])],
          ["CGST", num(r, ["cgst", "cgst_amount"])], ["SGST", num(r, ["sgst", "sgst_amount"])],
          ["Round-off", num(r, ["round_off", "roundoff"])]].filter(([, v]) => v !== 0).map(([l, v]) => (
          <div key={l as string} className="flex justify-between py-0.5"><span>{l}</span><span>{inr(v)}</span></div>))}
        <div className="mt-2 flex justify-between border-t border-slate-300 pt-2 text-base font-extrabold dark:border-slate-700">
          <span>TOTAL</span><span>{inr(num(r, ["total", "grand_total", "total_amount"]))}</span></div>
        <p className="mt-3 text-center text-muted">Thank you! Please visit again.</p>
      </div>
      <div className="no-print mt-5 flex gap-3">
        <Button className="flex-1" variant="outline" onClick={() => window.print()}><Printer className="h-4 w-4" /> Print receipt</Button>
        <Button className="flex-1" onClick={onClose}>New bill</Button>
      </div>
    </motion.div></motion.div>;
}
