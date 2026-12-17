import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "RetainPulse — Customer Churn Prediction & Retention Platform",
  description: "Customer retention and churn prediction platform: predict churn, explore explainable risk drivers, and optimize campaign ROI across subscriber accounts.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
