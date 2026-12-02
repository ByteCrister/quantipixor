// components/layout/Footer.tsx
// React Server Component — zero client-side JavaScript.
// All navigation links, section headings, brand description, social links, and
// copyright are server-rendered with semantic HTML (<nav>, <h2>, <Link>).

import Link from "next/link";
import {
  FaFacebook,
  FaGithub,
  FaInstagram,
  FaLinkedin,
} from "react-icons/fa";
import QuantipixorIcon from "@/components/global/QuantipixorIcon";
import { SOCIAL_LINKS } from "@/const/social-links.const";

const productLinks = [
  { label: "Document Compressor", href: "/document-compressor", prefetch: undefined },
  { label: "Batch Compressor", href: "/image/batch-compressor", prefetch: undefined },
  { label: "Documentation", href: "/help", prefetch: undefined },
] as const;

const legalLinks = [
  { label: "Privacy Policy", href: "/privacy-policy", prefetch: false },
  { label: "Terms of Service", href: "/terms-of-service", prefetch: false },
] as const;

const socialLinks = [
  { label: "GitHub", href: SOCIAL_LINKS.GITHUB, icon: FaGithub },
  { label: "LinkedIn", href: SOCIAL_LINKS.LINKEDIN, icon: FaLinkedin },
  { label: "Facebook", href: SOCIAL_LINKS.FACEBOOK, icon: FaFacebook },
  { label: "Instagram", href: SOCIAL_LINKS.INSTAGRAM, icon: FaInstagram },
] as const;

const footerLinkClass =
  "text-white/70 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#1a1628] rounded-sm";

export default function Footer() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="relative mt-auto w-full overflow-hidden border-t border-white/10 bg-(--footer-bg) text-white backdrop-blur-2xl">
      {/* Top luminous accent */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-[#1856FF]/50 to-transparent"
        aria-hidden="true"
      />
      {/* Soft glow blobs */}
      <div
        className="pointer-events-none absolute -left-24 top-1/2 h-64 w-64 -translate-y-1/2 rounded-full bg-[#1856FF]/12 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -right-16 top-0 h-48 w-48 rounded-full bg-purple-500/10 blur-3xl"
        aria-hidden="true"
      />

      <div className="relative mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-14 lg:px-8">
        <div className="grid gap-10 md:grid-cols-12 md:gap-8 lg:gap-12">
          {/* ── Brand column ── */}
          <div className="flex flex-col gap-4 md:col-span-5">
            <Link
              href="/"
              className="group inline-flex items-center gap-3 self-start rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#1a1628]"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/6 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.12)] ring-1 ring-white/10">
                <QuantipixorIcon className="h-7 w-7 transition-transform duration-300 group-hover:scale-105" />
              </span>
              <span>
                <span className="block bg-linear-to-r from-white via-[#c7d2fe] to-white/90 bg-clip-text text-lg font-bold tracking-tight text-transparent">
                  Quantipixor
                </span>
                <span className="block font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-white/45">
                  Image tools
                </span>
              </span>
            </Link>
            <p className="max-w-sm text-sm leading-relaxed text-white/65">
              Fast, reliable compression for individuals and teams — clean
              interface, high performance, and your files stay on your device.
            </p>
            <div className="inline-flex items-center gap-2 self-start rounded-full border border-[#07CA6B]/30 bg-[#07CA6B]/10 px-3 py-1.5 text-xs font-medium text-[#8ef0c0]">
              <span
                className="h-1.5 w-1.5 rounded-full bg-[#07CA6B] shadow-[0_0_8px_#07CA6B]"
                aria-hidden="true"
              />
              Privacy-first · WCAG-minded UI
            </div>
          </div>

          {/* ── Link columns ── */}
          <div className="grid gap-8 sm:grid-cols-2 md:col-span-4">
            <nav aria-labelledby="footer-product">
              <h2
                id="footer-product"
                className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-white/40"
              >
                Product
              </h2>
              <ul className="mt-4 space-y-3 text-sm">
                {productLinks.map(({ label, href, prefetch }) => (
                  <li key={href}>
                    <Link
                      href={href}
                      prefetch={prefetch}
                      className={footerLinkClass}
                    >
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>

            <nav aria-labelledby="footer-legal">
              <h2
                id="footer-legal"
                className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-white/40"
              >
                Legal
              </h2>
              <ul className="mt-4 space-y-3 text-sm">
                {legalLinks.map(({ label, href, prefetch }) => (
                  <li key={href}>
                    <Link
                      href={href}
                      prefetch={prefetch}
                      className={footerLinkClass}
                    >
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </div>

          {/* ── Social column ── */}
          <div className="flex flex-col gap-5 md:col-span-3 md:items-end md:text-right">
            <h2
              id="footer-connect"
              className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-white/40 md:text-right"
            >
              Connect
            </h2>
            <ul
              className="flex flex-wrap gap-3 md:justify-end"
              aria-labelledby="footer-connect"
            >
              {socialLinks.map(({ label, href, icon: Icon }) => (
                <li key={label}>
                  <a
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-white/4 text-white/75 transition-all hover:border-[#1856FF]/40 hover:bg-[#1856FF]/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#1a1628]"
                    aria-label={label}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* ── Bottom bar ── */}
        <div className="mt-12 flex flex-col gap-3 border-t border-white/8 pt-8 sm:flex-row sm:items-center sm:justify-between">
          <p className="font-mono text-xs text-white/45">
            <small>© {currentYear} Quantipixor. All rights reserved.</small>
          </p>
          <p className="text-xs text-white/40">
            Built for clarity, speed, and trust — Sadiqul Islam Shakib.
          </p>
        </div>
      </div>
    </footer>
  );
}
