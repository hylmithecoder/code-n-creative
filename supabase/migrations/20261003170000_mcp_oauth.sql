-- MCP memakai OAuth 2.1 (authorization code + PKCE) dengan client ID/rahasia
-- yang dibuat admin. Token statis `camp_…` lama tidak berlaku lagi.

create table public.mcp_oauth_clients (
  id uuid primary key default gen_random_uuid(),
  client_id text not null unique,
  secret_hash text not null,
  name text not null,
  -- Kosong = redirect URI pertama yang diizinkan admin akan dikunci (trust on first use).
  redirect_uris text[] not null default '{}' check (cardinality(redirect_uris) <= 10),
  scopes text[] not null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
alter table public.mcp_oauth_clients enable row level security;
revoke all on public.mcp_oauth_clients from anon, authenticated;
grant all on public.mcp_oauth_clients to service_role;

create table public.mcp_oauth_codes (
  code_hash text primary key,
  client_id uuid not null references public.mcp_oauth_clients(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  redirect_uri text not null,
  code_challenge text,
  scopes text[] not null,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index mcp_oauth_codes_client_idx on public.mcp_oauth_codes(client_id);
alter table public.mcp_oauth_codes enable row level security;
revoke all on public.mcp_oauth_codes from anon, authenticated;
grant all on public.mcp_oauth_codes to service_role;

-- Access token OAuth disimpan di mcp_tokens (hash), lengkap dengan refresh token.
alter table public.mcp_tokens
  add column client_id uuid references public.mcp_oauth_clients(id) on delete cascade,
  add column refresh_hash text unique,
  add column refresh_expires_at timestamptz;
create index mcp_tokens_client_idx on public.mcp_tokens(client_id);

update public.mcp_tokens set revoked_at = now() where client_id is null and revoked_at is null;
