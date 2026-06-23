import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { User, Session } from '@supabase/supabase-js';
import { supabase } from 'integrations/supabase/client';
import { ActivityLog } from '@/services/activityLogger';
import type { AppRole } from '@/types/database';

interface AuthContextType {
  user: User | null;
  session: Session | null;
  loading: boolean;
  role: AppRole | null;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signUp: (email: string, password: string, fullName: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<AppRole | null>(null);
  const [loading, setLoading] = useState(true);

  // Fetch user role from user_roles table
  const fetchUserRole = async (userId: string) => {
    try {
      const { data, error } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', userId);

      if (error) {
        console.error('Error fetching user role:', error);
        setRole(null);
      } else {
        const roles = (data ?? []).map((row) => row.role as string);
        if (roles.includes('admin')) {
          setRole('admin');
        } else if (roles.includes('client')) {
          setRole('client');
        } else if (roles.includes('consultant')) {
          setRole('consultant');
        } else {
          setRole(null);
        }
      }
    } catch (error) {
      console.error('Error fetching user role:', error);
      setRole(null);
    }
  };

  useEffect(() => {
    let lastRoleFetchUserId: string | null = null;

    // Set up auth state listener — this fires INITIAL_SESSION on mount,
    // so there is no need for a separate getSession() call.
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        // If the token refresh failed (session is null on TOKEN_REFRESHED),
        // sign out cleanly and stop – do NOT retry.
        if (event === 'TOKEN_REFRESHED' && !session) {
          if (import.meta.env.DEV) console.warn('Token refresh failed – signing out to avoid retry loop');
          setSession(null);
          setUser(null);
          setRole(null);
          setLoading(false);
          return;
        }

        setSession(session);
        setUser(session?.user ?? null);

        if (session?.user) {
          // Avoid re-fetching the role if we already fetched it for this user
          if (lastRoleFetchUserId === session.user.id) {
            setLoading(false);
            return;
          }
          lastRoleFetchUserId = session.user.id;

          // Use setTimeout to avoid Supabase deadlock on token refresh
          setTimeout(async () => {
            await fetchUserRole(session.user.id);
            setLoading(false);
          }, 0);
        } else {
          lastRoleFetchUserId = null;
          setRole(null);
          setLoading(false);
        }
      }
    );

    return () => subscription.unsubscribe();
  }, []);

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return { error };
  };

  const signUp = async (email: string, password: string, fullName: string) => {
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: window.location.origin,
        data: { full_name: fullName },
      },
    });
    return { error };
  };

  const signOut = async () => {
    await ActivityLog.signedOut();
    await supabase.auth.signOut();
  };

  return (
    <AuthContext.Provider value={{ user, session, loading, role, signIn, signUp, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
