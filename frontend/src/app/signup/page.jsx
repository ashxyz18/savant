'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import { trackCompleteRegistration } from '../../lib/metaPixelEvents';
import Link from 'next/link';
import toast from 'react-hot-toast';

export default function SignupPage() {
  const router = useRouter();
  const { register } = useAuth();
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
  });

  const validateBDPhone = (phone) => {
    const cleaned = phone.replace(/[\s-]/g, '');
    return /^01[3-9]\d{8}$/.test(cleaned);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name || !form.email || !form.phone || !form.password) {
      toast.error('Please fill in all required fields');
      return;
    }
    if (!validateBDPhone(form.phone)) {
      toast.error('Please enter a valid Bangladeshi mobile number (01XXXXXXXXX)');
      return;
    }
    if (form.password.length < 6) {
      toast.error('Password must be at least 6 characters');
      return;
    }
    if (form.password !== form.confirmPassword) {
      toast.error('Passwords do not match');
      return;
    }
    try {
      setLoading(true);
      const fullPhone = '+880' + form.phone.replace(/^0/, '');
      await register({
        name: form.name,
        email: form.email,
        phone: fullPhone,
        password: form.password,
      });
      // Meta Pixel: CompleteRegistration on successful signup.
      trackCompleteRegistration();
      toast.success('Account created successfully!');
      router.push('/');
    } catch (error) {
      toast.error(error.message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-ivory flex">
      {/* Left side - Visual branding banner */}
      <div className="hidden lg:flex flex-1 bg-primary-950 items-center justify-center p-12 relative overflow-hidden">
        <div className="absolute top-20 -left-20 w-72 h-72 bg-champagne/10 rounded-full blur-2xl" />
        <div className="absolute bottom-10 right-10 w-64 h-64 bg-white/5 rounded-full blur-2xl" />

        <div className="max-w-md text-center relative z-10">
          <div className="w-20 h-20 bg-ivory rounded-full flex items-center justify-center mx-auto mb-8 shadow-warm">
            <span className="text-primary-900 font-medium text-4xl font-display">S</span>
          </div>
          <h2 className="font-display text-4xl font-medium text-cream mb-4 tracking-tight">
            Join the SAVANT Family
          </h2>
          <p className="text-cream/80 leading-relaxed text-sm">
            Create your account for handcrafted luxury, seamless order tracking, and member updates.
          </p>

          <div className="mt-10 grid grid-cols-3 gap-4 text-center">
            <div className="bg-white/10 backdrop-blur-md rounded-2xl p-4 border border-white/10">
              <div className="font-display text-xl font-medium text-cream">Handcrafted</div>
              <div className="text-xs text-cream/70 mt-1">Artisan Quality</div>
            </div>
            <div className="bg-white/10 backdrop-blur-md rounded-2xl p-4 border border-white/10">
              <div className="font-display text-xl font-medium text-cream">Nationwide</div>
              <div className="text-xs text-cream/70 mt-1">Fast Shipping</div>
            </div>
            <div className="bg-white/10 backdrop-blur-md rounded-2xl p-4 border border-white/10">
              <div className="font-display text-xl font-medium text-cream">COD</div>
              <div className="text-xs text-cream/70 mt-1">Pay on Delivery</div>
            </div>
          </div>
        </div>
      </div>

      {/* Right side - Form */}
      <div className="flex-1 flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm">
          <Link href="/" className="flex items-center gap-2 mb-8">
            <div className="w-9 h-9 bg-primary-900 rounded-full flex items-center justify-center shadow-warm-sm">
              <span className="text-cream font-bold text-base">S</span>
            </div>
            <span className="font-display text-2xl font-medium tracking-tight text-primary-900">SAVANT</span>
          </Link>

          <h1 className="font-display text-4xl font-medium text-primary-900 mb-2">Create Account</h1>
          <p className="text-sm text-neutral-500 mb-8">
            Enter your details to register instantly without verification.
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-neutral-700 mb-1.5">Full Name</label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Enter your name"
                className="w-full px-4 py-3 rounded-xl border border-neutral-300 bg-white text-sm focus:outline-none focus:border-primary-700 focus:ring-2 focus:ring-primary-700/30 transition-all"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-neutral-700 mb-1.5">Email Address</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="you@example.com"
                className="w-full px-4 py-3 rounded-xl border border-neutral-300 bg-white text-sm focus:outline-none focus:border-primary-700 focus:ring-2 focus:ring-primary-700/30 transition-all"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-neutral-700 mb-1.5">
                Mobile Number <span className="text-neutral-400 font-normal">(Bangladesh)</span>
              </label>
              <div className="flex">
                <span className="inline-flex items-center px-3.5 rounded-l-xl border border-r-0 border-neutral-200  bg-neutral-50  text-sm text-neutral-600 font-semibold">
                  +880
                </span>
                <input
                  type="tel"
                  value={form.phone}
                  onChange={(e) => {
                    const val = e.target.value.replace(/\D/g, '').slice(0, 11);
                    setForm({ ...form, phone: val });
                  }}
                  placeholder="01XXXXXXXXX"
                  className="w-full px-4 py-3 rounded-r-xl border border-neutral-300 bg-white text-sm focus:outline-none focus:border-primary-700 focus:ring-2 focus:ring-primary-700/30 transition-all font-mono"
                  required
                  maxLength={11}
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-neutral-700 mb-1.5">Password</label>
              <input
                type="password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="At least 6 characters"
                className="w-full px-4 py-3 rounded-xl border border-neutral-300 bg-white text-sm focus:outline-none focus:border-primary-700 focus:ring-2 focus:ring-primary-700/30 transition-all"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-neutral-700 mb-1.5">Confirm Password</label>
              <input
                type="password"
                value={form.confirmPassword}
                onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
                placeholder="Repeat password"
                className="w-full px-4 py-3 rounded-xl border border-neutral-300 bg-white text-sm focus:outline-none focus:border-primary-700 focus:ring-2 focus:ring-primary-700/30 transition-all"
                required
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 bg-primary-900 text-cream rounded-full font-semibold text-sm hover:bg-primary-800 disabled:bg-neutral-300 disabled:cursor-not-allowed transition-all duration-200 shadow-warm active:scale-[0.98] mt-2"
            >
              {loading ? (
                <span className="flex items-center justify-center gap-2">
                  <svg className="animate-spin h-4 w-4 text-white" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                  </svg>
                  Creating Account...
                </span>
              ) : 'Sign Up Instantly'}
            </button>
          </form>

          <p className="mt-8 text-center text-sm text-neutral-500">
            Already have an account?{' '}
            <Link href="/login" className="text-primary-900 font-semibold hover:underline">
              Sign In
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
