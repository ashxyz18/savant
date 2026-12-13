'use client';

import React from 'react';
import { Banknote, Truck, RotateCcw, ShieldCheck, ArrowRight } from 'lucide-react';
import { useScrollReveal } from '../hooks/useScrollReveal';

const FeatureCard = ({ feature, index }) => {
  const [ref, isRevealed] = useScrollReveal({ threshold: 0.2 });

  return (
    <div
      ref={ref}
      className={`reveal stagger-${index + 1} group p-8 rounded-3xl bg-white border border-neutral-200 shadow-warm-sm hover:border-primary-200 hover:shadow-warm transition-all duration-500 cursor-default ${
        isRevealed ? 'revealed' : ''
      }`}
    >
      <div className="w-12 h-12 rounded-full bg-sand-100 flex items-center justify-center text-primary-900 mb-6 group-hover:bg-primary-900 group-hover:text-cream transition-all duration-500">
        {feature.icon}
      </div>
      <h3 className="font-display text-2xl font-medium text-ink mb-2 transition-colors duration-300">
        {feature.title}
      </h3>
      <p className="text-sm text-neutral-600 leading-relaxed">{feature.description}</p>
    </div>
  );
};

const Features = () => {
  const [headerRef, headerRevealed] = useScrollReveal({ threshold: 0.2 });
  const [ctaRef, ctaRevealed] = useScrollReveal({ threshold: 0.2 });

  const features = [
    {
      icon: <Banknote className="w-5 h-5" />,
      title: 'Cash on Delivery',
      description: 'Pay in cash when your order arrives — no advance payment needed.',
    },
    {
      icon: <Truck className="w-5 h-5" />,
      title: 'Nationwide Delivery',
      description: 'Dhaka ৳80 · Outside Dhaka ৳120, delivered across Bangladesh.',
    },
    {
      icon: <RotateCcw className="w-5 h-5" />,
      title: '3-Day Returns',
      description: 'Simple exchanges on unused pieces within 3 days of delivery.',
    },
    {
      icon: <ShieldCheck className="w-5 h-5" />,
      title: 'Warranty Included',
      description: 'Every piece carries the warranty shown on its product page.',
    },
  ];

  return (
    <section className="pt-20 pb-10 bg-ivory relative overflow-hidden">
      {/* Subtle background decoration */}
      <div className="absolute top-0 right-0 w-96 h-96 bg-sand-200/40 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2 pointer-events-none" />
      <div className="absolute bottom-0 left-0 w-80 h-80 bg-primary-100/30 rounded-full blur-3xl translate-y-1/2 -translate-x-1/2 pointer-events-none" />

      <div className="container relative">
        {/* Header */}
        <div
          ref={headerRef}
          className={`reveal text-center max-w-2xl mx-auto mb-14 ${headerRevealed ? 'revealed' : ''}`}
        >
          <span className="eyebrow mb-4">The SAVANT promise</span>
          <h2 className="font-display text-4xl md:text-5xl font-medium text-ink mb-4">
            Considered, crafted,<br className="hidden sm:block" /> made to last
          </h2>
          <p className="text-neutral-500 leading-relaxed">
            Considered materials, honest pricing, and careful service on every order —
            from our workshop in Dhaka to your door, anywhere in Bangladesh.
          </p>
        </div>

        {/* Features Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {features.map((feature, index) => (
            <FeatureCard key={index} feature={feature} index={index} />
          ))}
        </div>

        {/* CTA Section */}
        <div
          ref={ctaRef}
          className={`reveal mt-16 rounded-3xl bg-gradient-to-br from-primary-900 via-primary-800 to-primary-950 p-10 md:p-16 text-center relative overflow-hidden shadow-warm-lg ${
            ctaRevealed ? 'revealed' : ''
          }`}
        >
          {/* Animated background elements */}
          <div className="absolute inset-0 overflow-hidden pointer-events-none">
            <div className="absolute top-10 left-10 w-32 h-32 bg-white/5 rounded-full blur-xl animate-float" />
            <div className="absolute bottom-10 right-10 w-40 h-40 bg-white/5 rounded-full blur-xl animate-float-slow" />
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-64 bg-white/[0.02] rounded-full blur-2xl" />
          </div>

          <div className="relative">
            <h3 className="font-serif font-light text-3xl md:text-4xl lg:text-5xl text-white mb-4">
              The SAVANT Standard
            </h3>
            <p className="text-primary-200 mb-8 max-w-xl mx-auto text-sm sm:text-base font-light leading-relaxed">
              Designed in Dhaka, crafted by seasoned artisans. Every piece is built with enduring materials, reinforced stress points, and understated elegance.
            </p>

            <div className="flex flex-col sm:flex-row gap-4 justify-center items-center">
              <a
                href="/signup"
                className="group px-8 py-3.5 bg-cream text-primary-950 rounded-full text-xs font-semibold uppercase tracking-[0.2em] hover:bg-white transition-all duration-300 flex items-center gap-2"
              >
                Create Account
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform duration-200" />
              </a>
              <a
                href="#product-section"
                className="px-8 py-3.5 border border-white/25 text-white rounded-full text-xs font-semibold uppercase tracking-[0.2em] hover:border-white hover:bg-white/10 transition-all duration-300"
              >
                Explore Collection
              </a>
            </div>

            <div className="mt-8 flex flex-wrap justify-center gap-6 text-xs text-primary-300">
              <span className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 bg-champagne rounded-full" />
                Cash on Delivery Available
              </span>
              <span className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 bg-champagne rounded-full" />
                Nationwide Delivery
              </span>
              <span className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 bg-champagne rounded-full" />
                3-Day Easy Returns
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default Features;
