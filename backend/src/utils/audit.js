import AuditLog from '../models/AuditLog.js';

// Fire-and-forget audit writer: never throws into the caller.
export const logAudit = async (req, { action, entityType, entityId, entityLabel, changes }) => {
  try {
    await AuditLog.create({
      actorId: req?.user?._id ? String(req.user._id) : '',
      actorName: req?.user?.name || req?.user?.email || 'System',
      action: String(action || ''),
      entityType: String(entityType || ''),
      entityId: entityId ? String(entityId) : '',
      entityLabel: String(entityLabel || '').slice(0, 200),
      changes: changes || {},
    });
  } catch (error) {
    console.warn('[audit] failed:', error.message);
  }
};
