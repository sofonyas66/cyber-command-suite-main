-- Function to wipe all workspace-content data while preserving the workspace and its membership.
-- This deletes all rows scoped to the given workspace_id from content tables only.
-- The workspaces and workspace_members tables are explicitly NOT touched.
-- Use this for implementing a "Delete All Data" feature scoped to a workspace.

CREATE OR REPLACE FUNCTION public.delete_workspace_data(
  _workspace_id uuid
) RETURNS void AS $$
BEGIN
  -- Authorize caller
  IF NOT has_workspace_role_or_higher(auth.uid(), _workspace_id, 'admin') THEN
    RAISE EXCEPTION 'Not authorized to delete workspace data';
  END IF;

  -- Delete from tables that reference other content tables via FK (children first)
  -- asset_networks references assets and networks
  DELETE FROM public.asset_networks
  WHERE asset_id IN (SELECT id FROM public.assets WHERE workspace_id = _workspace_id)
     OR network_id IN (SELECT id FROM public.networks WHERE workspace_id = _workspace_id);

  -- vuln_assets references assets and vulnerabilities
  DELETE FROM public.vuln_assets
  WHERE asset_id IN (SELECT id FROM public.assets WHERE workspace_id = _workspace_id)
     OR vulnerability_id IN (SELECT id FROM public.vulnerabilities WHERE workspace_id = _workspace_id);

  -- incident_assets references incidents and assets
  DELETE FROM public.incident_assets
  WHERE incident_id IN (SELECT id FROM public.incidents WHERE workspace_id = _workspace_id)
     OR asset_id IN (SELECT id FROM public.assets WHERE workspace_id = _workspace_id);

  -- integration_secrets references integrations (will cascade via integrations delete)
  -- sync_runs references integrations (will cascade via integrations delete)
  -- interfaces references assets via asset_id (ON DELETE CASCADE) and vlans via vlan_id
  -- ports_services references assets via asset_id (ON DELETE CASCADE)
  DELETE FROM public.interfaces
  WHERE workspace_id = _workspace_id;

  -- Delete from workspace-scoped content tables
  -- Order: join tables and FK-dependent tables first, then main tables

  -- detections - no FK dependencies
  DELETE FROM public.detections WHERE workspace_id = _workspace_id;

  -- assets and its dependents (networks no longer cascade via asset_networks after we delete it, but networks has its own FK)
  DELETE FROM public.assets WHERE workspace_id = _workspace_id;

  -- networks - also has site_id FK (SET NULL on delete), and vlans reference networks via vlan_id network_id
  DELETE FROM public.networks WHERE workspace_id = _workspace_id;

  -- vulnerabilities
  DELETE FROM public.vulnerabilities WHERE workspace_id = _workspace_id;

  -- incidents
  DELETE FROM public.incidents WHERE workspace_id = _workspace_id;

  -- runbooks
  DELETE FROM public.runbooks WHERE workspace_id = _workspace_id;

  -- log_snippets
  DELETE FROM public.log_snippets WHERE workspace_id = _workspace_id;

  -- tasks
  DELETE FROM public.tasks WHERE workspace_id = _workspace_id;

  -- notifications
  DELETE FROM public.notifications WHERE workspace_id = _workspace_id;

  -- integrations (sync_runs and integration_secrets cascade via integrations FK)
  DELETE FROM public.integrations WHERE workspace_id = _workspace_id;

  -- sites
  DELETE FROM public.sites WHERE workspace_id = _workspace_id;

  -- vlans (workspace-scoped; FKs to networks(id) and sites(id) are SET NULL, safely deleted afterward)
  DELETE FROM public.vlans WHERE workspace_id = _workspace_id;

  -- ports_services (asset_id FK is CASCADE; also has workspace_id)
  DELETE FROM public.ports_services WHERE workspace_id = _workspace_id;

  -- changes
  DELETE FROM public.changes WHERE workspace_id = _workspace_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

GRANT EXECUTE ON FUNCTION public.delete_workspace_data(uuid) TO authenticated;