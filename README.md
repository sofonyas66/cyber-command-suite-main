# SecNet Command Center

A multi-tenant security operations dashboard built to see how far a real RLS-backed, role-based security tool could be taken with a modern React + Supabase stack — asset inventory, vulnerability management, incident response, detection rules, network topology, runbooks, and change management in one workspace.

Live demo: https://secnet-command-center.vercel.app

## What this demonstrates

- **Database-enforced authorization, not just UI checks.** Every table is scoped by `workspace_id` and locked down with Postgres Row Level Security — a user's access is enforced by the database itself, keyed off their role (`owner` / `admin` / `analyst` / `readonly`) in that workspace, not by what the frontend chooses to show or hide.
- **Server-side logic where it has to be server-side.** Supabase Edge Functions handle anything that needs a service-role key or a third-party call (verifying a Splunk webhook token, fetching Splunk saved searches), each independently checking the caller's JWT and workspace membership rather than trusting the client.
- **CSV import pipelines with real validation**, not just a file upload: column-mapping auto-detection, enum validation, hostname/plugin-based deduplication, and new-vs-update diffing against existing records before anything is written.
- **A deliberate hardening pass** on top of working features — see [Security notes](#security-notes) below for what was found and fixed.

## Features

- **Dashboard** — at-a-glance workspace health: open incidents, critical vulnerabilities, recent activity, tasks.
- **Assets** — IT asset inventory (hostname, IP, OS, criticality, environment, owner), with CSV import (upload → column mapping → validation/dedup preview → batch insert/update) and CSV export.
- **Vulnerabilities** — findings tracked by severity and status, linkable to affected assets, with CSV import built for Nessus/Qualys-style exports.
- **Detections** — detection rule inventory (source, status, severity, MITRE mapping).
- **Incidents** — incident records with timeline, artifacts, tags, and linked assets; can be created automatically from a Splunk alert via the webhook integration.
- **Runbooks** — documented response procedures.
- **Changes** — change request tracking with an approval workflow.
- **Networks** — sites, subnets, VLANs, interfaces, and ports/services.
- **Logs & Queries** — saved queries and reusable log snippets.
- **Tasks** — lightweight task tracking tied to the workspace.
- **Global search** — search across the workspace's records from anywhere in the app.
- **Settings** — profile, theme, integrations (Splunk webhook + saved-search sync), and a Data tab (CSV export, workspace data reset) with explicit confirmation before anything destructive.
- **Multi-tenant workspaces** — each user can belong to multiple workspaces with a distinct role in each; every query and policy is workspace-scoped.

## Screenshots

| Dashboard | Assets |
|---|---|
| ![Dashboard](docs/screenshots/dashboard.png) | ![Assets](docs/screenshots/assets.png) |

| Vulnerabilities | Incidents |
|---|---|
| ![Vulnerabilities](docs/screenshots/vulnerabilities.png) | ![Incidents](docs/screenshots/incidents.png) |

| Networks |
|---|
| ![Networks](docs/screenshots/networks.png) |

## Tech stack

- **Frontend:** React, TypeScript, Vite, shadcn/ui, Tailwind CSS
- **Backend:** Supabase (Postgres, Row Level Security, Auth, Edge Functions)
- **CSV parsing:** PapaParse
- **Package manager:** pnpm

## Architecture

- **Workspaces** are the tenancy boundary. Every content table carries a `workspace_id`, and RLS policies join through `workspace_members` to check the caller's role before allowing `SELECT`/`INSERT`/`UPDATE`/`DELETE`.
- **Roles** (`owner`, `admin`, `analyst`, `readonly`) gate write access at both the database layer (RLS policies) and the UI layer (`useWorkspace()` exposes `canEdit`/`canDelete`/`canManageMembers` so the interface doesn't even offer actions a user's role can't perform) — the database is the actual enforcement point; the UI checks are for a better experience, not the security boundary.
- **Edge Functions** (`supabase/functions/`) handle anything needing the service-role key or an outbound call to Splunk: `get-integration-config` and `splunk-saved-searches` both validate the caller's JWT and workspace membership before touching integration data; `splunk-webhook` authenticates inbound Splunk alerts by a per-integration webhook token and sanitizes everything from the external payload before it's written to the database.
- **Destructive operations** (workspace data reset) run through a `SECURITY DEFINER` Postgres function that re-checks the caller's role server-side rather than trusting a client-side guard.

## Security notes

This project went through a deliberate hardening pass rather than treating "feature complete" as "done":

- **Fixed:** an edge function (`splunk-saved-searches`) was missing the workspace-membership check its sibling functions already had, so a user could request another workspace's Splunk saved searches by supplying its `integration_id`. Added the same membership check used elsewhere.
- **Fixed:** that same function was returning raw internal error messages to the client; now returns a generic error and logs details server-side only.
- **Patched:** `react-router-dom` bumped to fix a known open-redirect-to-XSS advisory.
- **Known limitation, documented rather than silently left:** integration secrets (e.g. a Splunk API token) are stored as plaintext in `integration_secrets.encrypted_value` — the column name is a misnomer carried over from an earlier design. The only protection is Row Level Security restricting that table to `admin`/`owner` roles in the owning workspace. A future iteration would encrypt these at write time via an edge function holding a server-side key (e.g. Supabase Vault) instead of relying on RLS alone.
- **Known limitation:** the Splunk integration is implemented and reviewed but not exercised against a real Splunk instance by the author.

## Local development

```bash
pnpm install
pnpm dev        # start the dev server
pnpm typecheck  # TypeScript check
pnpm build      # production build
```

You'll need your own Supabase project: set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in a `.env` file (see `.env.example`), then run the SQL files in `supabase/migrations/` against it in order, via the Supabase dashboard's SQL editor or the Supabase CLI.
