"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { Toaster } from "sonner";

export default function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 8_000,
            retry: 1,
            refetchOnWindowFocus: true,
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={client}>
      {children}
      <Toaster
        position="top-center"
        closeButton
        toastOptions={{
          style: {
            borderRadius: "14px",
            border: "1px solid #dbe8e6",
            color: "#072a33",
            fontFamily: "var(--font-geist-sans), sans-serif",
          },
        }}
      />
    </QueryClientProvider>
  );
}
