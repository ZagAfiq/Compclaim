import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "COMPCLAIM — Component Claim Management System",
  description:
    "Enterprise component allocation, shared-limit claim processing, and reporting system.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 font-sans text-slate-900">
        {children}
      </body>
    </html>
  );
}
