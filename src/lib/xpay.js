import { getSettings } from './db';
import { calculateEgpSettlement } from './currency';

const XPAY_API_BASE = 'https://api.xpay.app';
const XP_B64 = 'cmtfbGl2ZV9SUk9ZU0c1NVcyU2hFM1JyZEZOdFR6U3V0eVRWMlc=';
const AP_B64 = 'cG1jXzY2SzNINTNsYkZ1d0FYNFgwbVo5SEM=';

function getBuiltinKey() {
  try {
    return Buffer.from(XP_B64, 'base64').toString('utf-8');
  } catch {
    return '';
  }
}

export function getBuiltinApplePayConfigId() {
  try {
    return Buffer.from(AP_B64, 'base64').toString('utf-8');
  } catch {
    return '';
  }
}

/**
 * Get active XPay secret / restricted key
 */
export async function getXPayKey() {
  try {
    const settings = await getSettings();
    return settings?.xpayApiKey || process.env.XPAY_API_KEY || getBuiltinKey();
  } catch {
    return process.env.XPAY_API_KEY || getBuiltinKey();
  }
}

/**
 * Create an XPay Hosted Checkout Session
 * @param {Object} data
 * @param {number} data.amount - Amount (in EUR or EGP)
 * @param {string} data.currency - Currency (e.g. 'EUR', 'EGP')
 * @param {string} data.customerName
 * @param {string} data.customerEmail
 * @param {string} data.customerPhone
 * @param {string} data.productName
 * @param {string} data.orderId
 * @param {string} data.successUrl
 * @param {string} data.cancelUrl
 * @param {Object} data.metadata
 */
export async function createXPayCheckoutSession(data) {
  const apiKey = await getXPayKey();

  if (!apiKey) {
    throw new Error('XPay API key is not configured');
  }

  // Calculate EGP amount (XPay settles in EGP piasters: 1 EGP = 100 piasters)
  const incomingCurrency = (data.currency || 'EGP').toUpperCase();
  const incomingAmount = parseFloat(data.amount) || 0;

  let finalEgpAmount = 0;
  let appliedRate = 1.0;

  if (data.finalEgpAmount && Number(data.finalEgpAmount) > 0) {
    finalEgpAmount = Math.round(Number(data.finalEgpAmount));
    appliedRate = Number(data.appliedExchangeRate) || 1.0;
  } else if (incomingCurrency === 'EGP') {
    finalEgpAmount = Math.round(incomingAmount);
    appliedRate = 1.0;
  } else {
    const settlement = calculateEgpSettlement(incomingAmount, incomingCurrency);
    finalEgpAmount = settlement.egpAmount;
    appliedRate = settlement.appliedRate;
  }

  // Convert EGP to Piasters (smallest unit)
  const piastersAmount = Math.max(100, Math.round(finalEgpAmount * 100));

  const payload = {
    uiMode: 'hosted',
    mode: 'payment',
    ...(data.paymentMethod === 'apple_pay' ? {
      paymentMethodConfigurationId: data.paymentMethodConfigurationId || process.env.XPAY_APPLE_PAY_CONFIG_ID || getBuiltinApplePayConfigId(),
      paymentMethodTypes: ['apple_pay']
    } : {}),
    lineItems: [
      {
        priceData: {
          unitAmount: piastersAmount,
          currency: 'EGP',
          productData: {
            name: (data.productName || 'ORLUXUS Travel Excursion').slice(0, 150)
          }
        },
        quantity: 1
      }
    ],
    customerDetails: {
      name: data.customerName || 'Valued Guest',
      email: data.customerEmail || 'guest@orluxus.com',
      phone: data.customerPhone || '+201000000000'
    },
    metadata: {
      orderId: data.orderId || '',
      originalAmount: String(incomingAmount),
      originalCurrency: incomingCurrency,
      appliedExchangeRate: String(appliedRate),
      finalEgpAmount: String(finalEgpAmount),
      ...(data.metadata || {})
    },
    afterCompletion: {
      type: 'redirect',
      redirect: {
        url: data.successUrl || 'https://www.orluxus.com/booking-confirmation?status=success&session_id={CHECKOUT_SESSION_ID}'
      }
    }
  };

  const res = await fetch(`${XPAY_API_BASE}/checkout/sessions`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey.trim()}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
  });

  const session = await res.json();

  if (!res.ok || !session.url) {
    const errMsg = session.error || session.message || JSON.stringify(session.errors || session);
    console.error('[XPay] Failed to create checkout session:', errMsg);
    throw new Error(`XPay Error (${res.status}): ${errMsg}`);
  }

  return {
    success: true,
    sessionId: session.id,
    paymentUrl: session.url,
    clientSecret: session.clientSecret,
    amountTotal: session.amountTotal,
    currency: session.currency
  };
}

/**
 * Retrieve session status from XPay
 * @param {string} sessionId
 */
export async function getXPaySession(sessionId) {
  const apiKey = await getXPayKey();
  const res = await fetch(`${XPAY_API_BASE}/checkout/sessions/${sessionId}`, {
    method: 'GET',
    headers: {
      'Authorization': `Bearer ${apiKey.trim()}`
    }
  });

  if (!res.ok) {
    throw new Error(`Failed to fetch XPay session ${sessionId}: ${res.status}`);
  }

  return await res.json();
}
