import { supabase } from 'integrations/supabase/client';

export async function provisionAuthUser(params: {
  email: string;
  password: string;
  fullName?: string;
  allowExisting?: boolean;
}): Promise<{ userId: string; created: boolean }> {
  const { email, password, fullName, allowExisting = true } = params;

  const { data, error } = await supabase.functions.invoke('provision-auth-user', {
    body: {
      email,
      password,
      fullName,
      allowExisting,
    },
  });

  if (error) {
    throw new Error(error.message || 'User provisioning failed');
  }

  if (!data?.success || !data?.userId) {
    throw new Error(data?.error || 'User provisioning failed');
  }

  return {
    userId: data.userId as string,
    created: Boolean(data.created),
  };
}
