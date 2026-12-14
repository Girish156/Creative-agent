-- Creative Agent Supabase Schema
-- Run this script in your Supabase Dashboard -> SQL Editor

create table if not exists public.chats (
  id text primary key,
  conversation_id text,
  title text not null default 'Untitled creation',
  image_model text,
  video_model text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists chats_updated_at_idx
  on public.chats (updated_at desc);

create table if not exists public.chat_turns (
  key text primary key,
  chat_id text not null references public.chats (id) on delete cascade,
  position integer not null default 0,
  prompt text not null,
  image_url text,
  attachment jsonb,
  snap jsonb,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists chat_turns_chat_position_idx
  on public.chat_turns (chat_id, position asc);

-- Permissive policies for initial single-workspace use.
-- When adding Supabase Auth later, add a user_id column and restrict to auth.uid() = user_id.
alter table public.chats enable row level security;
alter table public.chat_turns enable row level security;

drop policy if exists "Allow all access to chats" on public.chats;
create policy "Allow all access to chats"
  on public.chats
  for all
  using (true)
  with check (true);

drop policy if exists "Allow all access to chat_turns" on public.chat_turns;
create policy "Allow all access to chat_turns"
  on public.chat_turns
  for all
  using (true)
  with check (true);
