"use client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { useApp } from "@/lib/store";
export default function Providers({ children }: { children: ReactNode }) {
  const [qc] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 15_000, refetchOnWindowFocus: false } } }));
  const dark = useApp((s) => s.dark);
  useEffect(() => { document.documentElement.classList.toggle("dark", dark); }, [dark]);
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}
