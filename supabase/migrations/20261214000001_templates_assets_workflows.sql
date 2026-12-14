-- Image Templates, Project Assets, and Workflow Execution Persistence
-- Adjusts project_id to text referencing public.chats(id) and user_id/created_by to nullable auth.users(id)
-- so both authenticated Supabase Auth sessions and single-workspace service-role sessions work seamlessly.

create extension if not exists pgcrypto;

-- 1. agent_templates: Pre-structured image starting presets with {{variable}} skeletons
create table if not exists public.agent_templates (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  title text not null,
  category text not null,
  description text,
  preview_url text,
  tags text[] not null default '{}',
  badge text not null default 'Image',
  gradient text not null default 'from-indigo-950/90 via-sky-950/60 to-slate-950',
  icon text not null default 'sparkles',
  prompt_template text not null,
  variables jsonb not null default '[]'::jsonb,
  preset_config jsonb not null default '{}'::jsonb,
  is_system boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists agent_templates_category_sort_idx
  on public.agent_templates (category, sort_order asc);

-- 2. agent_workflow_runs: Tracks template & image generation execution per conversation turn
create table if not exists public.agent_workflow_runs (
  id uuid primary key default gen_random_uuid(),
  project_id text not null references public.chats(id) on delete cascade,
  turn_key text,
  user_id uuid references auth.users(id) on delete set null,
  template_id uuid references public.agent_templates(id) on delete set null,
  status text not null default 'running' check (status in ('clarifying', 'running', 'completed', 'failed')),
  resolved_inputs jsonb not null default '{}'::jsonb,
  current_step_index integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists agent_workflow_runs_project_idx
  on public.agent_workflow_runs (project_id, created_at desc);

create index if not exists agent_workflow_runs_turn_key_idx
  on public.agent_workflow_runs (turn_key)
  where turn_key is not null;

-- 3. agent_workflow_steps: Intermediate outputs and per-step revision state
create table if not exists public.agent_workflow_steps (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.agent_workflow_runs(id) on delete cascade,
  step_index integer not null,
  step_key text not null,
  title text not null,
  status text not null default 'pending' check (status in ('pending', 'running', 'completed', 'needs_revision', 'failed')),
  input_payload jsonb not null default '{}'::jsonb,
  output_payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (run_id, step_index)
);

create index if not exists agent_workflow_steps_run_idx
  on public.agent_workflow_steps (run_id, step_index asc);

-- 4. project_assets: Reusable characters, products, images, and generated outputs with @handles
create table if not exists public.project_assets (
  id uuid primary key default gen_random_uuid(),
  project_id text not null references public.chats(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  handle text not null,
  asset_type text not null check (asset_type in ('character', 'product', 'image', 'video', 'audio', 'script')),
  storage_url text not null,
  metadata jsonb not null default '{}'::jsonb,
  source_step_id uuid references public.agent_workflow_steps(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (project_id, handle)
);

create index if not exists project_assets_project_created_idx
  on public.project_assets (project_id, created_at desc);

create index if not exists project_assets_handle_idx
  on public.project_assets (project_id, lower(handle));

-- Enable Row Level Security on all tables
alter table public.agent_templates enable row level security;
alter table public.agent_workflow_runs enable row level security;
alter table public.agent_workflow_steps enable row level security;
alter table public.project_assets enable row level security;

-- RLS Policies: agent_templates
drop policy if exists "Read system and own templates" on public.agent_templates;
create policy "Read system and own templates"
  on public.agent_templates
  for select
  to authenticated
  using (is_system = true or auth.uid() = created_by);

drop policy if exists "Anon read system templates" on public.agent_templates;
create policy "Anon read system templates"
  on public.agent_templates
  for select
  to anon
  using (is_system = true);

drop policy if exists "Manage own custom templates" on public.agent_templates;
create policy "Manage own custom templates"
  on public.agent_templates
  for all
  to authenticated
  using (auth.uid() = created_by and is_system = false)
  with check (auth.uid() = created_by and is_system = false);

-- RLS Policies: project_assets
drop policy if exists "Manage own project assets" on public.project_assets;
create policy "Manage own project assets"
  on public.project_assets
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- RLS Policies: agent_workflow_runs
drop policy if exists "Manage own workflow runs" on public.agent_workflow_runs;
create policy "Manage own workflow runs"
  on public.agent_workflow_runs
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- RLS Policies: agent_workflow_steps (scoped via parent run ownership)
drop policy if exists "Manage own workflow steps" on public.agent_workflow_steps;
create policy "Manage own workflow steps"
  on public.agent_workflow_steps
  for all
  to authenticated
  using (
    exists (
      select 1
      from public.agent_workflow_runs r
      where r.id = run_id
        and r.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1
      from public.agent_workflow_runs r
      where r.id = run_id
        and r.user_id = auth.uid()
    )
  );
