import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let adminClient: SupabaseClient | null = null;
let publicClient: SupabaseClient | null = null;

function getRequiredEnv(name: 'SUPABASE_URL' | 'SUPABASE_PUBLISHABLE_KEY' | 'SUPABASE_SECRET_KEY'): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(
      `Missing ${name} environment variable. Configure it in AI Studio Secrets or your server .env file.`
    );
  }
  return value;
}

export function getSupabaseAdmin(): SupabaseClient {
  if (adminClient) return adminClient;
  const url = getRequiredEnv('SUPABASE_URL');
  const secretKey = getRequiredEnv('SUPABASE_SECRET_KEY');
  adminClient = createClient(url, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
  return adminClient;
}

export function getSupabasePublic(): SupabaseClient {
  if (publicClient) return publicClient;
  const url = getRequiredEnv('SUPABASE_URL');
  const publishableKey = getRequiredEnv('SUPABASE_PUBLISHABLE_KEY');
  publicClient = createClient(url, publishableKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
  return publicClient;
}

export function createSupabaseUserClient(accessToken: string): SupabaseClient {
  const url = getRequiredEnv('SUPABASE_URL');
  const publishableKey = getRequiredEnv('SUPABASE_PUBLISHABLE_KEY');
  return createClient(url, publishableKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  });
}

export function formatSupabaseError(error: { message?: string; code?: string } | null | undefined, action: string): Error {
  const rawMessage = error?.message || 'Unknown Supabase database error';
  if (/permission denied for table/i.test(rawMessage) || error?.code === '42501') {
    return new Error(
      `Supabase permission error while ${action}: ${rawMessage}. Run "grant usage on schema public to anon, authenticated, service_role; grant select, insert, update, delete on all tables in schema public to authenticated, service_role;" in the Supabase SQL Editor.`
    );
  }
  return new Error(`Supabase error while ${action}: ${rawMessage}`);
}
