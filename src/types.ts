export interface Env {
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  SUPABASE_JWT_SECRET: string;
  TURNSTILE_SECRET_KEY?: string;
  TURNSTILE_SITE_KEY?: string;
  RAZORPAY_KEY_ID?: string;
  RAZORPAY_KEY_SECRET?: string;
  MERIPEHCHAAN_CLIENT_ID?: string;
  MERIPEHCHAAN_CLIENT_SECRET?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  RESEND_API_KEY?: string;
  AUTH_ALERT_FROM?: string;
  GOOGLE_WALLET_ISSUER_ID?: string;
  GOOGLE_WALLET_SA_EMAIL?: string;
  GOOGLE_WALLET_PRIVATE_KEY?: string;
  APPLE_PASS_TYPE_ID?: string;
  APPLE_TEAM_ID?: string;
  APPLE_SIGNING_CERTIFICATE?: string;
  APPLE_SIGNING_KEY?: string;
  APPLE_WWDR_CERTIFICATE?: string;
  GATEWAY_SECRET?: string;
  ADMIN_SECRET?: string;
  ADMIN_EMAIL?: string;
  CLOUDFLARE_API_TOKEN?: string;
  CLOUDFLARE_ACCOUNT_ID?: string;
  CLOUDFLARE_ZONE_ID?: string;
  SUPABASE_MANAGEMENT_TOKEN?: string;
  ZUUP_OAUTH_SIGNING_SECRET?: string;
  RATE_LIMITER?: KVNamespace;
  ZUUP_OAUTH?: KVNamespace;
}

export type AppEnv = {
  Bindings: Env;
};

export interface OAuthClientRecord {
  client_id: string;
  name: string;
  client_secret?: string;
  allowed_origins: string[];
  allowed_redirect_uris: string[];
  allowed_scopes: string[];
  is_first_party: boolean;
  is_public?: boolean;
  homepage_url?: string;
  icon_url?: string;
  source?: 'builtin' | 'kv' | 'supabase';
  created_at?: string;
}

export interface AuthLogEntry {
  id?: string;
  action: string;
  status: 'success' | 'failed' | 'blocked';
  site?: string;
  client_id?: string;
  email?: string;
  user_id?: string;
  details?: Record<string, unknown>;
}
