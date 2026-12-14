-- Persistent storage metadata & binary/base64 fallback for uploaded media and generated images

create table if not exists public.media_assets (
  id uuid primary key default gen_random_uuid(),
  project_id text references public.chats(id) on delete cascade,
  turn_key text,
  user_id uuid references auth.users(id) on delete set null,
  source text not null check (source in ('upload', 'generated')),
  media_type text not null check (media_type in ('image', 'video', 'audio', 'file')),
  mime_type text not null,
  file_name text,
  size_bytes bigint,
  fal_url text,
  storage_bucket text,
  storage_path text,
  public_url text,
  data_base64 text,
  created_at timestamptz not null default now()
);

create index if not exists media_assets_project_created_idx
  on public.media_assets (project_id, created_at desc);

create index if not exists media_assets_turn_key_idx
  on public.media_assets (turn_key)
  where turn_key is not null;

alter table public.media_assets enable row level security;

drop policy if exists "Manage own media assets" on public.media_assets;
create policy "Manage own media assets"
  on public.media_assets
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
