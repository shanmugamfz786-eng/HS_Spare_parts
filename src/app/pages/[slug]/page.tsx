import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Mail, PhoneCall, MapPin } from "lucide-react";
import { STORE_CONTACT_CONFIG } from "@/lib/constants/store-config";

interface PolicySection {
  heading: string;
  paragraphs?: string[];
  bullets?: string[];
}

interface PolicyPageContent {
  title: string;
  subtitle?: string;
  effectiveDate: string;
  intro: string[];
  sections: PolicySection[];
}

const POLICY_PAGES: Record<string, PolicyPageContent> = {
  "privacy-policy": {
    title: "Privacy Policy",
    effectiveDate: "10 December 2026",
    intro: [
      'HS SPARE PARTS ("we", "our", or "us") respects the privacy of every customer visiting our website or purchasing our used automotive spare parts.',
      "This Privacy Policy explains how we collect, use, store and protect customer information.",
    ],
    sections: [
      {
        heading: "1. Information We Collect",
        paragraphs: ["We may collect the following information:"],
        bullets: [
          "Full name",
          "Mobile number",
          "Email address",
          "Billing and shipping address",
          "Vehicle details provided by customers",
          "Order history and purchase details",
          "Payment transaction references",
          "Customer service communications",
          "Website usage and technical information",
        ],
      },
      {
        heading: "2. Purpose of Collecting Information",
        paragraphs: ["Customer information may be used for:"],
        bullets: [
          "Processing and confirming orders.",
          "Delivering purchased spare parts.",
          "Verifying customer and order details.",
          "Processing eligible refunds and cancellations.",
          "Providing customer support.",
          "Preventing fraud and unauthorised transactions.",
          "Meeting legal and regulatory requirements.",
        ],
      },
      {
        heading: "3. Payment Security",
        paragraphs: [
          "Online payments are processed through authorised payment service providers. HS SPARE PARTS does not request customers to share their ATM PIN, UPI PIN, passwords or OTPs with our staff.",
        ],
      },
      {
        heading: "4. Sharing of Information",
        paragraphs: [
          "Customer information may be shared with authorised delivery partners, payment service providers, technology providers and government authorities where legally required or necessary to fulfil an order.",
          "We do not sell customer personal information to third parties.",
        ],
      },
      {
        heading: "5. Data Protection",
        paragraphs: [
          "We take reasonable technical and organisational security measures to protect customer information against unauthorised access, disclosure, alteration or misuse.",
          "However, no internet-based system can guarantee absolute security.",
        ],
      },
      {
        heading: "6. Data Retention",
        paragraphs: [
          "Customer information will be retained only for as long as reasonably necessary for business operations, order records, legal compliance, dispute resolution and other lawful purposes.",
        ],
      },
      {
        heading: "7. Cookies",
        paragraphs: [
          "Our website may use cookies and similar technologies to improve website performance, understand visitor activity and provide a better shopping experience.",
          "Customers may manage cookies through their browser settings.",
        ],
      },
      {
        heading: "8. Customer Privacy Requests",
        paragraphs: [
          "Customers may request access, correction or deletion of their personal information, subject to applicable legal obligations and record-retention requirements.",
        ],
      },
      {
        heading: "9. Policy Updates",
        paragraphs: [
          "HS SPARE PARTS may update this Privacy Policy when necessary. Updated versions will be published on this website.",
        ],
      },
      {
        heading: "10. Contact Information",
        paragraphs: [
          "HS SPARE PARTS",
          "Email: hsspareparts01@gmail.com",
          "Phone: 9384333596",
          "Address: 18/34E, N.No: 122, MGR Nagar, SIDCO (A), Sundarapuram, Coimbatore, Tamil Nadu – 641021, India.",
        ],
      },
    ],
  },
  "return-refund-policy": {
    title: "Return & Refund Policy",
    subtitle: "STRICT USED SPARE PARTS SALES POLICY",
    effectiveDate: "10 December 2026",
    intro: [
      "HS SPARE PARTS exclusively deals in used and pre-owned automotive spare parts unless a product is specifically identified otherwise.",
      "Customers must carefully read and accept this policy before placing an order.",
    ],
    sections: [
      {
        heading: "1. Used Product Condition",
        paragraphs: ["All used spare parts are previously owned products. Products may have:"],
        bullets: [
          "Minor scratches.",
          "Cosmetic marks.",
          "Signs of previous usage.",
          "Normal wear and tear.",
          "Other condition-related characteristics disclosed in the product listing.",
        ],
      },
      {
        heading: "2. No Change-of-Mind Returns",
        paragraphs: ["We do not accept returns or provide refunds simply because:"],
        bullets: [
          "The customer changes their mind.",
          "The customer no longer requires the product.",
          "The customer finds another product at a lower price.",
          "The customer finds the same product cheaper elsewhere.",
          "The customer does not like the appearance of a product whose condition was accurately disclosed.",
          "The customer has purchased the wrong part by mistake.",
        ],
      },
      {
        heading: "3. Vehicle Compatibility Is Customer's Responsibility",
        paragraphs: ["Customers must verify the following before ordering:"],
        bullets: [
          "Vehicle make and model.",
          "Manufacturing year.",
          "Engine specifications.",
          "OEM or part number.",
          "Product dimensions and specifications.",
          "Compatibility with their vehicle.",
        ],
      },
      {
        heading: "4. Mandatory Product Inspection",
        paragraphs: [
          "Customers must inspect the product immediately upon delivery. Any visible damage, missing component or incorrect item should be reported within 48 hours of delivery, with photographs and an unboxing video wherever available.",
          "The 48-hour reporting request is intended to help investigate claims quickly and does not remove any statutory consumer rights.",
        ],
        bullets: [
          "Product identity.",
          "Physical condition.",
          "Visible damage.",
          "Completeness of supplied components.",
          "Whether the delivered item matches the order.",
        ],
      },
      {
        heading: "5. No Return After Installation or Tampering",
        paragraphs: [
          "Returns will not normally be accepted where a product has been installed, used after delivery, modified, dismantled, damaged through improper handling, or tampered with. This restriction does not apply where a return or other remedy is required by applicable consumer law.",
        ],
      },
      {
        heading: "6. No Refund for Price Differences",
        paragraphs: [
          "Once an order is confirmed and purchased, a subsequent reduction in the product price or market value will not entitle the customer to a refund of the price difference or compensation.",
        ],
      },
      {
        heading: "7. Incorrect or Defective Products",
        paragraphs: [
          "If HS SPARE PARTS supplies an incorrect product, or if a product is materially defective, deficient, spurious or significantly different from its advertised description, customers may submit a complaint for verification.",
          "Depending on the circumstances and applicable law, an appropriate remedy may include replacement, refund or another lawful resolution.",
        ],
      },
      {
        heading: "8. Return Approval",
        paragraphs: [
          "All return requests must be submitted to our customer support team. Products must not be shipped back without receiving return instructions from our team, unless otherwise required by law.",
        ],
        bullets: [
          "Order number.",
          "Product photographs.",
          "Delivery details.",
          "Description of the complaint.",
          "Supporting video or evidence, where available.",
        ],
      },
      {
        heading: "9. Refund Processing",
        paragraphs: [
          "Approved refunds will be processed through the original payment method wherever possible. The actual processing time may depend on the payment provider and banking institution.",
        ],
      },
      {
        heading: "10. Return Shipping Charges",
        paragraphs: [
          "Where a return is due to customer preference or an incorrect selection made by the customer, return shipping costs will not be borne by HS SPARE PARTS.",
          "Where the product is defective, incorrectly supplied or otherwise eligible for a statutory remedy, return shipping and related costs will be handled in accordance with applicable law.",
        ],
      },
      {
        heading: "11. Final Customer Acknowledgement",
        paragraphs: [
          "By placing an order, customers acknowledge that they are purchasing a used or pre-owned spare part unless stated otherwise, have reviewed the available product details and photographs, are responsible for checking vehicle compatibility, and that their statutory consumer rights remain protected.",
          "HS SPARE PARTS reserves the right to verify every complaint and take appropriate action in accordance with applicable law.",
        ],
      },
    ],
  },
  "cancellation-policy": {
    title: "Cancellation Policy",
    effectiveDate: "10 December 2026",
    intro: [
      "This Cancellation Policy outlines how order cancellations are handled at HS SPARE PARTS.",
    ],
    sections: [
      {
        heading: "1. Before Dispatch",
        paragraphs: [
          "Customers may request order cancellation before dispatch. Cancellation requests are subject to confirmation by our customer support team.",
        ],
      },
      {
        heading: "2. After Dispatch",
        paragraphs: [
          "Once the product has been dispatched, cancellation may not be possible. Customers may contact our support team for assistance.",
        ],
      },
      {
        heading: "3. Special Orders",
        paragraphs: [
          "Orders for specially sourced or reserved used spare parts may not be cancelled once procurement or other disclosed commitments have commenced, subject to applicable law.",
        ],
      },
      {
        heading: "4. Refunds",
        paragraphs: [
          "Approved cancellation refunds will be processed through the original payment method wherever possible.",
        ],
      },
      {
        heading: "5. Business Cancellation",
        paragraphs: [
          "HS SPARE PARTS may cancel an order due to stock unavailability, genuine pricing errors, suspected fraudulent transactions or other legitimate operational reasons. Eligible refunds will be processed.",
        ],
      },
    ],
  },
  terms: {
    title: "Terms & Conditions",
    effectiveDate: "10 December 2026",
    intro: [
      "Please read these Terms & Conditions carefully before accessing or purchasing from HS SPARE PARTS.",
    ],
    sections: [
      {
        heading: "1. Acceptance of Terms",
        paragraphs: [
          "By accessing or purchasing from the HS SPARE PARTS website, customers agree to these Terms & Conditions.",
        ],
      },
      {
        heading: "2. Nature of Products",
        paragraphs: [
          "Our business primarily sells used and pre-owned automotive spare parts. Product condition and specifications will be described in the relevant listing.",
        ],
      },
      {
        heading: "3. Product Photographs",
        paragraphs: [
          "Product photographs are provided to represent the actual item as accurately as reasonably possible. Customers should review the images and product description before ordering.",
        ],
      },
      {
        heading: "4. Product Compatibility",
        paragraphs: [
          "Customers are responsible for confirming compatibility before purchase. Contact our support team if clarification is required.",
        ],
      },
      {
        heading: "5. Payment",
        paragraphs: [
          "Orders are subject to successful payment verification. Prices, taxes and delivery charges will be displayed or communicated before order confirmation.",
        ],
      },
      {
        heading: "6. Warranty",
        paragraphs: [
          "No additional warranty is provided on used spare parts unless a specific warranty is expressly mentioned in the product listing or invoice. Any expressly provided warranty will be subject to its stated terms and applicable law.",
        ],
      },
      {
        heading: "7. Installation Responsibility",
        paragraphs: [
          "Customers should use qualified technicians for installation. HS SPARE PARTS is not responsible for damage caused by improper installation, misuse or unauthorised modification, subject to applicable law.",
        ],
      },
      {
        heading: "8. Fraud Prevention",
        paragraphs: [
          "We reserve the right to investigate suspicious orders, payment disputes and fraudulent activities and to take lawful steps to protect our business and customers.",
        ],
      },
      {
        heading: "9. Limitation of Liability",
        paragraphs: [
          "Nothing in these Terms & Conditions excludes liability or consumer remedies that cannot legally be excluded under applicable Indian law.",
        ],
      },
      {
        heading: "10. Changes to Terms",
        paragraphs: [
          "We may revise these Terms & Conditions when necessary. Updated terms will be published on our website.",
        ],
      },
      {
        heading: "11. Governing Law",
        paragraphs: [
          "These Terms & Conditions shall be governed by the laws of India, subject to applicable consumer jurisdiction and other mandatory legal requirements.",
        ],
      },
    ],
  },
  "grievance-redressal": {
    title: "Customer Grievance Redressal",
    effectiveDate: "10 December 2026",
    intro: [
      "For order-related complaints, returns, refunds, privacy requests or other concerns, customers may contact HS SPARE PARTS using the details below.",
    ],
    sections: [
      {
        heading: "Contact & Grievance Desk",
        paragraphs: [
          "HS SPARE PARTS",
          "Phone: 9384333596",
          "Email: hsspareparts01@gmail.com",
          "Business Address: 18/34E, N.No: 122, MGR Nagar, SIDCO (A), Sundarapuram, Coimbatore, Tamil Nadu – 641021, India.",
          "Customer complaints will be acknowledged and addressed within the timelines prescribed by applicable law.",
        ],
      },
    ],
  },
  "shipping-policy": {
    title: "Shipping Policy",
    effectiveDate: "10 December 2026",
    intro: [
      "HS SPARE PARTS dispatches automotive spare parts across India through authorised courier and logistics partners.",
    ],
    sections: [
      {
        heading: "Order Dispatch & Delivery",
        paragraphs: [
          "Orders are dispatched after payment confirmation and quality inspection. Estimated delivery timelines and applicable shipping charges are shown at checkout.",
          "Customers are requested to inspect the parcel upon delivery and report any visible transit damage within 48 hours with photographs and an unboxing video.",
        ],
      },
    ],
  },
  faq: {
    title: "Help & FAQs",
    effectiveDate: "10 December 2026",
    intro: [
      "Frequently asked questions about ordering new and pre-owned automotive spare parts from HS SPARE PARTS.",
    ],
    sections: [
      {
        heading: "How do I confirm part compatibility?",
        paragraphs: [
          "Please verify your vehicle make, model, manufacturing year, engine specification, and OEM part number before placing an order. You can also reach our support team on 9384333596 or hsspareparts01@gmail.com.",
        ],
      },
      {
        heading: "How do I report an issue with a delivered part?",
        paragraphs: [
          "Inspect the part immediately upon delivery and contact us within 48 hours with your order number, photographs, and an unboxing video wherever available.",
        ],
      },
    ],
  },
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const page = POLICY_PAGES[slug];
  if (!page) {
    return { title: "Page Not Found — HS Spare Parts" };
  }
  return {
    title: page.title,
    description: page.intro[0],
    alternates: {
      canonical: `/pages/${slug}`,
    },
    openGraph: {
      title: `${page.title} | HS Spare Parts`,
      description: page.intro[0],
      url: `https://www.hsspareparts.in/pages/${slug}`,
    },
  };
}

export default async function PolicyPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const page = POLICY_PAGES[slug];
  if (!page) {
    notFound();
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-xs font-bold text-gray-500 hover:text-ember transition-colors mb-6"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Back</span>
      </Link>

      <div className="bg-white rounded-2xl border border-gray-200/90 shadow-xs p-6 sm:p-10 space-y-8">
        <div className="border-b border-gray-100 pb-6">
          {page.subtitle && (
            <span className="inline-block text-[11px] font-black uppercase tracking-wider text-ember mb-2">
              {page.subtitle}
            </span>
          )}
          <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">
            {page.title}
          </h1>
          <p className="text-xs text-gray-500 mt-2">
            Effective Date: {page.effectiveDate}
          </p>
        </div>

        <div className="space-y-3 text-sm text-gray-700 leading-relaxed">
          {page.intro.map((p, idx) => (
            <p key={idx}>{p}</p>
          ))}
        </div>

        <div className="space-y-7">
          {page.sections.map((section) => (
            <section key={section.heading} className="space-y-2.5">
              <h2 className="text-base sm:text-lg font-bold text-gray-900">
                {section.heading}
              </h2>
              {section.paragraphs?.map((p, idx) => (
                <p key={idx} className="text-sm text-gray-600 leading-relaxed">
                  {p}
                </p>
              ))}
              {section.bullets && section.bullets.length > 0 && (
                <ul className="list-disc pl-5 space-y-1 text-sm text-gray-600">
                  {section.bullets.map((b, idx) => (
                    <li key={idx}>{b}</li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>

        {/* Grievance & Contact Card */}
        <div className="mt-8 pt-6 border-t border-gray-100 bg-[#F8F9FA] rounded-xl p-5 space-y-2 text-xs text-gray-600">
          <p className="font-black text-gray-900 uppercase tracking-wider">
            Customer Grievance Redressal &amp; Support
          </p>
          <div className="flex items-center gap-2">
            <PhoneCall className="w-3.5 h-3.5 text-ember shrink-0" />
            <span>{STORE_CONTACT_CONFIG.phoneDisplay}</span>
          </div>
          <div className="flex items-center gap-2">
            <Mail className="w-3.5 h-3.5 text-ember shrink-0" />
            <span>{STORE_CONTACT_CONFIG.supportEmail}</span>
          </div>
          <div className="flex items-start gap-2">
            <MapPin className="w-3.5 h-3.5 text-ember shrink-0 mt-0.5" />
            <span>{STORE_CONTACT_CONFIG.addressLines.join(", ")}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
