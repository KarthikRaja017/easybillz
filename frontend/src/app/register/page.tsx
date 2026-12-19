"use client";
import Link from "next/link"; import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form"; import { zodResolver } from "@hookform/resolvers/zod"; import { z } from "zod";
import { ArrowLeft, ArrowRight, Building2, Check, MapPin, UserRound } from "lucide-react";
import AuthShell from "@/components/auth-shell";
import { Button, FieldError, Input, Label, Select } from "@/components/ui";
import { Notice } from "@/components/crud";
import { api, setToken } from "@/lib/api";
import { cn, pick, type Row } from "@/lib/utils";
const schema = z.object({
  organization_name: z.string().min(2, "Restaurant / organisation name is required"),
  cuisine: z.string().optional(), gstin: z.string().optional(),
  owner_name: z.string().min(2, "Your name is required"),
  email: z.string().email("Enter a valid email"),
  phone: z.string().min(10, "Enter a valid phone number"),
  password: z.string().min(8, "At least 8 characters"),
  branch_name: z.string().min(2, "Branch name is required"),
  address: z.string().optional(), city: z.string().min(2, "City is required"), state: z.string().optional(), pincode: z.string().optional(),
  plan: z.enum(["starter", "growth", "pro"]),
});
type Form = z.infer<typeof schema>;
const STEPS = [{ label: "Restaurant", icon: Building2 }, { label: "Owner", icon: UserRound }, { label: "First branch", icon: MapPin }];
const STEP_FIELDS: (keyof Form)[][] = [["organization_name", "cuisine", "gstin"], ["owner_name", "email", "phone", "password"], ["branch_name", "address", "city", "state", "pincode", "plan"]];
export default function RegisterPage() {
  const router = useRouter(); const [step, setStep] = useState(0); const [error, setError] = useState("");
  const { register, handleSubmit, trigger, formState: { errors, isSubmitting } } = useForm<Form>({ resolver: zodResolver(schema), defaultValues: { plan: "growth" } });
  const next = async () => { if (await trigger(STEP_FIELDS[step])) setStep(step + 1); };
  const onSubmit = async (v: Form) => {
    setError("");
    try {
      const r = await api<Row>("/auth/register", { method: "POST", auth: false, body: {
        org_name: v.organization_name, name: v.owner_name, plan_code: v.plan,
        organization: { name: v.organization_name, cuisine: v.cuisine, gstin: v.gstin },
        owner: { name: v.owner_name, email: v.email, phone: v.phone, password: v.password },
        branch: { name: v.branch_name, address: v.address, city: v.city, state: v.state, pincode: v.pincode },
      } });
      const token = pick<string>(r, ["access_token", "token"], "");
      if (token) { setToken(token); router.replace("/dashboard"); }
      else router.replace("/login");
    } catch (e) { setError(e instanceof Error ? e.message : "Registration failed"); }
  };
  const F = ({ label, name, ...p }: { label: string; name: keyof Form } & React.InputHTMLAttributes<HTMLInputElement>) => (
    <div><Label>{label}</Label><Input className="h-12" {...p} {...register(name)} /><FieldError msg={errors[name]?.message as string | undefined} /></div>);
  return <AuthShell wide title="Create your restaurant" sub="Three quick steps — organisation, owner account and your first branch.">
    <ol className="mb-6 flex items-center gap-2">{STEPS.map((s, i) => <li key={s.label} className="flex flex-1 items-center gap-2">
      <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-full text-sm font-extrabold transition",
        i < step ? "bg-success text-white" : i === step ? "bg-brand text-white" : "bg-slate-100 text-muted dark:bg-slate-800")}>
        {i < step ? <Check className="h-4 w-4" /> : <s.icon className="h-4 w-4" />}</span>
      <span className={cn("hidden text-sm font-bold sm:block", i === step ? "text-ink dark:text-white" : "text-muted")}>{s.label}</span>
      {i < 2 && <span className={cn("h-1 flex-1 rounded-full", i < step ? "bg-success" : "bg-slate-100 dark:bg-slate-800")} />}
    </li>)}</ol>
    {error && <Notice msg={error} tone="error" />}
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      {step === 0 && <>
        <F label="Restaurant / organisation name *" name="organization_name" placeholder="e.g. Spice Route Restaurants" />
        <div className="grid gap-4 sm:grid-cols-2">
          <F label="Cuisine type" name="cuisine" placeholder="e.g. South Indian, Café" />
          <F label="GSTIN (optional)" name="gstin" placeholder="22AAAAA0000A1Z5" />
        </div></>}
      {step === 1 && <>
        <F label="Your full name *" name="owner_name" placeholder="Owner name" autoComplete="name" />
        <div className="grid gap-4 sm:grid-cols-2">
          <F label="Email *" name="email" type="email" placeholder="you@restaurant.in" autoComplete="email" />
          <F label="Phone *" name="phone" type="tel" placeholder="+91 98765 43210" autoComplete="tel" />
        </div>
        <F label="Password *" name="password" type="password" placeholder="At least 8 characters" autoComplete="new-password" /></>}
      {step === 2 && <>
        <F label="Branch name *" name="branch_name" placeholder="e.g. Anna Nagar" />
        <F label="Address" name="address" placeholder="Street, area" />
        <div className="grid gap-4 sm:grid-cols-3">
          <F label="City *" name="city" placeholder="Chennai" /><F label="State" name="state" placeholder="Tamil Nadu" /><F label="PIN code" name="pincode" placeholder="600040" />
        </div>
        <div><Label>Plan</Label><Select className="h-12" {...register("plan")}>
          <option value="starter">Starter — ₹999/month</option><option value="growth">Growth — ₹1,999/month</option><option value="pro">Pro — ₹3,499/month</option>
        </Select><p className="tnum mt-1.5 text-xs text-muted">Starter ₹999 · Growth ₹1,999 · Pro ₹3,499 per month. Annual billing is 10× monthly. Change plans anytime; payment is collected once your gateway is configured.</p></div></>}
      <div className="flex gap-3 pt-1">
        {step > 0 && <Button type="button" variant="outline" onClick={() => setStep(step - 1)}><ArrowLeft className="h-4 w-4" /> Back</Button>}
        {step < 2 ? <Button type="button" className="flex-1" size="lg" onClick={next}>Continue <ArrowRight className="h-4 w-4" /></Button>
          : <Button type="submit" className="flex-1" size="lg" loading={isSubmitting}>Create my restaurant <Check className="h-4 w-4" /></Button>}
      </div>
    </form>
    <p className="mt-5 text-center text-sm text-muted">Already have an account? <Link href="/login" className="font-bold text-brand hover:underline">Log in</Link></p>
  </AuthShell>;
}
