'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import api from '../lib/api';

const SiteSettingsContext = createContext({});

// Loads the public site settings once (shop name, contact, socials, fees,
// announcement…) so storefront chrome (footer, announcement bar) reflects
// what the admin maintained in Settings. Secrets are masked server-side.
export function SiteSettingsProvider({ children }) {
  const [settings, setSettings] = useState({});

  useEffect(() => {
    let alive = true;
    api.getSettings()
      .then((data) => {
        if (alive) setSettings(data || {});
      })
      .catch(() => {
        // Keep fallbacks rendered from hardcoded defaults.
      });
    return () => {
      alive = false;
    };
  }, []);

  return <SiteSettingsContext.Provider value={settings}>{children}</SiteSettingsContext.Provider>;
}

export const useSiteSettings = () => useContext(SiteSettingsContext);
