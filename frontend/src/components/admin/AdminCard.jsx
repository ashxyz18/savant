import React from 'react';

export default function AdminCard({ children, className = '', padding = true }) {
  return (
    <div className={`bg-neutral-900 border border-neutral-800 rounded-2xl ${padding ? 'p-6' : ''} ${className}`}>
      {children}
    </div>
  );
}
