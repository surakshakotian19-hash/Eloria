import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

function formatInrPlain(minorUnits) {
  const num = (Number(minorUnits || 0) / 100).toFixed(2);
  return `INR ${num}`;
}

/**
 * Generates an immutable Tax Invoice PDF strictly from stored invoice snapshots.
 * Never reads live mutable product or tax configuration tables.
 */
export async function generateInvoicePdfBytes({ invoice, order }) {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595.28, 841.89]); // A4
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontSerif = await pdfDoc.embedFont(StandardFonts.TimesRomanBold);

  const deepBrown = rgb(64 / 255, 55 / 255, 47 / 255);
  const muted = rgb(117 / 255, 104 / 255, 91 / 255);
  const olive = rgb(81 / 255, 77 / 255, 56 / 255);
  const border = rgb(215 / 255, 200 / 255, 181 / 255);

  const seller = invoice.seller_legal_snapshot || {};
  const buyer = invoice.buyer_snapshot || {};
  const shippingAddr = buyer.shipping_address || order?.shipping_address_snapshot || {};
  const items = Array.isArray(invoice.line_items_snapshot) ? invoice.line_items_snapshot : [];
  const taxSummary = invoice.tax_summary_snapshot || invoice.tax_snapshot || {};

  let y = 790;
  const left = 48;
  const right = 547;

  // Header
  page.drawText(String(seller.brand_name || 'ELORIA').toUpperCase(), {
    x: left,
    y,
    size: 22,
    font: fontSerif,
    color: olive,
  });
  page.drawText('TAX INVOICE', {
    x: 430,
    y,
    size: 14,
    font: fontBold,
    color: deepBrown,
  });

  y -= 20;
  page.drawText(`Invoice No: ${invoice.invoice_number}`, {
    x: left,
    y,
    size: 9,
    font: fontBold,
    color: deepBrown,
  });
  page.drawText(
    `Date: ${new Date(invoice.invoice_date || invoice.issued_at || invoice.created_at).toISOString().slice(0, 10)}`,
    { x: 430, y, size: 9, font: fontRegular, color: muted },
  );

  y -= 14;
  page.drawText(`Order Ref: ${order?.order_number || ''}`, {
    x: left,
    y,
    size: 9,
    font: fontRegular,
    color: muted,
  });
  page.drawText(
    `Payment: ${String(invoice.payment_method || order?.payment_method || '').toUpperCase()}`,
    {
      x: 430,
      y,
      size: 9,
      font: fontRegular,
      color: muted,
    },
  );

  if (invoice.payment_reference) {
    y -= 12;
    page.drawText(`Payment Ref: ${invoice.payment_reference}`, {
      x: left,
      y,
      size: 8.5,
      font: fontRegular,
      color: muted,
    });
  }

  y -= 14;
  page.drawLine({ start: { x: left, y }, end: { x: right, y }, thickness: 1, color: border });
  y -= 18;

  // Seller & Buyer columns
  page.drawText('SELLER', { x: left, y, size: 8, font: fontBold, color: olive });
  page.drawText('BILL TO / SHIP TO', { x: 310, y, size: 8, font: fontBold, color: olive });
  y -= 14;

  const sellerLines = [
    seller.legal_name || seller.brand_name || 'ELORIA (Legal Name Pending)',
    seller.registered_address || 'Registered Address Pending Confirmation',
    seller.registered_state ? `State: ${seller.registered_state}` : '',
    seller.gstin ? `GSTIN: ${seller.gstin}` : 'GSTIN: Unregistered / Pending',
    seller.support_email || '',
  ].filter(Boolean);

  const buyerLines = [
    buyer.customer_name || shippingAddr.recipient_name || order?.customer_name || '',
    buyer.customer_email || order?.customer_email || '',
    [shippingAddr.line1, shippingAddr.line2].filter(Boolean).join(', '),
    [shippingAddr.city, shippingAddr.state, shippingAddr.postal_code].filter(Boolean).join(', '),
    buyer.place_of_supply_state ? `Place of Supply: ${buyer.place_of_supply_state}` : '',
  ].filter(Boolean);

  const maxPartyLines = Math.max(sellerLines.length, buyerLines.length);
  for (let i = 0; i < maxPartyLines; i++) {
    if (sellerLines[i]) {
      page.drawText(String(sellerLines[i]).slice(0, 48), {
        x: left,
        y,
        size: 8.5,
        font: fontRegular,
        color: deepBrown,
      });
    }
    if (buyerLines[i]) {
      page.drawText(String(buyerLines[i]).slice(0, 48), {
        x: 310,
        y,
        size: 8.5,
        font: fontRegular,
        color: deepBrown,
      });
    }
    y -= 12;
  }

  y -= 10;
  page.drawLine({ start: { x: left, y }, end: { x: right, y }, thickness: 1, color: border });
  y -= 16;

  // Table Header
  page.drawText('ITEM / SKU', { x: left, y, size: 8, font: fontBold, color: olive });
  page.drawText('HSN', { x: 245, y, size: 8, font: fontBold, color: olive });
  page.drawText('QTY', { x: 295, y, size: 8, font: fontBold, color: olive });
  page.drawText('TAXABLE', { x: 335, y, size: 8, font: fontBold, color: olive });
  page.drawText('GST', { x: 415, y, size: 8, font: fontBold, color: olive });
  page.drawText('TOTAL', { x: 485, y, size: 8, font: fontBold, color: olive });

  y -= 10;
  page.drawLine({ start: { x: left, y }, end: { x: right, y }, thickness: 0.75, color: border });
  y -= 14;

  for (const item of items) {
    if (y < 140) break;
    const itemTax =
      Number(item.cgst_minor || 0) + Number(item.sgst_minor || 0) + Number(item.igst_minor || 0);
    const titleStr = String(item.title || '').slice(0, 34);
    const skuStr = String(item.sku || '').slice(0, 26);

    page.drawText(titleStr, { x: left, y, size: 8.5, font: fontBold, color: deepBrown });
    page.drawText(String(item.hsn_code || '-'), {
      x: 245,
      y,
      size: 8.5,
      font: fontRegular,
      color: deepBrown,
    });
    page.drawText(String(item.quantity || 1), {
      x: 298,
      y,
      size: 8.5,
      font: fontRegular,
      color: deepBrown,
    });
    page.drawText(formatInrPlain(item.taxable_value_minor ?? item.line_total_minor), {
      x: 335,
      y,
      size: 8.5,
      font: fontRegular,
      color: deepBrown,
    });
    page.drawText(formatInrPlain(itemTax), {
      x: 415,
      y,
      size: 8.5,
      font: fontRegular,
      color: deepBrown,
    });
    page.drawText(formatInrPlain(item.line_total_minor), {
      x: 485,
      y,
      size: 8.5,
      font: fontBold,
      color: deepBrown,
    });

    y -= 11;
    if (skuStr || item.variant) {
      page.drawText(`${skuStr}${item.variant ? ` | ${item.variant}` : ''}`.slice(0, 44), {
        x: left,
        y,
        size: 7.5,
        font: fontRegular,
        color: muted,
      });
      y -= 12;
    }
  }

  y -= 8;
  page.drawLine({ start: { x: left, y }, end: { x: right, y }, thickness: 1, color: border });
  y -= 18;

  // Totals Summary
  const summaryRows = [
    ['Subtotal', formatInrPlain(order?.subtotal_minor ?? invoice.total_minor)],
    order?.discount_minor > 0 ? ['Discount', `-${formatInrPlain(order.discount_minor)}`] : null,
    taxSummary.cgst_total_minor > 0 ? ['CGST', formatInrPlain(taxSummary.cgst_total_minor)] : null,
    taxSummary.sgst_total_minor > 0 ? ['SGST', formatInrPlain(taxSummary.sgst_total_minor)] : null,
    taxSummary.igst_total_minor > 0 ? ['IGST', formatInrPlain(taxSummary.igst_total_minor)] : null,
    ['Total Tax', formatInrPlain(order?.tax_total_minor ?? taxSummary.tax_total_minor ?? 0)],
    ['Shipping', formatInrPlain(invoice.shipping_minor ?? order?.shipping_minor ?? 0)],
  ].filter(Boolean);

  for (const [label, val] of summaryRows) {
    page.drawText(label, { x: 350, y, size: 9, font: fontRegular, color: muted });
    page.drawText(val, { x: 475, y, size: 9, font: fontRegular, color: deepBrown });
    y -= 14;
  }

  page.drawLine({
    start: { x: 350, y: y + 4 },
    end: { x: right, y: y + 4 },
    thickness: 1,
    color: olive,
  });
  y -= 8;
  page.drawText('GRAND TOTAL', { x: 350, y, size: 10, font: fontBold, color: olive });
  page.drawText(formatInrPlain(invoice.total_minor), {
    x: 475,
    y,
    size: 10,
    font: fontBold,
    color: deepBrown,
  });

  y -= 32;
  page.drawText(
    'This is an electronically generated invoice snapshot preserving pricing and tax values at order time.',
    { x: left, y, size: 7.5, font: fontRegular, color: muted },
  );

  return pdfDoc.save();
}
