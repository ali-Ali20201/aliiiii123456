import React, { createContext, useContext, useState, useEffect } from "react";
import { io } from "socket.io-client";

type User = {
  id: number;
  name: string;
  email: string;
  balance: number;
  role: "admin" | "user";
  a_code?: string;
  preferred_currency: string;
};

type AuthContextType = {
  user: User | null;
  setUser: React.Dispatch<React.SetStateAction<User | null>>;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => void;
  refreshUser: () => Promise<void>;
  updateCurrency: (currency: string) => Promise<void>;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [user, setUser] = useState<User | null>(() => {
    const storedUser = localStorage.getItem("user");
    if (storedUser) {
      try {
        return JSON.parse(storedUser);
      } catch (e) {
        return null;
      }
    }
    return null;
  });

  useEffect(() => {
    const socket = io();
    if (user) {
      socket.emit('user_connected', user.id);
      
      socket.on('force_logout', (data: any) => {
        if (data.userId === user.id) {
          logout();
        }
      });
    }
    return () => {
      socket.disconnect();
    };
  }, [user?.id]);

  useEffect(() => {
    if (user) {
      fetch('/api/auth/restore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: user.id })
      })
        .then((res) => {
          if (res.status === 404) return null;
          if (!res.ok) throw new Error('Failed to restore session');
          return res.json();
        })
        .then((data) => {
          if (data && !data.error) {
            setUser(data);
            localStorage.setItem("user", JSON.stringify(data));
          } else {
            setUser(null);
            localStorage.removeItem("user");
          }
        })
        .catch((err) => {
          console.error(err);
          setUser(null);
          localStorage.removeItem("user");
        });
    }
  }, []);

  const login = async (email: string, password: string) => {
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    
    const data = await res.json().catch(() => ({ error: "فشل تسجيل الدخول" }));
    
    if (!res.ok) {
      throw new Error(data.error || "فشل تسجيل الدخول");
    }
    
    setUser(data);
    localStorage.setItem("user", JSON.stringify(data));
  };

  const register = async (name: string, email: string, password: string) => {
    const res = await fetch("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email, password }),
    });
    
    const data = await res.json().catch(() => ({ error: "فشل التسجيل" }));
    
    if (!res.ok) {
      throw new Error(data.error || "فشل التسجيل");
    }
    
    setUser(data);
    localStorage.setItem("user", JSON.stringify(data));
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem("user");
  };

  const refreshUser = async () => {
    if (!user) return;
    const res = await fetch(`/api/users/${user.id}`);
    if (res.ok) {
      const data = await res.json();
      setUser(data);
      localStorage.setItem("user", JSON.stringify(data));
    }
  };

  const updateCurrency = async (currency: string) => {
    if (!user) return;
    const res = await fetch(`/api/users/${user.id}/currency`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currency })
    });
    if (res.ok) {
      const data = await res.json();
      const newBalance = data.newBalance !== undefined ? data.newBalance : user.balance;
      const updatedUser = { ...user, preferred_currency: currency, balance: newBalance };
      setUser(updatedUser);
      localStorage.setItem("user", JSON.stringify(updatedUser));
    }
  };

  return (
    <AuthContext.Provider value={{ user, setUser, login, register, logout, refreshUser, updateCurrency }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within an AuthProvider");
  return context;
};
