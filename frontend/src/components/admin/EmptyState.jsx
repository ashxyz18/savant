import React from 'react';

export default function EmptyState({ icon: Icon, title, message, action }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      {Icon && (
        <div className="w-14 h-14 rounded-2xl bg-neutral-800 flex items-center justify-center mb-4">
          <Icon className="w-7 h-7 text-neutral-500" />
        </div>
      )}
      <p className="text-white font-semibold">{title}</p>
      {message && <p className="text-neutral-500 text-sm mt-1 max-w-sm">{message}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
