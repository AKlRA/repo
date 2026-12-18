import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AdEngine",
  description: "Automatic product video and image ads, approved by the owner before they go live.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
