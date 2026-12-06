-- The integration_secrets.encrypted_value column name is a misnomer: no
-- application-layer or database-layer encryption is actually applied to it.
-- IntegrationsTab.tsx writes the raw Splunk URL/token straight into this
-- column. The only protection on these values is Row Level Security, which
-- restricts SELECT/INSERT/UPDATE/DELETE on this table to users holding
-- 'admin' or 'owner' role in the owning workspace (see the "Admins+ can ...
-- integration secrets" policies created in
-- 20251219232854_47d42516-4130-412a-87b5-8f0c8367a179.sql).
--
-- This comment documents the real security model rather than changing it:
-- renaming the column would touch the generated types.ts, the client code
-- in IntegrationsTab.tsx, and both the get-integration-config and
-- splunk-saved-searches edge functions for no actual security gain. If this
-- project ever needs true encryption at rest, the correct fix is to encrypt
-- in an edge function with a server-held key (e.g. via Supabase Vault)
-- before insert, and decrypt only when an edge function needs to call out
-- to the third-party service.
COMMENT ON COLUMN public.integration_secrets.encrypted_value IS
  'NOT encrypted despite the column name. Stored as plaintext; protected only by RLS (admin/owner role in the owning workspace). See migration 20261206173116 for details.';
