"use client";
import Link from "next/link"; import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { ArrowLeft, MailCheck } from "lucide-react";
import AuthShell from "@/components/auth-shell";
import { Button, Input, Label } from "@/components/ui";
import { Notice } from "@/components/crud";
import { SuccessIllustration } from "@/components/illustrations";
import { api } from "@/lib/api";
function Inner() {
  const params = useSearchParams(); const token = params.get("token") ?? "";
  const [email, setEmail] = useState(""); const [password, setPassword] = useState("");
  const [done, setDone] = useState(false); const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => { e.preventDefault(); setBusy(true); setError("");
    try {
      if (token) await api("/auth/reset-password", { method: "POST", body: { token, new_password: password }, auth: false });
      else await api("/auth/forgot-password", { method: "POST", body: { email }, auth: false });
      setDone(true);
    } catch (err) { setError(err instanceof Error ? err.message : "Something went wrong"); } finally { setBusy(false); } };
  return <AuthShell title={token ? "Set a new password" : "Forgot your password?"} sub={token ? "Choose a strong password for your account." : "Enter your account email and we'll send reset instructions if the account exists."}>
    {done ? <div className="text-center"><SuccessIllustration className="mx-auto h-40 w-56" />
      <p className="mt-4 font-semibold">{token ? "Password updated. You can log in now." : "If an account exists for that email, reset instructions are on their way."}</p>
      <Link href="/login"><Button className="mt-6">Back to login</Button></Link></div>
    : <>{error && <Notice msg={error} tone="error" />}
      <form onSubmit={submit} className="space-y-5">
        {token ? <div><Label>New password</Label><Input type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 8 characters" /></div>
        : <div><Label>Email address</Label><Input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@restaurant.in" /></div>}
        <Button type="submit" size="lg" className="w-full" loading={busy}><MailCheck className="h-5 w-5" /> {token ? "Update password" : "Send reset instructions"}</Button>
      </form>
      <Link href="/login" className="mt-6 inline-flex items-center gap-2 text-sm font-bold text-brand hover:underline"><ArrowLeft className="h-4 w-4" /> Back to login</Link></>}
  </AuthShell>;
}
export default function ForgotPage() { return <Suspense><Inner /></Suspense>; }
