// The welcome mail a new partner gets.
//
// Pure module: it builds the subject and the body and touches nothing, so the
// admin preview and the real send can never show two different mails.
//
// Partners have no login on the site, so the mail introduces the partnership and
// gives a way to reply. It never carries a password or a set-password link.

const escapeHtml = (value) =>
  String(value === undefined || value === null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export const PARTNER_WELCOME_FROM_NAME = 'ORLUXUS Team';

export function partnerFirstName(partner = {}) {
  const name = String(partner.nameEn || partner.nameAr || '').trim();
  return name.split(/\s+/)[0] || '';
}

export function partnerWelcomeSubject(partner = {}) {
  const name = partnerFirstName(partner);
  return name ? `Welcome to ORLUXUS, ${name}` : 'Welcome to ORLUXUS';
}

/**
 * The welcome mail, in Arabic and English in one message.
 *
 * `companyEmail` is where a reply goes, `siteUrl` is the site a partner is
 * invited to look at. Both are passed in so the mail never invents an address.
 */
export function buildPartnerWelcome({ partner = {}, companyEmail = 'info@orluxus.com', siteUrl = 'https://www.orluxus.com' } = {}) {
  const nameEn = String(partner.nameEn || partner.nameAr || '').trim();
  const nameAr = String(partner.nameAr || partner.nameEn || '').trim();
  const cityEn = String(partner.cityLabelEn || partner.city || '').trim();
  const cityAr = String(partner.cityLabelAr || partner.city || '').trim();
  const categoryEn = String(partner.categoryLabelEn || partner.category || '').trim();
  const categoryAr = String(partner.categoryLabelAr || partner.category || '').trim();
  const email = String(companyEmail || 'info@orluxus.com').trim();
  const site = String(siteUrl || 'https://www.orluxus.com').trim();

  const html = `<!DOCTYPE html>
<html>
<body style="margin:0;padding:24px;background:#0d1117;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#e6edf3">
  <div style="max-width:600px;margin:0 auto;background:#161b22;border:1px solid #30363d;border-radius:12px;overflow:hidden">
    <div style="padding:22px 24px;border-bottom:2px solid #d4af37">
      <div style="color:#d4af37;font-size:20px;letter-spacing:2px;font-weight:bold">ORLUXUS</div>
    </div>
    <div style="padding:24px">
      <p style="margin:0 0 14px;font-size:16px;color:#f0f6fc">Dear ${escapeHtml(nameEn)},</p>
      <p style="margin:0 0 12px;line-height:1.6">
        Thank you for joining ORLUXUS as a ${escapeHtml(categoryEn)}${cityEn ? ` in ${escapeHtml(cityEn)}` : ''}.
        Your page is being prepared and will be live on our site shortly.
      </p>
      <p style="margin:0 0 12px;line-height:1.6">
        We list verified partners only, and we handle the guests, the bookings and the payments.
        Anything you want changed on your page, or any booking you want to discuss, just reply to this mail.
      </p>
      <p style="margin:0 0 18px;line-height:1.6">
        <a href="${escapeHtml(site)}" style="color:#d4af37">${escapeHtml(site.replace(/^https?:\/\//, ''))}</a>
      </p>

      <hr style="border:0;border-top:1px solid #21262d;margin:20px 0" />

      <div dir="rtl" style="text-align:right;line-height:1.8">
        <p style="margin:0 0 12px;font-size:16px;color:#f0f6fc">عزيزنا ${escapeHtml(nameAr)}،</p>
        <p style="margin:0 0 12px">
          شكراً لانضمامكم إلى ORLUXUS كـ${escapeHtml(categoryAr)}${cityAr ? ` في ${escapeHtml(cityAr)}` : ''}.
          جاري تجهيز صفحتكم وستظهر على الموقع قريباً.
        </p>
        <p style="margin:0">
          نحن نعمل مع شركاء موثوقين فقط، ونتولى نحن الضيوف والحجوزات والمدفوعات.
          لأي تعديل تريدونه على الصفحة أو أي حجز تريدون مناقشته، ردوا على هذه الرسالة مباشرة.
        </p>
      </div>
    </div>
    <div style="padding:16px 24px;border-top:1px solid #21262d;color:#8b949e;font-size:12px">
      ORLUXUS Marketing and Branding Tourism LLC<br />
      <a href="mailto:${escapeHtml(email)}" style="color:#d4af37">${escapeHtml(email)}</a>
    </div>
  </div>
</body>
</html>`;

  return { subject: partnerWelcomeSubject(partner), html, to: String(partner.contactEmail || partner.email || '').trim(), fromName: PARTNER_WELCOME_FROM_NAME };
}
