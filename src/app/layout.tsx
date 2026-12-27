import type { Metadata } from "next";
import { cookies } from "next/headers";
import "./globals.css";
import localFont from "next/font/local";
import { cn } from "@/lib/utils";

const sans = localFont({
  src: "./fonts/dm-sans.woff2", weight: "100 1000", display: "swap",
  variable: "--font-dm", adjustFontFallback: false,
});
const display = localFont({
  src: "./fonts/newsreader.woff2", weight: "200 800", display: "swap",
  variable: "--font-news", adjustFontFallback: false,
});

export const metadata: Metadata = {
  title: "Track My Apps",
  description: "A private job application tracker for roles, contacts and upcoming commitments.",
  icons: {
    icon: [
      { url: "/folio/ribbon-16.png", sizes: "16x16", type: "image/png" },
      { url: "/folio/ribbon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/folio/folio.svg", sizes: "any", type: "image/svg+xml" },
    ],
    apple: { url: "/folio/apple.png", sizes: "180x180" },
    shortcut: "/folio/ribbon-32.png",
  },
};

export async function generateViewport() {
  const theme = (await cookies()).get("theme")?.value;
  return { themeColor: theme === "light" ? "#faf9f6" : "#1d1920" };
}

type RootLayoutProps = Readonly<{
  children: React.ReactNode;
}>;

export default async function RootLayout({ children }: RootLayoutProps) {
  const cookieStore = await cookies();
  const savedTheme = cookieStore.get("theme")?.value;
  const rootTheme = savedTheme === "light" || savedTheme === "dark" ? savedTheme : "dark";
  const rootClassName = rootTheme === "dark" ? "dark" : "";

  return (
    <html
      lang="en"
      className={cn(rootClassName, "font-sans", sans.variable, display.variable)}
      data-theme={rootTheme}
      suppressHydrationWarning
    >
      <body>
        {children}
      </body>
    </html>
  );
}
