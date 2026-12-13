import db from '../lib/db.js';

// Marketing campaigns (Shopify "Marketing" / Ads Manager style). One record
// per campaign: channel, objective, budget vs. recorded spend, performance
// numbers (entered from Facebook/Instagram/Google Ads Manager reports),
// links to a product and/or a coupon code, and posting history.
const AdCampaign = db.defineCollection('adcampaigns');

export default AdCampaign;
