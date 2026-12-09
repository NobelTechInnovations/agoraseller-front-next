import { Inter, Geist_Mono } from "next/font/google";
import "./globals.css";
import Providers from "./components/providers";
// Inter, as in Oyklane.
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata = {
  title: "Sell on Oykloom – Start your selling journey",
  description: "Create your account to start selling on Oykloom. Reach buyers near your store with same-day delivery.",
};

export const viewport = {
  themeColor: "#0b503d",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body
        className={`${inter.variable} ${geistMono.variable} antialiased bg-white`}
      >
        <Providers>
          {children}
        </Providers>
      </body>
    </html>
  );
}
