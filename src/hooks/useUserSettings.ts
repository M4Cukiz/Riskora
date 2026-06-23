import { useState, useEffect } from 'react';
import { supabase } from 'integrations/supabase/client';
import { UserSettings } from '@/types/database';
import { useAuth } from '@/contexts/AuthContext';

export function useUserSettings() {
  const { user } = useAuth();
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user?.id) {
      loadSettings();
    }
  }, [user?.id]);

  const loadSettings = async () => {
    try {
      const { data, error } = await supabase
        .from('user_settings')
        .select('*')
        .eq('user_id', user?.id)
        .single();

      if (error && error.code !== 'PGRST116') { // PGRST116 = no rows returned
        throw error;
      }

      if (data) {
        setSettings(data);
      } else {
        // Create default settings if none exist
        const defaultSettings = {
          user_id: user?.id,
          smtp_host: 'smtp.gmail.com',
          smtp_port: 587,
          smtp_secure: false,
        };

        const { data: newSettings, error: insertError } = await supabase
          .from('user_settings')
          .insert(defaultSettings)
          .select()
          .single();

        if (insertError) throw insertError;
        setSettings(newSettings);
      }
    } catch (error) {
      console.error('Error loading user settings:', error);
    } finally {
      setLoading(false);
    }
  };

  const updateSettings = async (updates: Partial<UserSettings>) => {
    if (!settings?.id) return;

    setSaving(true);
    try {
      const { data, error } = await supabase
        .from('user_settings')
        .update(updates)
        .eq('id', settings.id)
        .select()
        .single();

      if (error) throw error;
      setSettings(data);
    } catch (error) {
      console.error('Error updating user settings:', error);
      throw error;
    } finally {
      setSaving(false);
    }
  };

  const testSMTPConnection = async () => {
    if (!settings) return { success: false, error: 'No settings available' };

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return { success: false, error: 'Not authenticated' };

      const { data, error } = await supabase.functions.invoke('test-smtp', {
        body: {
          smtp_host: settings.smtp_host,
          smtp_port: settings.smtp_port,
          smtp_username: settings.smtp_username,
          smtp_password: settings.smtp_password,
          smtp_secure: settings.smtp_secure,
        },
      });

      if (error) return { success: false, error: error.message };
      return data as { success: boolean; message?: string; error?: string };
    } catch (error) {
      return { success: false, error: error.message };
    }
  };

  return {
    settings,
    loading,
    saving,
    updateSettings,
    testSMTPConnection,
    refreshSettings: loadSettings,
  };
}