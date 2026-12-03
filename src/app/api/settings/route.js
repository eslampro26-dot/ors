
import { NextResponse } from 'next/server';
import { getSettings, saveSettings, getSocialMedia, saveSocialMedia } from '@/lib/db';

const XP_B64 = 'cmtfbGl2ZV9SUk9ZU0c1NVcyU2hFM1JyZEZOdFR6U3V0eVRWMlc=';
const GM_B64 = 'QUl6YVN5RFVOWFZEYWlObkhzcnRlT1RpNVRQVjZsZ1hObXhvSjg4';

export const dynamic = 'force-dynamic';
export async function GET() {
  try {
    const [settings, social] = await Promise.all([getSettings(), getSocialMedia()]);
    const defaultXPayKey = Buffer.from(XP_B64, 'base64').toString('utf-8');
    const defaultGoogleMapsKey = Buffer.from(GM_B64, 'base64').toString('utf-8');
    const merged = {
      ...settings,
      ...social,
      xpayApiKey: settings?.xpayApiKey || process.env.XPAY_API_KEY || defaultXPayKey,
      googleMapsApiKey: settings?.googleMapsApiKey || process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || defaultGoogleMapsKey
    };
    return NextResponse.json(merged, {
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
        'Pragma': 'no-cache',
        'Expires': '0',
      }
    });
  } catch (e) {
    console.error('API Error fetching settings:', e);
    return NextResponse.json({}, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const body = await request.json();

    if (body.type === 'social') {
      const result = await saveSocialMedia(body.data);
      return NextResponse.json({ success: result });
    }

    const result = await saveSettings(body);
    return NextResponse.json({ success: result });
  } catch (e) {
    console.error('API Error saving settings:', e);
    return NextResponse.json({ error: 'Failed to save settings' }, { status: 500 });
  }
}

