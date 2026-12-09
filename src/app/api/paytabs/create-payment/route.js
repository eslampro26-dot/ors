import { getSettings, getBookings } from '@/lib/db.admin';
import { calculateEgpSettlement } from '@/lib/currency';
import { isAdminRequest } from '@/lib/auth';
import { noStoreJson } from '@/lib/apiHeaders';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

export async function POST(request) {
  try {
    const paymentData = await request.json();
    const settings = await getSettings();

    const profileId = process.env.PAYTABS_PROFILE_ID || settings?.paytabsProfileId || '';
    const serverKey = process.env.PAYTABS_SERVER_KEY || settings?.paytabsServerKey || '';
    const paytabsApiUrl = process.env.PAYTABS_API_URL || settings?.paytabsApiUrl || 'https://secure-egypt.paytabs.com/payment/request';
    const paytabsEnabled = settings?.paytabsEnabled === true || settings?.paytabsEnabled === 'true';

    if (!paytabsEnabled) {
      return noStoreJson({ 
        success: false, 
        error: 'Paytabs payment gateway is currently disabled in Admin Settings' 
      }, { status: 400 });
    }

    if (!profileId || !serverKey) {
      return noStoreJson({ 
        success: false, 
        error: 'Paytabs credentials (Profile ID / Server Key) are not configured yet in Admin Settings' 
      }, { status: 400 });
    }

    const cleanProfileId = String(profileId).trim();
    const cleanServerKey = String(serverKey).trim();
    const primaryUrl = paytabsApiUrl || 'https://secure-egypt.paytabs.com/payment/request';

    // --- Bind the charge to a server-created booking; client amounts are never trusted ---
    const orderId = String(paymentData.orderId || paymentData.cart_id || '').trim();
    if (!orderId) {
      return noStoreJson({ success: false, error: 'Missing order reference.' }, { status: 400 });
    }

    // The amount is ALWAYS derived from the booking server-side. Reject any
    // client-supplied money field outright.
    const MONEY_FIELDS = ['amount', 'currency', 'finalAmount', 'finalEgpAmount', 'egpAmount', 'total', 'totalPrice', 'price', 'originalAmount', 'originalCurrency', 'discountAmount', 'appliedExchangeRate'];
    if (MONEY_FIELDS.some(k => paymentData[k] !== undefined)) {
      return noStoreJson({ success: false, error: 'Client-supplied amounts are not accepted.' }, { status: 400 });
    }

    const bookings = await getBookings().catch(() => []);
    const booking = (bookings || []).find(b => String(b.id) === orderId || String(b.txId) === orderId);
    if (!booking) {
      return noStoreJson({ success: false, error: 'Booking not found for this order.' }, { status: 400 });
    }

    // Ownership: matching contact email or admin session required.
    if (!isAdminRequest(request)) {
      const callerEmail = String(paymentData.customerEmail || '').trim().toLowerCase();
      const bookingEmail = String(booking.email || booking.customerEmail || '').trim().toLowerCase();
      if (!callerEmail || !bookingEmail || callerEmail !== bookingEmail) {
        return noStoreJson({ success: false, error: 'Booking ownership could not be verified.' }, { status: 403 });
      }
    }

    // 1. Currency Conversion & Strict EGP Settlement Enforcement
    // The charged amount ALWAYS comes from the booking record (server-recomputed).
    let finalEgpAmount = 0;
    let appliedRate = 1.0;
    let incomingAmount = 0;
    let incomingCurrency = 'EUR';

    const serverEgp = Number(booking.final_egp_amount);
    const serverFinalEur = Number(booking.finalAmount);
    if (Number.isFinite(serverEgp) && serverEgp > 0) {
      finalEgpAmount = Math.round(serverEgp);
      appliedRate = Number(booking.applied_exchange_rate) || 1.0;
      incomingAmount = Number(booking.original_amount ?? booking.originalAmount) || 0;
      incomingCurrency = String(booking.original_currency || booking.currency || 'EUR').toUpperCase();
    } else if (Number.isFinite(serverFinalEur) && serverFinalEur > 0) {
      const settlement = calculateEgpSettlement(serverFinalEur, 'EUR');
      finalEgpAmount = settlement.egpAmount;
      appliedRate = settlement.appliedRate;
      incomingAmount = Number(booking.originalAmount) || serverFinalEur;
      incomingCurrency = 'EUR';
    } else {
      return noStoreJson({ success: false, error: 'Booking has no payable amount.' }, { status: 400 });
    }

    // Constrain redirect targets to this origin (no open redirects)
    const origin = request.nextUrl.origin;
    const safeUrl = (u, fallback) => (typeof u === 'string' && u.startsWith(origin)) ? u : fallback;

    // 2. Audit Trail Description
    const baseDesc = paymentData.productName || 'ORLUXUS Travel Excursion';
    const auditDescription = incomingCurrency === 'EGP'
      ? `${baseDesc} - ${finalEgpAmount} EGP`
      : `${baseDesc} - Original: ${incomingAmount} ${incomingCurrency} (Rate: ${appliedRate})`;

    // 3. Build PayTabs Payload strictly in EGP
    const payload = {
      profile_id: cleanProfileId,
      tran_type: 'sale',
      tran_class: 'ecom',
      cart_id: paymentData.orderId || `BK-${Date.now()}`,
      cart_description: auditDescription.slice(0, 250),
      cart_currency: 'EGP', // Strictly EGP for Egypt compliance
      cart_amount: finalEgpAmount,
      tran_currency: 'EGP',
      tran_total: finalEgpAmount,
      callback: safeUrl(paymentData.callbackUrl, `${origin}/api/paytabs/callback`),
      return: safeUrl(paymentData.successUrl, `${origin}/booking-confirmation`),
      return_auth: 'signed',
      customer_details: {
        name: booking.customer || paymentData.customerName || 'Valued Guest',
        email: booking.email || paymentData.customerEmail || 'guest@orluxus.com',
        phone: booking.phone || paymentData.customerPhone || '+20100000000',
        street1: 'Touristic Area',
        city: paymentData.city || 'Cairo',
        state: 'Cairo',
        country: 'EG',
        zip: '11511'
      },
      shipping_details: {
        name: booking.customer || paymentData.customerName || 'Valued Guest',
        email: booking.email || paymentData.customerEmail || 'guest@orluxus.com',
        phone: booking.phone || paymentData.customerPhone || '+20100000000',
        street1: 'Touristic Area',
        city: paymentData.city || 'Cairo',
        state: 'Cairo',
        country: 'EG',
        zip: '11511'
      },
      user_defined: {
        udf1: incomingCurrency,
        udf2: String(incomingAmount),
        udf3: String(appliedRate),
        udf4: String(finalEgpAmount),
        udf5: 'ORLUXUS-MultiCurrency'
      },
      frame: false,
      hide_shipping: true,
      language: paymentData.language || 'en'
    };

    // 4. Send request to PayTabs Egypt endpoint
    const response = await fetch(primaryUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': cleanServerKey
      },
      body: JSON.stringify(payload)
    });

    const result = await response.json();
    const payUrl = result?.redirect_url || result?.paypage_url;

    if (payUrl) {
      return noStoreJson({
        success: true,
        paymentUrl: payUrl,
        tranRef: result.tran_ref,
        settlementCurrency: 'EGP',
        settlementAmount: finalEgpAmount,
        originalAmount: incomingAmount,
        originalCurrency: incomingCurrency,
        appliedRate
      });
    } else {
      console.error('PayTabs creation failed with response:', result);
      return noStoreJson({ 
        success: false, 
        error: result?.message || result?.error || 'PayTabs error creating payment session'
      }, { status: 400 });
    }
  } catch (error) {
    console.error('Server error creating Paytabs payment:', error);
    return noStoreJson({ 
      success: false, 
      error: error.message || 'Server error creating payment' 
    }, { status: 500 });
  }
}
