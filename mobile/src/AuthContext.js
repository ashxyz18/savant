import React, { createContext, useContext, useEffect, useState } from 'react';
import { api, storage } from './api';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const [token, savedUser] = await Promise.all([storage.getToken(), storage.getUser()]);
        if (token && savedUser) setUser(savedUser);
      } catch {}
      setLoading(false);
    })();
  }, []);

  const login = async (email, password) => {
    const data = await api.login(email.trim(), password);
    if (data.user?.role !== 'admin') {
      throw new Error('This account is not an admin account.');
    }
    await storage.setSession(data.token, data.user);
    setUser(data.user);
    return data.user;
  };

  const logout = async () => {
    await storage.clear();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}
