"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";
import type { ComponentProps } from "react";

// next-themes injects its FOUC-guard <script> from inside the provider.
// React 19 (Next 16.2+) errors whenever that script is created on the
// client, but the server copy must stay executable so the theme applies
// before paint — so only the client copy becomes an inert data block
// (React skips non-JS script types; next-themes already sets
// suppressHydrationWarning on the element for the type mismatch).
// Upstream: pacocoursey/next-themes#385 / #387.
const scriptProps =
  typeof window === "undefined" ? undefined : { type: "application/json" };

export function ThemeProvider({
  children,
  ...props
}: ComponentProps<typeof NextThemesProvider>) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
      scriptProps={scriptProps}
      {...props}
    >
      {children}
    </NextThemesProvider>
  );
}
