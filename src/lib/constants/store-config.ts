/**
 * HS Spare Parts — Store Configuration & Business Information
 *
 * NOTE: The business claims, contact numbers, and policies below are
 * PROVISIONAL PLACEHOLDERS awaiting explicit confirmation from the business owner.
 *
 * In accordance with project instructions (docs/01_PRODUCT_REQUIREMENTS.md & docs/02_UI_UX_DESIGN_SYSTEM.md):
 * Unconfirmed details must never be stated as audited facts.
 */

export interface StoreContactConfig {
  companyName: string;
  tagline: string;
  legalEntityName: string;
  isProvisional: boolean;
  phoneDisplay: string;
  phoneRaw: string;
  isWhatsAppEnabled: boolean;
  whatsappDisplay: string;
  whatsappNumber: string | null;
  supportEmail: string;
  addressLines: string[];
  operatingHours: string;
  socialLinks: {
    whatsapp?: string;
  };
}

export interface StorePolicyConfig {
  returnWindowDays: number;
  returnPolicyNote: string;
  shippingClaim: string;
  warrantyClaim: string;
  taxPolicy: string;
  claimsDisclaimer: string;
}

export const STORE_CONTACT_CONFIG: StoreContactConfig = {
  companyName: "HS SPARE PARTS",
  tagline: "Drive Better • Go Further",
  legalEntityName: "HS SPARE PARTS",
  isProvisional: false,
  phoneDisplay: "9384333596",
  phoneRaw: "919384333596",
  isWhatsAppEnabled: true,
  whatsappDisplay: "WhatsApp Support: 9384333596",
  whatsappNumber: "919384333596",
  supportEmail: "hsspareparts01@gmail.com",
  addressLines: [
    "18/34E, N.No: 122, MGR Nagar, SIDCO (A)",
    "Sundarapuram, Coimbatore, Tamil Nadu – 641021, India.",
  ],
  operatingHours: "Mon – Sat: 9:30 AM – 7:00 PM IST",
  socialLinks: {
    whatsapp: "https://wa.me/919384333596",
  },
};

export const STORE_POLICY_CONFIG: StorePolicyConfig = {
  returnWindowDays: 2,
  returnPolicyNote: "48-hour inspection reporting window for damaged or incorrect items",
  shippingClaim: "Pan-India delivery network",
  warrantyClaim: "Used & pre-owned spare parts sold as disclosed; no additional warranty unless stated",
  taxPolicy: "Prices inclusive of applicable GST",
  claimsDisclaimer: "",
};
