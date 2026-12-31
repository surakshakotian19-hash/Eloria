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
      eyebrow: 'Aftercare',
      title: 'Return & Warranty Policy',
      paragraphs: [
        'Formal return windows, inspection procedures, and warranty terms are pending final owner legal and business confirmation.',
      ],
    },
  };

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
