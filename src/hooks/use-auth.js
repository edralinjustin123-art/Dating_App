import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { isSupabaseConfigured, requireSupabase } from '../lib/supabase';
import { getMyProfile } from '../services/profiles';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [profileError, setProfileError] = useState(null);

  useEffect(() => {
    if (!isSupabaseConfigured) return undefined;

    let active = true;
    const client = requireSupabase();
    const loadProfile = async (nextSession) => {
      if (!nextSession?.user) {
        if (active) {
          setProfile(null);
          setProfileError(null);
          setLoading(false);
        }
        return;
      }
      try {
        const nextProfile = await getMyProfile();
        if (active) {
          setProfile(nextProfile);
          setProfileError(null);
        }
      } catch (error) {
        if (active) {
          setProfile(null);
          setProfileError(error);
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    client.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) setProfileError(error);
      setSession(data?.session || null);
      return loadProfile(data?.session);
    }).catch((error) => {
      if (active) {
        setProfileError(error);
        setLoading(false);
      }
    });

    const { data: { subscription } } = client.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession);
      if (!nextSession) {
        setProfile(null);
        setProfileError(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      Promise.resolve().then(() => loadProfile(nextSession));
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const refreshProfile = async () => {
    const nextProfile = await getMyProfile();
    setProfile(nextProfile);
    setProfileError(null);
    return nextProfile;
  };
  const value = useMemo(() => ({
    session,
    profile,
    loading,
    profileError,
    refreshProfile,
  }), [session, profile, loading, profileError]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider.');
  return context;
}
