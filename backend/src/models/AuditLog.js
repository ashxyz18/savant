import db from '../lib/db.js';

// Who-changed-what trail for admin actions (stock edits, status changes,
// deletions, settings, coupons…). Written fire-and-forget by utils/audit.js.
const AuditLog = db.defineCollection('auditlogs');

export default AuditLog;
