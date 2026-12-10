import nodemailer from 'nodemailer';
import SiteSettings from '../models/SiteSettings.js';

export const getTransporter = async () => {
  const settings = await SiteSettings.getSingleton();
  const smtp = settings.smtp || {};

  return nodemailer.createTransport({
    host: smtp.host || 'smtp.gmail.com',
    port: smtp.port || 587,
    secure: (smtp.port || 587) === 465,
    auth: {
      user: smtp.user || process.env.SMTP_USER || '',
      pass: smtp.password || process.env.SMTP_PASSWORD || '',
    },
  });
};

export const sendPasswordResetEmail = async (email, resetUrl) => {
  const settings = await SiteSettings.getSingleton();
  const smtp = settings.smtp || {};
  const fromEmail = smtp.fromEmail || process.env.SMTP_USER || 'support@savantbd.com';
  const fromName = smtp.fromName || 'SAVANT';

  const transporter = await getTransporter();

  await transporter.sendMail({
    from: `"${fromName}" <${fromEmail}>`,
    to: email,
    subject: 'Password Reset - SAVANT',
    html: `
      <div style="max-width:600px;margin:0 auto;font-family:system-ui,-apple-system,sans-serif;">
        <div style="background:#1a1a1a;padding:30px;text-align:center;border-radius:12px 12px 0 0;">
          <h1 style="color:#fff;margin:0;font-size:28px;">SAVANT</h1>
          <p style="color:#f97316;margin:5px 0 0;">Premium Leather Goods</p>
        </div>
        <div style="padding:30px;background:#fff;border:1px solid #e5e5e5;border-radius:0 0 12px 12px;">
          <h2 style="color:#1a1a1a;margin:0 0 20px;">Reset Your Password</h2>
          <p style="color:#525252;font-size:15px;line-height:1.6;">
            We received a request to reset your password. Click the button below to choose a new one:
          </p>
          <div style="text-align:center;margin:30px 0;">
            <a href="${resetUrl}" style="background:#1a1a1a;color:#fff;padding:14px 32px;border-radius:8px;text-decoration:none;font-weight:600;font-size:15px;display:inline-block;">
              Reset Password
            </a>
          </div>
          <p style="color:#737373;font-size:13px;line-height:1.6;">
            This link will expire in 1 hour. If you didn't request this, you can safely ignore this email.
          </p>
          <hr style="border:none;border-top:1px solid #e5e5e5;margin:25px 0;" />
          <p style="color:#a3a3a3;font-size:12px;">
            If the button doesn't work, copy and paste this link into your browser:<br/>
            <a href="${resetUrl}" style="color:#f97316;word-break:break-all;">${resetUrl}</a>
          </p>
        </div>
      </div>
    `,
  });
};

export const sendVerificationEmail = async (email, verificationUrl) => {
  const settings = await SiteSettings.getSingleton();
  const smtp = settings.smtp || {};
  const fromEmail = smtp.fromEmail || process.env.SMTP_USER || 'support@savantbd.com';
  const fromName = smtp.fromName || 'SAVANT';

  const transporter = await getTransporter();

  await transporter.sendMail({
    from: `"${fromName}" <${fromEmail}>`,
    to: email,
    subject: 'Verify your email - SAVANT',
    html: `
      <div style="max-width:600px;margin:0 auto;font-family:system-ui,-apple-system,sans-serif;">
        <div style="background:#1a1a1a;padding:30px;text-align:center;border-radius:12px 12px 0 0;">
          <h1 style="color:#fff;margin:0;font-size:28px;">SAVANT</h1>
          <p style="color:#f97316;margin:5px 0 0;">Premium Leather Goods</p>
        </div>
        <div style="padding:30px;background:#fff;border:1px solid #e5e5e5;border-radius:0 0 12px 12px;">
          <h2 style="color:#1a1a1a;margin:0 0 20px;">Verify your email address</h2>
          <p style="color:#525252;font-size:15px;line-height:1.6;">
            Thanks for creating a SAVANT account. Please confirm your email address to activate your account:
          </p>
          <div style="text-align:center;margin:30px 0;">
            <a href="${verificationUrl}" style="background:#1a1a1a;color:#fff;padding:14px 32px;border-radius:8px;text-decoration:none;font-weight:600;font-size:15px;display:inline-block;">
              Verify Email
            </a>
          </div>
          <p style="color:#737373;font-size:13px;line-height:1.6;">
            This link will expire in 24 hours. If you didn't create an account, you can safely ignore this email.
          </p>
          <hr style="border:none;border-top:1px solid #e5e5e5;margin:25px 0;" />
          <p style="color:#a3a3a3;font-size:12px;">
            If the button doesn't work, copy and paste this link into your browser:<br/>
            <a href="${verificationUrl}" style="color:#f97316;word-break:break-all;">${verificationUrl}</a>
          </p>
        </div>
      </div>
    `,
  });
};

export const sendContactNotification = async (chat) => {
  const settings = await SiteSettings.getSingleton();
  const smtp = settings.smtp || {};
  const fromEmail = smtp.fromEmail || process.env.SMTP_USER || 'support@savantbd.com';
  const fromName = smtp.fromName || 'SAVANT';
  const toEmail = smtp.fromEmail || process.env.SMTP_USER || 'support@savantbd.com';

  const transporter = await getTransporter();

  await transporter.sendMail({
    from: `"${fromName}" <${fromEmail}>`,
    to: toEmail,
    subject: `New Chat Message from ${chat.userName}`,
    html: `
      <div style="max-width:600px;margin:0 auto;font-family:system-ui,-apple-system,sans-serif;">
        <div style="background:#1a1a1a;padding:20px;text-align:center;border-radius:12px 12px 0 0;">
          <h1 style="color:#fff;margin:0;font-size:22px;">New Customer Message</h1>
        </div>
        <div style="padding:20px;background:#fff;border:1px solid #e5e5e5;border-radius:0 0 12px 12px;">
          <p><strong>From:</strong> ${chat.userName} (${chat.userEmail})</p>
          <p><strong>Subject:</strong> ${chat.subject}</p>
          <p><strong>Message:</strong></p>
          <div style="background:#f5f5f5;padding:15px;border-radius:8px;margin:10px 0;">
            ${chat.messages[chat.messages.length - 1]?.text || ''}
          </div>
          <a href="${process.env.FRONTEND_URL || 'http://localhost:3000'}/admin/chats" style="background:#1a1a1a;color:#fff;padding:10px 24px;border-radius:8px;text-decoration:none;font-weight:600;display:inline-block;margin-top:10px;">
            Reply in Admin Panel
          </a>
        </div>
      </div>
    `,
  });
};

const ORDER_STATUS_TEXT = {
  pending: 'We received your order',
  confirmed: 'Your order is confirmed',
  processing: 'We are preparing your order',
  shipped: 'Your order is on its way',
  delivered: 'Your order has been delivered',
  cancelled: 'Your order was cancelled',
  refunded: 'Your refund has been processed',
};

const escapeHtml = (v) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

// Order status/customer notification email. Fire-and-forget at call sites
// (always .catch) so a mail failure never breaks the admin action.
export const sendOrderStatusEmail = async (order) => {
  const email = order?.shippingAddress?.email;
  if (!email) return;

  const settings = await SiteSettings.getSingleton();
  const smtp = settings.smtp || {};
  const fromEmail = smtp.fromEmail || process.env.SMTP_USER || 'support@savantbd.com';
  const fromName = smtp.fromName || 'SAVANT';
  const status = order.status || 'pending';
  const heading = ORDER_STATUS_TEXT[status] || 'Order update';
  const firstName = escapeHtml(order.shippingAddress?.firstName || 'there');
  const itemsHtml = (order.items || [])
    .map(
      (item) =>
        `<tr><td style="padding:6px 8px;border-bottom:1px solid #eee;">${escapeHtml(item.name || 'Item')}</td><td style="padding:6px 8px;border-bottom:1px solid #eee;text-align:center;">${escapeHtml(item.quantity)}</td><td style="padding:6px 8px;border-bottom:1px solid #eee;text-align:right;">${escapeHtml(item.price)} BDT</td></tr>`
    )
    .join('');

  const transporter = await getTransporter();
  await transporter.sendMail({
    from: `"${fromName}" <${fromEmail}>`,
    to: email,
    subject: `${heading} — ${order.orderNumber || ''} | SAVANT`,
    html: `
      <div style="max-width:600px;margin:0 auto;font-family:system-ui,-apple-system,sans-serif;">
        <div style="background:#1a1a1a;padding:30px;text-align:center;border-radius:12px 12px 0 0;">
          <h1 style="color:#fff;margin:0;font-size:28px;">SAVANT</h1>
          <p style="color:#d9c3a0;margin:5px 0 0;">Premium Leather Goods</p>
        </div>
        <div style="padding:30px;background:#fff;border:1px solid #e5e5e5;border-radius:0 0 12px 12px;">
          <h2 style="color:#1a1a1a;margin:0 0 12px;">${heading}</h2>
          <p style="color:#525252;font-size:15px;line-height:1.6;">
            Hi ${firstName}, here is the latest update on order
            <strong>${escapeHtml(order.orderNumber || '')}</strong>:
          </p>
          ${order.trackingNumber ? `<p style="color:#525252;font-size:15px;line-height:1.6;">Tracking number: <strong>${escapeHtml(order.trackingNumber)}</strong></p>` : ''}
          <table style="width:100%;border-collapse:collapse;font-size:14px;margin:16px 0;">
            <thead><tr><th style="text-align:left;padding:6px 8px;border-bottom:2px solid #e5e5e5;">Item</th><th style="padding:6px 8px;border-bottom:2px solid #e5e5e5;text-align:center;">Qty</th><th style="padding:6px 8px;border-bottom:2px solid #e5e5e5;text-align:right;">Price</th></tr></thead>
            <tbody>${itemsHtml}</tbody>
          </table>
          <p style="color:#525252;font-size:15px;line-height:1.6;text-align:right;">
            Total: <strong>${escapeHtml(order.total)} BDT</strong>
          </p>
          <p style="color:#737373;font-size:13px;line-height:1.6;margin-top:16px;">
            Questions about your order? Reply to this email or contact us from the SAVANT website.
          </p>
        </div>
      </div>
    `,
  });
};
