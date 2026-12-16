'use client';

import React, { useEffect, useState } from 'react';

/**
 * Full-screen "Please wait" overlay shown during slow operations
 * (e.g. customer registration, where the request can take several
 * seconds while the backend wakes up and hashes the password).
 *
 * It covers the whole page, blocks all clicks/scroll behind it, and
 * reassures the customer with rotating status messages so they stay
 * on the page instead of refreshing or submitting twice.
 *
 * Props:
 *  - open:        whether the overlay is visible
 *  - title:       heading shown in the card (default "Please wait")
 *  - messages:    status lines that rotate while waiting
 *  - slowHintAfterMs: after this long, show the "taking longer" hint
 *  - slowHint:    text of that hint
 */
const DEFAULT_MESSAGES = [
  'Please wait…',
  'Almost there…',
];

export default function PleaseWaitOverlay({
  open,
  title = 'Please wait',
  messages = DEFAULT_MESSAGES,
  slowHintAfterMs = 12000,
  slowHint = 'This is taking a little longer than usual — please keep this page open, it is still working.',
}) {
  const [messageIndex, setMessageIndex] = useState(0);
  const [isSlow, setIsSlow] = useState(false);

  // Join so callers can pass an inline array without resetting the timers.
  const messageKey = (Array.isArray(messages) && messages.length ? messages : DEFAULT_MESSAGES).join('||');
  const messageList = messageKey.split('||');

  useEffect(() => {
    if (!open) return;

    setMessageIndex(0);
    setIsSlow(false);

    const messageTimer = window.setInterval(() => {
      setMessageIndex((i) => (i + 1) % messageList.length);
    }, 2200);
    const slowTimer = window.setTimeout(() => setIsSlow(true), slowHintAfterMs);

    // Lock page scroll while the customer is meant to just wait.
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      window.clearInterval(messageTimer);
      window.clearTimeout(slowTimer);
      document.body.style.overflow = previousOverflow;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, messageKey, slowHintAfterMs]);

  if (!open) return null;

  return (
    <div
      className="please-wait-backdrop fixed inset-0 z-[9999] flex items-center justify-center bg-[#2c0812]/60 px-4 backdrop-blur-sm"
      role="alertdialog"
      aria-modal="true"
      aria-live="polite"
      aria-busy="true"
      aria-label={title}
    >
      <div className="please-wait-card w-full max-w-xs rounded-3xl bg-white p-8 text-center shadow-2xl shadow-black/30">
        {/* Brand mark inside a spinning ring */}
        <div className="relative mx-auto h-20 w-20">
          <div className="absolute inset-0 rounded-full border-4 border-[#7B1E3B]/15" />
          <div className="absolute inset-0 animate-spin rounded-full border-4 border-transparent border-t-[#7B1E3B]" />
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#7B1E3B] shadow-lg shadow-[#7B1E3B]/30">
              <span className="font-display text-lg font-bold text-white">S</span>
            </div>
          </div>
        </div>

        <h2 className="font-display mt-6 text-xl font-bold tracking-tight text-[#7B1E3B]">
          {title}
        </h2>

        {/* Rotating status message */}
        <p key={messageIndex} className="please-wait-message mt-2 min-h-[1.25rem] text-sm text-neutral-500">
          {messageList[messageIndex % messageList.length]}
          <span className="please-wait-dot" />
          <span className="please-wait-dot" style={{ animationDelay: '0.15s' }} />
          <span className="please-wait-dot" style={{ animationDelay: '0.3s' }} />
        </p>

        {/* Indeterminate progress bar */}
        <div
          className="mt-6 h-1.5 w-full overflow-hidden rounded-full bg-neutral-200"
          role="progressbar"
          aria-label="Loading"
        >
          <div className="please-wait-bar h-full w-1/3 rounded-full bg-[#7B1E3B]" />
        </div>

        {isSlow ? (
          <p className="please-wait-message mt-4 text-xs leading-relaxed text-neutral-400">
            {slowHint}
          </p>
        ) : (
          <p className="mt-4 text-xs text-neutral-400">
            Please don&apos;t refresh or close this page
          </p>
        )}
      </div>
    </div>
  );
}
