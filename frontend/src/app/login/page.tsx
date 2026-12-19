"use client";
import Link from "next/link"; import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form"; import { zodResolver } from "@hookform/resolvers/zod"; import { z } from "zod";
import { Eye, EyeOff, LogIn, Lock, Mail } from "lucide-react";
import AuthShell from "@/components/auth-shell";
import { Button, FieldError, Input, Label } from "@/components/ui";
import { Notice } from "@/components/crud";
import { api, setToken } from "@/lib/api";
import { pick, type Row } from "@/lib/utils";
import { roleOf } from "@/lib/store";
const schema = z.object({ email: z.string().email("Enter a valid email"), password: z.string().min(1, "Enter your password") });
type Form = z.infer<typeof schema>;
export default function LoginPage() {
  const router = useRouter(); const [show, setShow] = useState(false); const [error, setError] = useState("");
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Form>({ resolver: zodResolver(schema) });
  const onSubmit = async (v: Form) => {
    setError("");
    try {
      const r = await api<Row>("/auth/login", { method: "POST", body: v, auth: false });
      const token = pick<string>(r, ["access_token", "token", "jwt"], "");
      if (!token) throw new Error("Login succeeded but no token was returned. Please contact support.");
      setToken(token);
      const me = await api<Row>("/auth/me").catch(() => pick<Row>(r, ["user"], {}));
      const role = roleOf(pick<Row>(me, ["user", "data"], me));
      router.replace(role === "super_admin" ? "/superadmin" : role === "kitchen" ? "/kitchen" : role === "cashier" || role === "waiter" ? "/pos" : "/dashboard");
    } catch (e) { setError(e instanceof Error ? e.message : "Login failed"); }
  };
  return <AuthShell title="Welcome back" sub="Log in to your restaurant dashboard.">
    {error && <Notice msg={error} tone="error" />}
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <div><Label>Email address</Label><div className="relative"><Mail className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted" /><Input type="email" autoComplete="email" placeholder="you@restaurant.in" className="h-12 pl-11" {...register("email")} /></div><FieldError msg={errors.email?.message} /></div>
      <div><div className="flex items-center justify-between"><Label>Password</Label>
        <Link href="/forgot-password" className="mb-1.5 text-[13px] font-bold text-brand hover:underline">Forgot password?</Link></div>
        <div className="relative"><Lock className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted" /><Input type={show ? "text" : "password"} autoComplete="current-password" placeholder="Your password" className="h-12 pl-11 pr-11" {...register("password")} />
          <button type="button" aria-label={show ? "Hide password" : "Show password"} onClick={() => setShow(!show)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-brand">
            {show ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}</button></div>
        <FieldError msg={errors.password?.message} /></div>
      <Button type="submit" size="lg" className="w-full" loading={isSubmitting}><LogIn className="h-5 w-5" /> Log in</Button>
    </form>
    <p className="mt-5 text-center text-sm text-muted">New to EasyBillz? <Link href="/register" className="font-bold text-brand hover:underline">Create your restaurant</Link></p>
  </AuthShell>;
}
