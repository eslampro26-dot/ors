// Which payment gateways the site may offer.
//
// PayTabs is switched off: the merchant wants xPay only for cards right now. The
// integration, its credentials and its admin fields stay in the repo so it can be
// turned back on later, but while this flag is false nothing may offer it as a
// payment option - the checkout does not render its panel, its handler refuses to
// start a session, and the admin toggle cannot be saved as enabled.
export const PAYTABS_ENABLED = false;
