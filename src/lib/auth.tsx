import { createContext, ReactNode, useContext, useState } from 'react';
import { api, setAuthToken } from './api.ts';
import { UserProfile } from '../types.ts';

interface AuthContextValue {
  user: UserProfile | null;
  token: string | null;
  loginWithSession: (token: string, user: UserProfile) => void;
  updateUser: (user: UserProfile) => void;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  token: null,
  loginWithSession: () => undefined,
  updateUser: () => undefined,
  logout: () => undefined,
  refreshUser: async () => undefined,
});

export function AuthProvider({ children }: { children: ReactNode }) {
  // Keep JWT exclusively in React memory (never localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);

  const loginWithSession = (newToken: string, newUser: UserProfile) => {
    setAuthToken(newToken);
    setToken(newToken);
    setUser(newUser);
  };

  const updateUser = (updated: UserProfile) => {
    setUser(updated);
  };

  const logout = () => {
    setAuthToken(null);
    setToken(null);
    setUser(null);
  };

  const refreshUser = async () => {
    if (!token) return;
    try {
      const res = await api.get('/auth/me');
      setUser(res.data.user);
    } catch {
      logout();
    }
  };

  return (
    <AuthContext.Provider value={{ user, token, loginWithSession, updateUser, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  return useContext(AuthContext);
}
