import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useStorefront } from '../../../context/StorefrontContext';
import { customerAccountService } from '../../../services/storefrontService';

export function InfoPage({ pageKey }) {
  const { user, chrome, notify } = useStorefront();
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const pages = {
    about: {
      eyebrow: 'About ELORIA',
      title: 'Warm Editorial Fine Diamond Jewellery',
      paragraphs: [
        'ELORIA is a diamond jewellery boutique uniting calm editorial aesthetics with clear stone and metal specification transparency.',
        'Both natural and lab-grown diamond collections are presented with honest origin, carat weight, metal purity, and ready-stock or made-to-order availability.',
      ],
    },
    faq: {
      eyebrow: 'Customer Guidance',
      title: 'Frequently Asked Questions',
      paragraphs: [
        'Natural vs. Lab-Grown Diamonds: Every product page explicitly lists diamond origin, carat weight, shape, and any available verified certificate details.',
        'Ready Stock vs. Made to Order: Pieces marked Ready Stock ship from vault inventory; Made-to-Order pieces display their estimated crafting lead time.',
      ],
    },
    privacy: {
      eyebrow: 'Legal & Privacy',
      title: 'Privacy Policy',
      paragraphs: [
        'Customer account credentials, addresses, wishlists, and order records are protected using Supabase Authentication and Row-Level Security.',
        'Final statutory business registration details and jurisdiction disclosures will be published upon Phase 5 owner confirmation.',
      ],
    },
    terms: {
      eyebrow: 'Legal & Terms',
      title: 'Terms & Conditions',
      paragraphs: [
        'All prices are displayed in INR and validated server-side prior to order confirmation.',
        'Payment settlement, GST invoicing, and insured courier terms are pending Phase 5 business confirmation.',
      ],
    },
    shipping: {
      eyebrow: 'Fulfilment',
      title: 'Shipping Policy',
      paragraphs: [
        'Insured high-value jewellery deliveries require signature confirmation at the destination address.',
        chrome.settings?.cod_enabled
          ? 'Cash on Delivery (COD) is available on eligible orders at checkout, alongside secure online payment via Razorpay.'
          : 'Online payment options are presented at checkout based on active merchant payment configuration.',
      ],
    },
    returns: {
      eyebrow: 'Aftercare & Buyer Protection',
      title: 'Return, Exchange & Refund Policy',
      paragraphs: [],
    },
  };

  if (pageKey === 'returns') {
    const brandName = chrome.settings?.brand_name || 'ELORIA';
    const supportEmail = chrome.settings?.support_email;
    const supportPhone = chrome.settings?.support_phone;

    const highlights = [
      { label: 'Return Window', value: '15 Days from Delivery' },
      { label: 'Damaged / Wrong Item', value: 'Report within 48 Hours' },
      { label: 'Quality Inspection', value: '2–3 Business Days' },
      { label: 'Refund Processing', value: '5–7 Business Days' },
    ];

    const sections = [
      {
        title: '1. Return & Exchange Eligibility',
        intro: `We want you to feel completely confident with every ${brandName} piece. Eligible ready-stock jewellery may be returned or exchanged within 15 calendar days of confirmed delivery, provided all of the following conditions are met:`,
        items: [
          'The piece is unworn, unused, and in its original, unaltered condition with no scratches, dents, or signs of wear.',
          'The original tamper-evident security tag remains attached and unbroken.',
          'All original packaging, jewellery box, pouch, and tax invoice are included.',
          'Any original diamond grading certificates (such as IGI, GIA, or SGL reports) and authenticity cards issued with the piece are returned intact.',
        ],
      },
      {
        title: '2. Non-Returnable Items',
        intro:
          'Due to the bespoke and high-value nature of fine jewellery, the following items are not eligible for standard return or exchange (except in cases of verified manufacturing defect or transit damage):',
        items: [
          'Made-to-Order, bespoke, or custom-designed pieces crafted specifically to your specifications.',
          'Engraved, monogrammed, or custom-resized jewellery.',
          'Pieces returned without original diamond certificates, missing security tags, or showing signs of wear, alteration, or repair by a third party.',
          'Items returned after the 15-day return window or clearly marked as final sale at checkout.',
        ],
      },
      {
        title: '3. Damaged, Defective, or Incorrect Deliveries',
        intro:
          'Every shipment is inspected and packed securely before dispatch. If your package arrives tampered with, damaged in transit, defective, or contains an incorrect item:',
        items: [
          'Do not accept a visibly tampered parcel at delivery—note the issue with the courier partner if possible.',
          'Contact our concierge within 48 hours of delivery with your Order Number, clear photographs, and an unboxing video showing the outer seal and item condition.',
          'Upon verification, we will arrange an insured reverse pickup and provide a replacement or full refund at no additional cost to you.',
        ],
      },
      {
        title: '4. How to Request a Return or Exchange',
        items: [
          'Step 1 — Submit a Request: Sign in to your account and submit a message through our Contact & Concierge page (or email our support team) with your Order Number, SKU, reason for return, and preferred resolution (refund or exchange).',
          'Step 2 — Approval & Insured Pickup: Once approved, we will share return instructions and arrange an insured reverse pickup for serviceable pincodes (a valid government ID may be requested by the courier for high-value pickup).',
          'Step 3 — Quality & Diamond Verification: Upon arrival at our vault, our gemologists and quality team inspect the piece, diamond specifications, weight, tags, and certificates within 2–3 business days.',
          'Step 4 — Resolution: Once the inspection passes, your refund or approved exchange will be initiated promptly and confirmed via email/account order status.',
        ],
      },
      {
        title: '5. Refund Methods & Timelines',
        intro:
          'Refunds are processed only after the returned item passes quality inspection. No refund is issued until the piece and all accompanying documentation are received and verified.',
        items: [
          'Online Payments (Razorpay — UPI, Cards, Net Banking): Refunded directly to your original payment method. Once initiated, funds typically reflect within 5–7 business days depending on your bank or card issuer.',
          'Cash on Delivery (COD) Orders: Refunded via bank transfer (NEFT/IMPS) after verifying your bank account details with our concierge team, typically within 5–7 business days after inspection approval.',
          'Non-Refundable Charges: Any COD handling fees, express shipping charges, or bank/FX fees are non-refundable unless the return is due to a damaged, defective, or incorrect shipment.',
          'Missing Certificate Deduction: If an original diamond certificate is missing or damaged upon return, a replacement grading/certification fee may apply or the return may be declined.',
        ],
      },
      {
        title: '6. Order Cancellations & Modifications',
        items: [
          'Before Dispatch: Ready-stock orders may be cancelled before dispatch by contacting our concierge with your Order Number. Prepaid cancellations are refunded to the original payment method within 5–7 business days.',
          'Made-to-Order Pieces: Cancellations are accepted only before crafting/production begins; once in production, bespoke pieces cannot be cancelled for a full refund.',
          'After Dispatch: Orders that have already shipped cannot be cancelled in transit and must follow the standard return process after delivery.',
        ],
      },
      {
        title: '7. Warranty, Resizing & Jewellery Care',
        intro: `${brandName} stands behind the craftsmanship of our settings and stone security. If you need assistance with prong tightening, ultrasonic cleaning, polishing, resizing guidance, or care advice after delivery, reach out to our concierge team for personalized support and service estimates.`,
      },
    ];

    return (
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-8">
        <div className="border-b border-border-subtle pb-6">
          <p className="eyebrow">Aftercare & Buyer Protection</p>
          <h1 className="mt-1 text-4xl">Return, Exchange & Refund Policy</h1>
          <p className="mt-3 max-w-[65ch] text-sm leading-relaxed text-text-secondary">
            Transparent return, exchange, cancellation, and refund guidelines for fine diamond
            jewellery purchased from {brandName}.
          </p>
          <p className="mt-2 text-xs text-text-muted">Last updated: December 31, 2026</p>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {highlights.map((item) => (
            <div
              key={item.label}
              className="rounded-lg border border-border-subtle bg-surface-card p-4"
            >
              <p className="text-[11px] uppercase tracking-wider text-text-muted">{item.label}</p>
              <p className="mt-1 text-sm font-semibold text-text-primary">{item.value}</p>
            </div>
          ))}
        </div>

        <div className="mt-8 grid gap-6">
          {sections.map((section) => (
            <section
              key={section.title}
              className="rounded-lg border border-border-subtle bg-surface-card p-6"
            >
              <h2 className="text-2xl text-text-primary">{section.title}</h2>
              {section.intro && (
                <p className="mt-2 text-sm leading-relaxed text-text-secondary">{section.intro}</p>
              )}
              {section.items && (
                <ul className="mt-3 grid gap-2 pl-5 text-sm leading-relaxed text-text-secondary">
                  {section.items.map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>

        <section className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-champagne-500/60 bg-surface-soft p-6">
          <div className="grid gap-1">
            <p className="eyebrow">Need Help With a Return?</p>
            <h2 className="text-2xl">Contact {brandName} Concierge</h2>
            <p className="text-xs text-text-secondary">
              Include your Order Number and item SKU for the fastest assistance.
              {supportEmail ? ` Email: ${supportEmail}` : ''}
              {supportPhone ? ` · Phone: ${supportPhone}` : ''}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/contact"
              className="inline-flex min-h-[42px] items-center justify-center rounded-full bg-olive-700 px-6 text-xs font-semibold tracking-wider text-ivory-50 no-underline hover:bg-olive-800"
            >
              Request Return / Support
            </Link>
            <Link
              to="/account/orders"
              className="inline-flex min-h-[42px] items-center justify-center rounded-full border border-taupe-400 px-5 text-xs font-semibold tracking-wider text-text-primary no-underline hover:bg-surface-card"
            >
              View My Orders
            </Link>
          </div>
        </section>
      </div>
    );
  }

  if (pageKey === 'contact') {
    const handleInquiry = async (e) => {
      e.preventDefault();
      if (!user) {
        notify('error', 'Please sign in to submit an inquiry linked to your account.');
        return;
      }
      if (message.trim().length < 5) {
        notify('error', 'Please enter a message (at least 5 characters).');
        return;
      }
      setSubmitting(true);
      try {
        await customerAccountService.submitSupportInquiry({
          customerId: user.id,
          customerEmail: user.email,
          message: message.trim(),
        });
        setMessage('');
        notify('success', 'Your inquiry has been submitted to ELORIA customer support.');
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'Unable to submit inquiry.');
      } finally {
        setSubmitting(false);
      }
    };

    return (
      <div className="mx-auto max-w-2xl px-4 py-12 sm:px-8">
        <p className="eyebrow">Concierge</p>
        <h1 className="mt-1 text-4xl">Contact ELORIA</h1>
        {chrome.settings?.support_email && (
          <p className="mt-3 text-sm text-text-secondary">
            Email: {chrome.settings.support_email}{' '}
            {chrome.settings.support_phone ? `· Phone: ${chrome.settings.support_phone}` : ''}
          </p>
        )}

        <form
          onSubmit={handleInquiry}
          className="mt-6 grid gap-4 rounded-lg border border-border-subtle bg-surface-card p-6 text-xs shadow-soft"
        >
          {!user && (
            <p className="text-text-secondary">
              <Link to="/login" className="font-semibold text-olive-700 underline">
                Sign in
              </Link>{' '}
              to send a tracked support inquiry directly to your account history.
            </p>
          )}
          <label className="grid gap-1 font-semibold">
            Message
            <textarea
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Ask about diamond sizing, metal purity, or an order..."
              className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-sm font-normal"
            />
          </label>
          <button
            type="submit"
            disabled={submitting || !user}
            className="min-h-[42px] cursor-pointer rounded-full bg-olive-700 px-6 font-semibold text-ivory-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? 'Sending...' : 'Send Inquiry'}
          </button>
        </form>
      </div>
    );
  }

  const content = pages[pageKey] ?? pages.about;
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-8">
      <p className="eyebrow">{content.eyebrow}</p>
      <h1 className="mt-1 text-4xl">{content.title}</h1>
      <div className="mt-6 grid gap-4 text-sm leading-relaxed text-text-secondary">
        {content.paragraphs.map((p) => (
          <p key={p}>{p}</p>
        ))}
      </div>
    </div>
  );
}
