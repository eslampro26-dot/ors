import nodemailer from 'nodemailer';
import { getSettings } from '@/lib/db.admin';
import { buildAgentWelcome, issueWelcomeToken, setPasswordUrl } from '@/lib/agentWelcome';
import { generateContract } from '@/lib/contractGenerator';
import { loadStoredSmtp, resolveSmtp } from '@/lib/smtpConfig';

// Sender defaults. Credentials are resolved per send in lib/smtpConfig so a
// settings change takes effect without a redeploy.
const COMPANY_EMAIL_DEFAULT = process.env.COMPANY_EMAIL || 'info@orluxus.com';

const EMERGENCY_PHONE = '+201038820014';
const CUSTOMER_SERVICE_PHONE = '+201038820019';

/**
 * Builds the responsive HTML email template for booking invoices & tickets
 */
export function buildBookingInvoiceHTML(data) {
  const {
    customerName, email, phone, whatsapp, date, travelers,
    serviceName, originalAmount, discountAmount, finalAmount,
    paymentType, txId, extras, pickupLocation, promoCode,
    agentName, children, infants, specialRequests,
    bookingDateTime, adultPrice, childPrice, infantPrice,
    status
  } = data;

  const isConfirmed = status === 'Confirmed' || status === 'مؤكد' || paymentType === 'paytabs' || paymentType === 'card';
  const isBank = paymentType === 'bank_transfer';
  const isOnsite = paymentType === 'onsite' || paymentType === 'cash';
  const paymentStatus = isOnsite
    ? (isConfirmed ? 'BOOKING CONFIRMED · PAY ON ARRIVAL' : 'PAY ON ARRIVAL')
    : (isConfirmed ? 'PAID & CONFIRMED' : (isBank ? 'PENDING BANK TRANSFER' : 'CONFIRMED'));

  const invoiceNo = String(txId || data.id || Date.now().toString()).replace(/[^a-zA-Z0-9]/g, '').slice(-8).toUpperCase();
  // Full customer-facing reference — must exactly match what /api/booking-lookup accepts
  const bookingRef = String(txId || data.bookingRefCode || data.id || '').toUpperCase();

  const numAdults = Number(travelers) || 1;
  const numChildren = Number(children) || 0;
  const numInfants = Number(infants) || 0;
  const travelerSummary = [
    `${numAdults} ${numAdults === 1 ? 'Adult' : 'Adults'}`,
    numChildren > 0 && `${numChildren} ${numChildren === 1 ? 'Child' : 'Children'}`,
    numInfants > 0 && `${numInfants} ${numInfants === 1 ? 'Infant' : 'Infants'}`,
  ].filter(Boolean).join(' + ');
  const adultPriceVal = Number(adultPrice) || (originalAmount / numAdults) || 0;
  const childPriceVal = Number(childPrice) || 0;
  const infantPriceVal = Number(infantPrice) || 0;

  const adultTotal = numAdults * adultPriceVal;
  const childTotal = numChildren * childPriceVal;
  const infantTotal = numInfants * infantPriceVal;

  const lang = (data.locale || data.customerLanguage || 'en').toLowerCase();
  const isAr = lang === 'ar';

  return `
<!DOCTYPE html>
<html lang="${lang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>ORLUXUS Official Booking Confirmation - #${invoiceNo}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #0d1117; color: #e6edf3; margin: 0; padding: 20px; }
    .container { max-width: 650px; margin: 0 auto; background: #161b22; border: 1px solid #30363d; border-radius: 12px; overflow: hidden; box-shadow: 0 10px 30px rgba(0,0,0,0.5); }
    .header { background: linear-gradient(135deg, #1f293d 0%, #0d1117 100%); padding: 30px 25px; text-align: center; border-bottom: 2px solid #d4af37; }
    .header h1 { color: #d4af37; margin: 0; font-size: 26px; letter-spacing: 2px; text-transform: uppercase; }
    .header p { color: #8b949e; margin: 5px 0 0; font-size: 13px; }
    .badge { display: inline-block; padding: 6px 16px; border-radius: 20px; font-weight: bold; font-size: 13px; margin-top: 15px; }
    .badge-success { background: rgba(16, 185, 129, 0.15); color: #10b981; border: 1px solid #10b981; }
    .badge-pending { background: rgba(245, 158, 11, 0.15); color: #f59e0b; border: 1px solid #f59e0b; }
    .content { padding: 25px; }
    .section-title { color: #d4af37; font-size: 15px; font-weight: bold; text-transform: uppercase; margin-bottom: 12px; border-bottom: 1px solid #21262d; padding-bottom: 6px; }
    .info-table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
    .info-table td { padding: 8px 0; font-size: 14px; }
    .info-label { color: #8b949e; width: 40%; }
    .info-val { color: #f0f6fc; font-weight: 600; text-align: right; }
    .summary-card { background: #0d1117; border: 1px solid #30363d; border-radius: 8px; padding: 15px; margin-bottom: 20px; }
    .price-row { display: flex; justify-content: space-between; margin-bottom: 6px; font-size: 14px; }
    .price-total { display: flex; justify-content: space-between; border-top: 1px solid #30363d; padding-top: 10px; margin-top: 10px; font-size: 18px; font-weight: bold; color: #10b981; }
    .contact-box { background: rgba(212, 175, 55, 0.08); border: 1px solid rgba(212, 175, 55, 0.3); border-radius: 8px; padding: 15px; text-align: center; margin-top: 20px; }
    .contact-box a { color: #d4af37; text-decoration: none; font-weight: bold; }
    .footer { text-align: center; padding: 20px; font-size: 12px; color: #8b949e; border-top: 1px solid #21262d; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>ORLUXUS</h1>
      <p>Luxury Travel & VIP Excursions</p>
      <div class="badge ${isConfirmed && !isOnsite ? 'badge-success' : 'badge-pending'}">
        ✓ ${paymentStatus}
      </div>
    </div>
    
    <div class="content">
      <div class="section-title">🎫 Traveler & Excursion Information</div>
      <table class="info-table">
        <tr>
          <td class="info-label">Guest Name:</td>
          <td class="info-val">${customerName || 'Valued Guest'}</td>
        </tr>
        <tr>
          <td class="info-label">Booking Reference:</td>
          <td class="info-val" style="color: #d4af37; font-family: monospace; font-size: 16px;">${bookingRef || '#' + invoiceNo}</td>
        </tr>
        <tr>
          <td class="info-label">Service / Tour:</td>
          <td class="info-val">${serviceName || 'Excursion'}</td>
        </tr>
        <tr>
          <td class="info-label">Date:</td>
          <td class="info-val">${date || 'Scheduled Date'}</td>
        </tr>
        <tr>
          <td class="info-label">Travelers:</td>
          <td class="info-val">${travelerSummary}</td>
        </tr>
        ${pickupLocation ? `
        <tr>
          <td class="info-label">Pickup Location:</td>
          <td class="info-val">${pickupLocation}</td>
        </tr>
        ` : ''}
        ${specialRequests ? `
        <tr>
          <td class="info-label">Special Requests:</td>
          <td class="info-val">${specialRequests}</td>
        </tr>
        ` : ''}
      </table>

      <div style="text-align:center; margin: 20px 0;">
        <a href="${process.env.SITE_URL || 'https://www.orluxus.com'}/booking-confirmation?ref=${encodeURIComponent(bookingRef)}" style="display:inline-block; background:linear-gradient(135deg,#d4af37,#b8860b); color:#0d1117; font-weight:bold; font-size:14px; padding:12px 28px; border-radius:8px; text-decoration:none;">
          🔑 ${isAr ? 'عرض وإدارة الحجز (My Booking)' : 'View & Manage Booking'}
        </a>
        <p style="font-size:12px; color:#8b949e; margin:8px 0 0;">${isAr ? 'ستحتاج إلى إدخال البريد الإلكتروني أو رقم الهاتف المستخدم في الحجز' : 'You will need the email or phone used for this booking'}</p>
      </div>

      <div class="section-title">💳 Payment Summary</div>
      <div class="summary-card">
        <table style="width:100%; border-collapse: collapse;">
          ${(() => {
            const bCurr = (data.original_currency || data.currency || 'EUR').toUpperCase();
            const currSymbol = (bCurr === 'EGP' || bCurr === 'LE') ? 'EGP' : (bCurr === 'USD' ? '$' : (bCurr === 'GBP' ? '£' : '€'));
            const fmt = (v) => currSymbol === '€' || currSymbol === '$' || currSymbol === '£' ? `${currSymbol}${Number(v || 0).toFixed(2)}` : `${Number(v || 0).toFixed(2)} ${currSymbol}`;
            const personTotal = adultTotal + childTotal + infantTotal;
            const extrasAmt = Number(originalAmount) - personTotal;
            const payable = finalAmount ?? originalAmount;

            return `
          <tr>
            <td style="color:#8b949e; padding: 4px 0;">Base Fare (${numAdults} Adults):</td>
            <td style="text-align:right; font-weight:600; color:#f0f6fc;">${fmt(adultTotal)}</td>
          </tr>
          ${numChildren > 0 ? `
          <tr>
            <td style="color:#8b949e; padding: 4px 0;">Children (${numChildren}x):</td>
            <td style="text-align:right; font-weight:600; color:#f0f6fc;">${fmt(childTotal)}</td>
          </tr>
          ` : ''}
          ${numInfants > 0 ? `
          <tr>
            <td style="color:#8b949e; padding: 4px 0;">Infants (${numInfants}x):</td>
            <td style="text-align:right; font-weight:600; color:#f0f6fc;">${fmt(infantTotal)}</td>
          </tr>
          ` : ''}
          ${extrasAmt > 0.01 ? `
          <tr>
            <td style="color:#8b949e; padding: 4px 0;">🎁 ${data.extras ? `Additional Services (${data.extras})` : 'Additional Services / Extras'}:</td>
            <td style="text-align:right; font-weight:600; color:#f0f6fc;">${fmt(extrasAmt)}</td>
          </tr>` : ''}
          ${discountAmount > 0 ? `
          <tr>
            <td style="color:#10b981; padding: 4px 0;">Discount Applied (${promoCode || 'Promo'}):</td>
            <td style="text-align:right; font-weight:600; color:#10b981;">-${fmt(discountAmount)}</td>
          </tr>
          ` : ''}
          <tr style="border-top: 1px solid #30363d;">
            <td style="padding-top: 10px; font-weight:bold; font-size:15px; color:#d4af37;">
              ${isOnsite ? '💵 Amount Due upon Arrival (Cash):' : (isBank ? '⏳ Amount to Transfer:' : 'Total Paid:')}
            </td>
            <td style="padding-top: 10px; text-align:right; font-weight:bold; font-size:18px; color:${isOnsite ? '#f59e0b' : '#10b981'};">
              ${data.original_currency && data.original_currency !== 'EGP' && data.final_egp_amount
                ? `${fmt(payable)} <span style="font-size:13px; color:#8b949e; display:block;">(${Number(data.final_egp_amount).toLocaleString()} EGP)</span>`
                : fmt(payable)}
            </td>
          </tr>
            `;
          })()}
        </table>
      </div>

      <div class="contact-box">
        <div style="font-weight: bold; color: #d4af37; margin-bottom: 5px;">📞 24/7 VIP Concierge & Guest Support</div>
        <div style="font-size: 13px; color: #8b949e;">WhatsApp: <a href="https://wa.me/${CUSTOMER_SERVICE_PHONE.replace(/[^0-9]/g, '')}">${CUSTOMER_SERVICE_PHONE}</a></div>
        <div style="font-size: 13px; color: #8b949e;">Emergency: <a href="tel:${EMERGENCY_PHONE}">${EMERGENCY_PHONE}</a></div>
      </div>

    </div>

    <div class="footer">
      <p style="margin: 0 0 6px 0; font-weight: bold; color: #f0f6fc;">ORLUXUS Marketing and Branding Tourism LLC • Verified Travel &amp; Excursions Partner</p>
      <p style="margin: 0 0 6px 0;">
        📍 <a href="https://maps.app.goo.gl/7tsNKEHJ8cEBcR9Q6" target="_blank" style="color: #d4af37; text-decoration: underline;">3rd Floor, Building 11, Behind Beitak, Taqseem Tareeq El Nasr St - 111, Hurghada, Red Sea</a>
      </p>
      <p style="margin: 0; font-size: 11px; color: #8b949e;">This is an automated official booking voucher. Please keep this email as your valid digital ticket upon arrival.</p>
    </div>
  </div>
</body>
</html>
  `;
}

/**
 * One small transactional notice, sent with the same account the booking mail
 * uses. Used for the on-request flow: the admin hears that a request arrived,
 * the customer hears the answer. A failure is logged and never blocks the
 * booking.
 */
export async function sendSimpleMail({ to, subject, html, fromName }) {
  const address = String(to || '').trim();
  if (!address) return { success: false, error: 'No recipient' };
  try {
    const settings = await getSettings().catch(() => ({}));
    let storedSmtp = null;
    try {
      const { getAdminDb } = await import('@/lib/firebaseAdmin');
      storedSmtp = await loadStoredSmtp(getAdminDb());
    } catch (e) {
      console.warn('[serverEmail] serverConfig/smtp unreadable:', e?.message);
    }
    const smtp = resolveSmtp({ stored: storedSmtp, env: process.env, settings: settings || {} });
    if (!smtp || !smtp.user || !smtp.pass) {
      return { success: false, error: 'SMTP credentials missing' };
    }
    const transporter = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure === true,
      auth: { user: smtp.user, pass: smtp.pass },
      tls: { rejectUnauthorized: false },
    });
    const info = await transporter.sendMail({
      from: `"${fromName || smtp.fromName || 'ORLUXUS'}" <${smtp.user}>`,
      to: address,
      replyTo: settings?.companyEmail || COMPANY_EMAIL_DEFAULT,
      subject,
      html,
    });
    return { success: true, messageId: info.messageId };
  } catch (e) {
    console.error('[serverEmail] notice failed:', e?.message);
    return { success: false, error: e?.message };
  }
}

function noticeShell(title, bodyHtml) {
  return `<!DOCTYPE html><html><body style="margin:0;padding:24px;background:#0d1117;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#e6edf3">
  <div style="max-width:600px;margin:0 auto;background:#161b22;border:1px solid #30363d;border-radius:12px;overflow:hidden">
    <div style="padding:22px 24px;border-bottom:2px solid #d4af37">
      <div style="color:#d4af37;font-size:20px;letter-spacing:2px;font-weight:bold">ORLUXUS</div>
    </div>
    <div style="padding:24px">
      <h2 style="margin:0 0 14px;font-size:18px;color:#f0f6fc">${title}</h2>
      ${bodyHtml}
    </div>
    <div style="padding:16px 24px;border-top:1px solid #21262d;color:#8b949e;font-size:12px">
      ORLUXUS Marketing and Branding Tourism LLC
    </div>
  </div></body></html>`;
}

/** Tell the admin a request is waiting for an answer. */
export async function sendBookingRequestNotice(booking) {
  try {
    const settings = await getSettings().catch(() => ({}));
    const to = settings?.companyEmail || COMPANY_EMAIL_DEFAULT;
    const ref = String(booking?.txId || booking?.id || '').toUpperCase();
    const rows = [
      ['Booking', ref],
      ['Customer', booking?.customer || booking?.customerName || ''],
      ['Service', booking?.service || booking?.serviceName || ''],
      ['Date', booking?.date || ''],
      ['Travellers', booking?.travelers || ''],
      ['Total', booking?.finalAmount ? `${booking.finalAmount} EUR` : ''],
      ['Payment', booking?.paymentType || ''],
    ].filter(([, v]) => v !== '' && v !== undefined && v !== null);
    const html = noticeShell(
      'A new request is waiting for your answer',
      `<p style="margin:0 0 12px;color:#8b949e;line-height:1.6">This service takes bookings on request. Confirm the availability in the admin panel; nothing is confirmed to the customer yet.</p>
       <table style="width:100%;border-collapse:collapse">${rows
         .map(([k, v]) => `<tr><td style="padding:6px 0;color:#8b949e">${k}</td><td style="padding:6px 0;text-align:right;font-weight:600">${String(v)}</td></tr>`)
         .join('')}</table>`
    );
    return await sendSimpleMail({ to, subject: `[ORLUXUS] Request to confirm — ${booking?.service || 'Booking'} (${ref})`, html });
  } catch (e) {
    console.error('[serverEmail] request notice failed:', e?.message);
    return { success: false, error: e?.message };
  }
}

/** Tell the customer what the answer was. */
export async function sendRequestAnswerNotice(booking, outcome) {
  try {
    const to = booking?.email || booking?.customerEmail;
    if (!to) return { success: false, error: 'No customer email' };
    const ref = String(booking?.txId || booking?.id || '').toUpperCase();
    const accepted = outcome === 'confirmed';
    const change = outcome === 'change';
    const awaitingPay = outcome === 'pending_payment';
    const title = accepted
      ? 'Your booking is confirmed'
      : awaitingPay
        ? 'Your request is accepted — one step left'
        : change
          ? 'One detail to change before we confirm'
          : 'We could not confirm availability';
    const payBlock = awaitingPay
      ? `<p style="margin:0 0 12px;color:#8b949e;line-height:1.6">Availability is confirmed for <strong style="color:#f0f6fc">${booking?.service || 'your booking'}</strong> on ${booking?.date || 'the requested date'}. To hold it, complete the payment of <strong style="color:#d4af37">${booking?.payAmountEgp ? `${booking.payAmountEgp} EGP` : 'the amount on your booking'}</strong>.</p>
         <p style="margin:0 0 12px"><a href="${booking?.payLink || '#'}" style="display:inline-block;background:#d4af37;color:#0d1117;font-weight:bold;padding:12px 22px;border-radius:8px;text-decoration:none">Pay now</a></p>
         <p style="margin:0 0 12px;color:#8b949e;font-size:12px;line-height:1.6">The amount was fixed when we accepted your request. If it is not paid, the booking simply stays open — nothing is charged automatically.</p>`
      : '';
    const body = accepted
      ? `<p style="margin:0 0 12px;color:#8b949e;line-height:1.6">Availability is confirmed for <strong style="color:#f0f6fc">${booking?.service || 'your booking'}</strong> on ${booking?.date || 'the requested date'}.</p>`
      : change
        ? `<p style="margin:0 0 12px;color:#8b949e;line-height:1.6">We are holding your request for <strong style="color:#f0f6fc">${booking?.service || 'your booking'}</strong> on ${booking?.date || 'the requested date'}, and we need one change before we can confirm it.</p><p style="margin:0 0 12px;color:#8b949e;line-height:1.6">${String(booking?.changeNote || '')}</p>`
        : `<p style="margin:0 0 12px;color:#8b949e;line-height:1.6">We could not confirm availability for <strong style="color:#f0f6fc">${booking?.service || 'your booking'}</strong> on ${booking?.date || 'the requested date'}. If any payment was taken it is being returned to you.</p>`;
    const html = noticeShell(title, `${payBlock}${body}<p style="margin:0;color:#8b949e">Booking reference <strong style="color:#d4af37">${ref}</strong></p>`);
    return await sendSimpleMail({ to, subject: `[ORLUXUS] ${title} — ${ref}`, html });
  } catch (e) {
    console.error('[serverEmail] answer notice failed:', e?.message);
    return { success: false, error: e?.message };
  }
}

/**
 * Dispatch booking confirmation email to Guest and Company
 */
export async function sendBookingEmailServer(bookingData) {
  try {
    const settings = await getSettings();

    // One resolution rule for every send (see lib/smtpConfig): the admin's
    // saved configuration when it is active, then server-only env vars, then
    // the legacy fields on the settings document.
    let storedSmtp = null;
    try {
      const { getAdminDb } = await import('@/lib/firebaseAdmin');
      storedSmtp = await loadStoredSmtp(getAdminDb());
    } catch (e) {
      console.warn('[serverEmail] serverConfig/smtp unreadable:', e?.message);
    }

    const smtp = resolveSmtp({ stored: storedSmtp, env: process.env, settings: settings || {} });

    const activeSmtpHost = smtp?.host || '';
    const activeSmtpPort = smtp?.port || 465;
    const activeSmtpSecure = smtp?.secure === true;
    const activeSmtpUser = smtp?.user || '';
    const activeSmtpPass = smtp?.pass || '';
    const activeCompanyEmail = settings?.companyEmail || COMPANY_EMAIL_DEFAULT;

    const guestEmail = bookingData.email || bookingData.customerEmail;
    if (!guestEmail) {
      console.warn('[serverEmail] No guest email provided in booking data.');
      return { success: false, error: 'No guest email provided' };
    }

    if (!activeSmtpUser || !activeSmtpPass) {
      console.warn('[serverEmail] SMTP credentials not configured in settings. Email skipped.');
      return { success: false, error: 'SMTP credentials missing in settings' };
    }

    const transporter = nodemailer.createTransport({
      host: activeSmtpHost,
      port: activeSmtpPort,
      secure: activeSmtpSecure,
      auth: { user: activeSmtpUser, pass: activeSmtpPass },
      tls: { rejectUnauthorized: false }
    });

    const htmlContent = buildBookingInvoiceHTML(bookingData);
    const refCode = String(bookingData.txId || bookingData.bookingRefCode || bookingData.id || Date.now().toString()).toUpperCase();
    const serviceTitle = bookingData.serviceName || bookingData.service || 'Travel Tour';
    const guestSubject = `[ORLUXUS] Official Booking Confirmation & Ticket — ${serviceTitle} (#${refCode})`;

    // 1. Send to GUEST (Customer)
    const guestMailOptions = {
      from: `"ORLUXUS Luxury Travel" <${activeSmtpUser}>`,
      to: guestEmail,
      replyTo: activeCompanyEmail,
      subject: guestSubject,
      html: htmlContent,
      headers: {
        'X-Priority': '1',
        'X-MSMail-Priority': 'High',
        'Importance': 'High'
      }
    };

    const guestSendResult = await transporter.sendMail(guestMailOptions);
    console.log('[serverEmail] Guest confirmation sent to:', guestEmail, 'MessageId:', guestSendResult.messageId);

    // 2. Send to COMPANY (Admin Gmail)
    const companyMailOptions = {
      from: `"ORLUXUS Bookings" <${activeSmtpUser}>`,
      to: activeCompanyEmail,
      subject: `[NEW CONFIRMED BOOKING] ${bookingData.customerName || bookingData.customer} | ${serviceTitle}`,
      html: htmlContent
    };

    await transporter.sendMail(companyMailOptions);
    console.log('[serverEmail] Company copy sent to:', activeCompanyEmail);

    return { success: true, messageId: guestSendResult.messageId };
  } catch (error) {
    console.error('[serverEmail] Error sending booking confirmation email:', error);
    return { success: false, error: error.message };
  }
}

/**
 * The welcome mail a new partner (agent) gets, and the one-time link in it.
 *
 * The token is issued here, its hash is written to the agent by the caller, and
 * only the plaintext link goes into the mail. A send failure is logged and
 * returned, never thrown: the account exists either way and the admin can resend.
 */
export async function sendAgentWelcome({ agent, siteUrl, tokenRecord }) {
  const settings = await getSettings().catch(() => ({}));
  const companyEmail = settings?.companyEmail || COMPANY_EMAIL_DEFAULT;
  const site = siteUrl || process.env.NEXT_PUBLIC_SITE_URL || 'https://www.orluxus.com';
  const record = tokenRecord || issueWelcomeToken();
  const { subject, html, to, fromName, code, username } = buildAgentWelcome({
    agent: agent || {},
    companyEmail,
    siteUrl: site,
    setPasswordLink: setPasswordUrl(site, record.token),
    expiresHours: record.ttlHours,
  });
  if (!to) return { success: false, error: 'No partner email address', tokenRecord: record };
  const result = await sendSimpleMail({ to, subject, html, fromName });
  if (!result.success) {
    console.warn('[serverEmail] agent welcome failed:', result.error);
  }
  return { ...result, to, subject, code, username, tokenRecord: record };
}
