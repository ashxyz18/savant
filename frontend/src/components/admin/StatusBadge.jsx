import React from 'react';

export const ORDER_STATUS_COLORS = {
  pending: '#f59e0b',
  confirmed: '#3b82f6',
  processing: '#8b5cf6',
  shipped: '#06b6d4',
  delivered: '#10b981',
  cancelled: '#ef4444',
  refunded: '#6b7280',
};

const PAYMENT_COLORS = {
  paid: '#10b981',
  pending: '#f59e0b',
  refunded: '#6b7280',
  failed: '#ef4444',
};

// Small pill for order/payment/chat/product statuses. Pass either a bare
// status string (auto palette: order status first, then payment) or an
// explicit hex/text pair.
export default function StatusBadge({ status, color, text }) {
  const label = text || (status ? String(status).replace(/^\w/, (c) => c.toUpperCase()) : '');
  const hex = color || ORDER_STATUS_COLORS[status] || PAYMENT_COLORS[status] || '#6b7280';
  return (
    <span
      className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full font-medium"
      style={{ backgroundColor: `${hex}20`, color: hex }}
    >
      <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: hex }} />
      {label}
    </span>
  );
}
