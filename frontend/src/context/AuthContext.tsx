import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  authApi,
  clearStoredToken,
  getStoredToken,
  setStoredToken,
} from "../lib/api";
import type { User } from "../types/api";

export interface AuthContextValue {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  isAdmin: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (
    email: string,
    fullName: string,
    password: string
  ) => Promise<User>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => getStoredToken());
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(() =>
    Boolean(getStoredToken())
  );

  useEffect(() => {
    const stored = getStoredToken();
    if (!stored) {
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    setIsLoading(true);

    authApi
      .me(stored)
      .then((profile) => {
        if (cancelled) return;
        setToken(stored);
        setUser(profile);
      })
      .catch(() => {
        if (cancelled) return;
        clearStoredToken();
        setToken(null);
        setUser(null);
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(
    async (email: string, password: string): Promise<User> => {
      const tokenRes = await authApi.login({ email, password });
      setStoredToken(tokenRes.access_token);
      try {
        const profile = await authApi.me(tokenRes.access_token);
        setToken(tokenRes.access_token);
        setUser(profile);
        return profile;
      } catch (err) {
        clearStoredToken();
        setToken(null);
        setUser(null);
        throw err;
      }
    },
    []
  );

  const register = useCallback(
    async (
      email: string,
      fullName: string,
      password: string
    ): Promise<User> => {
      await authApi.register({
        email,
        full_name: fullName,
        password,
      });
      return login(email, password);
    },
    [login]
  );

  const logout = useCallback(() => {
    clearStoredToken();
    setToken(null);
    setUser(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      token,
      isLoading,
      isAdmin: user?.role === "admin",
      login,
      register,
      logout,
    }),
    [user, token, isLoading, login, register, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/** Access authentication state and actions from AuthProvider. */
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
