import type { Metadata } from "next";
import { Geist, JetBrains_Mono } from "next/font/google";
import * as stylex from "@stylexjs/stylex";
import { colors } from "@/lib/stylex/tokens.stylex";
import { ICON_FONT_URL } from "@/components/Icon";
import { AuthProvider } from "@/components/AuthProvider";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "TRPL Coding Camp — HMPS TRPL Polmed",
    template: "%s · TRPL Coding Camp",
  },
  description:
    "Coding camp HMPS Teknologi Rekayasa Perangkat Lunak, Politeknik Negeri Medan: learning path, latihan, tim, dan e-sertifikat.",
  icons: {
    icon: [{ url: "/icon-192.png", type: "image/png" }],
    apple: "/apple-icon.png",
  },
};

const styles = stylex.create({
  body: {
    minHeight: "100vh",
    display: "flex",
    flexDirection: "column",
    backgroundColor: colors.bg,
    color: colors.text,
  },
  main: {
    flex: 1,
    display: "flex",
    flexDirection: "column",
  },
});

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" className={`${geistSans.variable} ${jetbrainsMono.variable}`}>
      <head>
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="stylesheet" href={ICON_FONT_URL} />
      </head>
      <body {...stylex.props(styles.body)}>
        <AuthProvider>
          <Navbar />
          <main {...stylex.props(styles.main)}>{children}</main>
          <Footer />
        </AuthProvider>
      </body>
    </html>
  );
}
