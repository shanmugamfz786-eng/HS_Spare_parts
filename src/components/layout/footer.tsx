import React from "react";
import Image from "next/image";
import Link from "next/link";
import {
  PhoneCall,
  Mail,
  MapPin,
  ShieldCheck,
  Truck,
  RotateCcw,
  CreditCard,
  Lock,
  Info,
} from "lucide-react";
import { NAVBAR_CATEGORIES } from "@/lib/constants/navigation";
import { STORE_CONTACT_CONFIG, STORE_POLICY_CONFIG } from "@/lib/constants/store-config";
import type { FooterBusinessInfoDTO } from "@/features/admin/service";

export function Footer({ contactInfo }: { contactInfo?: FooterBusinessInfoDTO }) {
  const currentYear = new Date().getFullYear();
  const contact = contactInfo ?? {
    addressLines: STORE_CONTACT_CONFIG.addressLines,
    phoneDisplay: STORE_CONTACT_CONFIG.phoneDisplay,
    supportEmail: STORE_CONTACT_CONFIG.supportEmail,
    operatingHours: STORE_CONTACT_CONFIG.operatingHours,
  };

  return (
    <footer className="bg-ink-raised border-t border-gray-800 text-gray-300 text-sm mt-auto">
      {/* Trust & Value Proposition Strip */}
      <div className="border-b border-gray-800/80 bg-ink py-8 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-brand bg-ember/10 border border-ember/20 flex items-center justify-center flex-shrink-0 text-ember">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-paper font-bold text-sm">OES &amp; OEM Standards</h4>
              <p className="text-xs text-gray-400 mt-1 leading-relaxed">
                Catalogue architecture designed for OEM and OES specification replacement components.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-brand bg-ember/10 border border-ember/20 flex items-center justify-center flex-shrink-0 text-ember">
              <Truck className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-paper font-bold text-sm">Pan-India Courier Network</h4>
              <p className="text-xs text-gray-400 mt-1 leading-relaxed">
                {STORE_POLICY_CONFIG.shippingClaim}.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-brand bg-ember/10 border border-ember/20 flex items-center justify-center flex-shrink-0 text-ember">
              <RotateCcw className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-paper font-bold text-sm">Provisional Return Window</h4>
              <p className="text-xs text-gray-400 mt-1 leading-relaxed">
                {STORE_POLICY_CONFIG.returnPolicyNote}.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-brand bg-ember/10 border border-ember/20 flex items-center justify-center flex-shrink-0 text-ember">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-paper font-bold text-sm">Encrypted Architecture</h4>
              <p className="text-xs text-gray-400 mt-1 leading-relaxed">
                Planned payment integrations built with bank-grade encryption for UPI, Cards & NetBanking.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Main Footer Links */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-8">
          {/* Company & Brand Column */}
          <div className="lg:col-span-2 space-y-4">
            <Image
              src="/images/hs-logo.png"
              alt="HS Spare Parts — Drive Better, Go Further"
              width={175}
              height={64}
              className="h-12 w-auto object-contain"
            />

            <p className="text-xs text-gray-400 leading-relaxed max-w-sm">
              Digital storefront foundation for precision automotive replacement components in India. Cataloguing mechanical, electrical, cooling, and body replacement parts.
            </p>

            {/* WhatsApp Support Status */}
            <div className="pt-2">
              {STORE_CONTACT_CONFIG.isWhatsAppEnabled && STORE_CONTACT_CONFIG.socialLinks.whatsapp ? (
                <a
                  href={STORE_CONTACT_CONFIG.socialLinks.whatsapp}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-brand bg-whatsapp hover:bg-whatsapp/90 text-paper font-semibold text-xs shadow-md transition-colors"
                >
                  <PhoneCall className="w-4 h-4" />
                  <span>{STORE_CONTACT_CONFIG.whatsappDisplay}</span>
                </a>
              ) : (
                <span
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-brand bg-ink-raised border border-gray-800 text-gray-400 font-semibold text-xs cursor-default"
                  title="WhatsApp support channel disabled until official business number is configured."
                >
                  <PhoneCall className="w-4 h-4 text-gray-500" />
                  <span>{STORE_CONTACT_CONFIG.whatsappDisplay}</span>
                </span>
              )}
            </div>
          </div>

          {/* Quick Categories Column */}
          <div>
            <h3 className="text-paper font-bold text-xs uppercase tracking-wider mb-4">
              Top Categories
            </h3>
            <ul className="space-y-2 text-xs">
              {NAVBAR_CATEGORIES.slice(0, 6).map((cat) => (
                <li key={cat.id}>
                  <Link
                    href={cat.href}
                    className="text-gray-400 hover:text-ember transition-colors"
                  >
                    {cat.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Customer Service Column */}
          <div>
            <h3 className="text-paper font-bold text-xs uppercase tracking-wider mb-4">
              Customer Care
            </h3>
            <ul className="space-y-2 text-xs">
              <li>
                <Link href="/track-order" className="text-gray-400 hover:text-ember transition-colors">
                  Track Shipment Status
                </Link>
              </li>
              <li>
                <Link href="/pages/shipping-policy" className="text-gray-400 hover:text-ember transition-colors">
                  Shipping Policy
                </Link>
              </li>
              <li>
                <Link href="/pages/return-refund-policy" className="text-gray-400 hover:text-ember transition-colors">
                  Return &amp; Refund Policy
                </Link>
              </li>
              <li>
                <Link href="/pages/cancellation-policy" className="text-gray-400 hover:text-ember transition-colors">
                  Cancellation Policy
                </Link>
              </li>
              <li>
                <Link href="/pages/grievance-redressal" className="text-gray-400 hover:text-ember transition-colors">
                  Grievance Redressal
                </Link>
              </li>
              <li>
                <Link href="/pages/faq" className="text-gray-400 hover:text-ember transition-colors">
                  Help & FAQs
                </Link>
              </li>
            </ul>
          </div>

          {/* Contact Information Column */}
          <div>
            <h3 className="text-paper font-bold text-xs uppercase tracking-wider mb-4">
              Contact & Business Info
            </h3>
            <ul className="space-y-3 text-xs text-gray-400">
              <li className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-ember flex-shrink-0 mt-0.5" />
                <span>{contact.addressLines.join(", ")}</span>
              </li>
              <li className="flex items-center gap-2">
                <PhoneCall className="w-4 h-4 text-ember flex-shrink-0" />
                <span>{contact.phoneDisplay}</span>
              </li>
              <li className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-ember flex-shrink-0" />
                <span>{contact.supportEmail}</span>
              </li>
              <li className="text-[11px] text-gray-400 pt-1">
                {contact.operatingHours}
              </li>
            </ul>
          </div>
        </div>
      </div>

      {/* Bottom Legal & Payment Badges Bar */}
      <div className="border-t border-gray-800 bg-ink py-4 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-gray-400">
          <p>
            © {currentYear} {STORE_CONTACT_CONFIG.companyName}. All rights reserved. Precision Automotive Solutions.
          </p>

          <div className="flex items-center gap-4 text-xs">
            <Link href="/pages/terms" className="hover:text-ember transition-colors">
              Terms &amp; Conditions
            </Link>
            <span>•</span>
            <Link href="/pages/privacy-policy" className="hover:text-ember transition-colors">
              Privacy Policy
            </Link>
            <span>•</span>
            <Link href="/pages/return-refund-policy" className="hover:text-ember transition-colors">
              Return &amp; Refund Policy
            </Link>
            <span>•</span>
            <Link href="/pages/cancellation-policy" className="hover:text-ember transition-colors">
              Cancellation Policy
            </Link>
          </div>

          <div className="flex items-center gap-2 text-gray-400 text-[11px]">
            <CreditCard className="w-4 h-4 text-gray-400" />
            <span>Planned Integrations: UPI • RuPay • Visa • Mastercard • NetBanking</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
