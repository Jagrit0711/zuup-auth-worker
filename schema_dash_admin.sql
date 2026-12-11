-- ==============================================================================
-- Zuup Auth & Payments Super Admin Schema Migration
-- Run this in Supabase SQL Editor to initialize tables, indexes, RLS policies,
-- and the SQL executor RPC used by dash.auth.zuup.dev / dash.zuup.dev.
-- ==============================================================================

-- 1. Payments Table (All completed/attempted Razorpay transactions)
-- Independent payment record shared across the Zuup ecosystem (dash, event sites, validate, code, ...)
CREATE TABLE IF NOT EXISTS public.payments (
    id TEXT PRIMARY KEY,
    payment_id TEXT,
    order_id TEXT,
    session_id TEXT,
    amount NUMERIC NOT NULL DEFAULT 0,
    currency TEXT NOT NULL DEFAULT 'INR',
    status TEXT NOT NULL DEFAULT 'created',
    reason TEXT,
    event TEXT,
    event_id TEXT,
    customer_email TEXT,
    customer_name TEXT,
    customer_phone TEXT,
    client_name TEXT DEFAULT 'Zuup Ecosystem',
    photo_url TEXT,
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payments_status ON public.payments(status);
CREATE INDEX IF NOT EXISTS idx_payments_created_at ON public.payments(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payments_customer_email ON public.payments(customer_email);
CREATE INDEX IF NOT EXISTS idx_payments_event ON public.payments(event);
CREATE INDEX IF NOT EXISTS idx_payments_reason ON public.payments(reason);

-- 2. Payment Links Table (Generated on dash.auth.zuup.dev)
CREATE TABLE IF NOT EXISTS public.payment_links (
    id TEXT PRIMARY KEY,
    amount NUMERIC NOT NULL,
    currency TEXT NOT NULL DEFAULT 'INR',
    description TEXT,
    customer_email TEXT,
    customer_name TEXT,
    customer_phone TEXT,
    short_url TEXT,
    status TEXT NOT NULL DEFAULT 'created',
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payment_links_created_at ON public.payment_links(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payment_links_status ON public.payment_links(status);

-- 3. Security & Auth Audit Logs Table
CREATE TABLE IF NOT EXISTS public.auth_audit_logs (
    id TEXT PRIMARY KEY,
    client_name TEXT NOT NULL,
    app_origin TEXT,
    action TEXT NOT NULL,
    user_email TEXT,
    ip_address TEXT,
    country TEXT,
    status TEXT NOT NULL DEFAULT 'success',
    details JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_auth_audit_logs_client ON public.auth_audit_logs(client_name);
CREATE INDEX IF NOT EXISTS idx_auth_audit_logs_created_at ON public.auth_audit_logs(created_at DESC);

-- 4. Identity & MeriPehchaan / DigiLocker KYC Verifications Table
CREATE TABLE IF NOT EXISTS public.kyc_verifications (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    user_email TEXT,
    provider TEXT NOT NULL DEFAULT 'meripehchaan',
    digilocker_id TEXT,
    verified_name TEXT,
    aadhaar_name TEXT,
    aadhaar_masked TEXT,
    masked_aadhaar TEXT,
    dob TEXT,
    gender TEXT,
    email TEXT,
    pan_number TEXT,
    photo TEXT,
    care_of TEXT,
    address TEXT,
    status TEXT NOT NULL DEFAULT 'verified',
    verified_at TIMESTAMPTZ DEFAULT now(),
    raw_id_token TEXT
);

CREATE INDEX IF NOT EXISTS idx_kyc_verifications_user_id ON public.kyc_verifications(user_id);
CREATE INDEX IF NOT EXISTS idx_kyc_verifications_provider ON public.kyc_verifications(provider);
CREATE INDEX IF NOT EXISTS idx_kyc_verifications_verified_at ON public.kyc_verifications(verified_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_kyc_verifications_user_provider ON public.kyc_verifications(user_id, provider);

-- 5. One-time KYC verification links (burnable links from dash.zuup.dev)
CREATE TABLE IF NOT EXISTS public.kyc_verification_links (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    session_id TEXT UNIQUE NOT NULL,
    recipient_name TEXT,
    recipient_email TEXT,
    client_name TEXT DEFAULT 'Zuup Verification',
    redirect_uri TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    expires_at TIMESTAMPTZ,
    verified_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    verified_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_kyc_verification_links_session ON public.kyc_verification_links(session_id);
CREATE INDEX IF NOT EXISTS idx_kyc_verification_links_status ON public.kyc_verification_links(status);

-- 6. WebAuthn Passkeys (FIDO2) registered per user
CREATE TABLE IF NOT EXISTS public.user_passkeys (
    id TEXT PRIMARY KEY,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    email TEXT,
    label TEXT,
    public_key_spki TEXT,
    alg INTEGER,
    counter BIGINT DEFAULT 0,
    transports JSONB DEFAULT '[]'::jsonb,
    last_used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_passkeys_user_id ON public.user_passkeys(user_id);
CREATE INDEX IF NOT EXISTS idx_user_passkeys_email ON public.user_passkeys(email);

-- 7. OAuth client registry (server-managed, used by /api/oauth routes and SSO redirect allowlisting)
CREATE TABLE IF NOT EXISTS public.oauth_clients (
    client_id TEXT PRIMARY KEY,
    name TEXT,
    client_secret TEXT,
    allowed_origins JSONB DEFAULT '[]'::jsonb,
    allowed_redirect_uris JSONB DEFAULT '[]'::jsonb,
    allowed_scopes JSONB DEFAULT '[]'::jsonb,
    is_first_party BOOLEAN DEFAULT true,
    is_public BOOLEAN DEFAULT true,
    homepage_url TEXT,
    icon_url TEXT,
    created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_oauth_clients_client_id ON public.oauth_clients(client_id);

-- 8. Enable Row Level Security (RLS) & Service Role policies
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auth_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kyc_verifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kyc_verification_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_passkeys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.oauth_clients ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    DROP POLICY IF EXISTS "Service role full access payments" ON public.payments;
    CREATE POLICY "Service role full access payments" ON public.payments FOR ALL TO service_role USING (true) WITH CHECK (true);

    DROP POLICY IF EXISTS "Service role full access payment_links" ON public.payment_links;
    CREATE POLICY "Service role full access payment_links" ON public.payment_links FOR ALL TO service_role USING (true) WITH CHECK (true);

    DROP POLICY IF EXISTS "Service role full access auth_audit_logs" ON public.auth_audit_logs;
    CREATE POLICY "Service role full access auth_audit_logs" ON public.auth_audit_logs FOR ALL TO service_role USING (true) WITH CHECK (true);

    DROP POLICY IF EXISTS "Service role full access kyc_verifications" ON public.kyc_verifications;
    CREATE POLICY "Service role full access kyc_verifications" ON public.kyc_verifications FOR ALL TO service_role USING (true) WITH CHECK (true);

    DROP POLICY IF EXISTS "Service role full access kyc_verification_links" ON public.kyc_verification_links;
    CREATE POLICY "Service role full access kyc_verification_links" ON public.kyc_verification_links FOR ALL TO service_role USING (true) WITH CHECK (true);

    DROP POLICY IF EXISTS "Service role full access user_passkeys" ON public.user_passkeys;
    CREATE POLICY "Service role full access user_passkeys" ON public.user_passkeys FOR ALL TO service_role USING (true) WITH CHECK (true);

    DROP POLICY IF EXISTS "Service role full access oauth_clients" ON public.oauth_clients;
    CREATE POLICY "Service role full access oauth_clients" ON public.oauth_clients FOR ALL TO service_role USING (true) WITH CHECK (true);
END $$;

-- 8b. Support Tickets Table (Member & Staff Triage)
CREATE TABLE IF NOT EXISTS public.support_tickets (
    id TEXT PRIMARY KEY,
    ticket_number TEXT UNIQUE NOT NULL,
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    user_email TEXT NOT NULL,
    user_name TEXT,
    subject TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'general',
    priority TEXT NOT NULL DEFAULT 'normal',
    status TEXT NOT NULL DEFAULT 'open',
    assigned_to TEXT,
    assigned_role TEXT,
    messages JSONB DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_support_tickets_user ON public.support_tickets(user_email);
CREATE INDEX IF NOT EXISTS idx_support_tickets_status ON public.support_tickets(status);
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    DROP POLICY IF EXISTS "Service role full access support_tickets" ON public.support_tickets;
    CREATE POLICY "Service role full access support_tickets" ON public.support_tickets FOR ALL TO service_role USING (true) WITH CHECK (true);
END $$;

-- 9b. User Photos / Avatar (unified across GitHub, Google, manual upload)
-- code.zuup.dev, dash.zuup.dev, validate.zuup.dev and any new Zuup site read from here.
CREATE TABLE IF NOT EXISTS public.user_photos (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    email TEXT NOT NULL,
    photo_url TEXT NOT NULL,
    source TEXT NOT NULL DEFAULT 'manual', -- google | github | manual | upload
    is_primary BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_user_photos_user_primary ON public.user_photos(user_id) WHERE is_primary;
CREATE INDEX IF NOT EXISTS idx_user_photos_user_id ON public.user_photos(user_id);
CREATE INDEX IF NOT EXISTS idx_user_photos_email ON public.user_photos(email);
ALTER TABLE public.user_photos ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    DROP POLICY IF EXISTS "Service role full access user_photos" ON public.user_photos;
    CREATE POLICY "Service role full access user_photos" ON public.user_photos FOR ALL TO service_role USING (true) WITH CHECK (true);
END $$;

-- 9. Direct SQL Execution Helper RPC (Allows dash.auth.zuup.dev to execute SQL directly from the Console)
CREATE OR REPLACE FUNCTION public.exec_sql(query text)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    result json;
BEGIN
    EXECUTE 'SELECT coalesce(json_agg(t), ''[]''::json) FROM (' || query || ') t' INTO result;
    RETURN result;
EXCEPTION WHEN OTHERS THEN
    RETURN json_build_object('error', SQLERRM, 'detail', SQLSTATE);
END;
$$;

GRANT EXECUTE ON FUNCTION public.exec_sql(text) TO service_role;
