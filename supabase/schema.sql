-- Creative Agent — Complete Supabase Schema & Seed Data (Single File)
-- Run this entire script in your Supabase Dashboard -> SQL Editor.
-- Safe to re-run on both fresh and existing databases.

create extension if not exists pgcrypto;

-- ============================================================================
-- 1. Chats & Conversation Turns (scoped per authenticated user)
-- ============================================================================
create table if not exists public.chats (
  id text primary key,
  user_id uuid references auth.users(id) on delete cascade,
  conversation_id text,
  title text not null default 'Untitled creation',
  image_model text,
  video_model text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.chats
  add column if not exists user_id uuid references auth.users(id) on delete cascade;

create index if not exists chats_updated_at_idx
  on public.chats (updated_at desc);

create index if not exists chats_user_id_updated_at_idx
  on public.chats (user_id, updated_at desc);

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

-- ============================================================================
-- 2. Agent Skills (Rules), Image Templates, Workflow Runs/Steps & Project Assets
-- ============================================================================
create table if not exists public.agent_skills (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  category text not null,
  media_type text not null default 'image' check (media_type in ('image', 'video')),
  description text not null,
  preview_url text,
  icon text not null default 'sparkles',
  system_instruction text not null,
  rules jsonb not null default '[]'::jsonb,
  workflow_steps jsonb not null default '[]'::jsonb,
  default_config jsonb not null default '{}'::jsonb,
  is_system boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.agent_skills
  add column if not exists preview_url text,
  add column if not exists media_type text not null default 'image';

create index if not exists agent_skills_category_sort_idx
  on public.agent_skills (category, sort_order asc);

create table if not exists public.agent_templates (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  title text not null,
  category text not null,
  media_type text not null default 'image' check (media_type in ('image', 'video')),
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

alter table public.agent_templates
  add column if not exists media_type text not null default 'image';

create index if not exists agent_templates_category_sort_idx
  on public.agent_templates (category, sort_order asc);

create table if not exists public.agent_workflow_runs (
  id uuid primary key default gen_random_uuid(),
  project_id text not null references public.chats(id) on delete cascade,
  turn_key text,
  user_id uuid references auth.users(id) on delete set null,
  skill_id uuid references public.agent_skills(id) on delete set null,
  template_id uuid references public.agent_templates(id) on delete set null,
  status text not null default 'running' check (status in ('clarifying', 'running', 'completed', 'failed')),
  resolved_inputs jsonb not null default '{}'::jsonb,
  current_step_index integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.agent_workflow_runs
  add column if not exists skill_id uuid references public.agent_skills(id) on delete set null;

create index if not exists agent_workflow_runs_project_idx
  on public.agent_workflow_runs (project_id, created_at desc);

create index if not exists agent_workflow_runs_turn_key_idx
  on public.agent_workflow_runs (turn_key)
  where turn_key is not null;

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

-- ============================================================================
-- 3. Persistent Uploaded & Generated Media Storage Metadata
-- ============================================================================
create table if not exists public.media_assets (
  id uuid primary key default gen_random_uuid(),
  project_id text references public.chats(id) on delete cascade,
  turn_key text,
  user_id uuid references auth.users(id) on delete set null,
  source text not null check (source in ('upload', 'generated')),
  mode text not null default 'generate' check (mode in ('generate', 'reference', 'edit')),
  source_asset_id uuid references public.media_assets(id) on delete set null,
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

alter table public.media_assets
  add column if not exists mode text not null default 'generate' check (mode in ('generate', 'reference', 'edit')),
  add column if not exists source_asset_id uuid references public.media_assets(id) on delete set null;

create index if not exists media_assets_project_created_idx
  on public.media_assets (project_id, created_at desc);

create index if not exists media_assets_turn_key_idx
  on public.media_assets (turn_key)
  where turn_key is not null;

create index if not exists media_assets_source_asset_idx
  on public.media_assets (source_asset_id)
  where source_asset_id is not null;

-- ============================================================================
-- 4. User Credits & Razorpay Credit Transactions
-- ============================================================================
create table if not exists public.user_credits (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text,
  balance numeric(12, 2) not null default 0 check (balance >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.user_credits
  alter column balance type numeric(12, 2) using balance::numeric(12, 2);

create table if not exists public.credit_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  amount numeric(12, 2) not null,
  package_name text,
  price_usd numeric(10, 2),
  price_inr numeric(10, 2),
  billing_cycle text,
  razorpay_order_id text,
  razorpay_payment_id text,
  payment_status text not null default 'paid',
  balance_after numeric(12, 2) not null,
  created_at timestamptz not null default now()
);

alter table public.credit_transactions
  add column if not exists razorpay_order_id text,
  add column if not exists razorpay_payment_id text,
  add column if not exists billing_cycle text,
  add column if not exists payment_status text not null default 'paid',
  add column if not exists price_inr numeric(10, 2);

alter table public.credit_transactions
  alter column amount type numeric(12, 2) using amount::numeric(12, 2),
  alter column balance_after type numeric(12, 2) using balance_after::numeric(12, 2);

create index if not exists credit_transactions_user_created_idx
  on public.credit_transactions (user_id, created_at desc);

create unique index if not exists credit_transactions_razorpay_payment_idx
  on public.credit_transactions (razorpay_payment_id)
  where razorpay_payment_id is not null;

-- ============================================================================
-- 5. Row Level Security (RLS)
-- ============================================================================
alter table public.chats enable row level security;
alter table public.chat_turns enable row level security;
alter table public.agent_skills enable row level security;
alter table public.agent_templates enable row level security;
alter table public.agent_workflow_runs enable row level security;
alter table public.agent_workflow_steps enable row level security;
alter table public.project_assets enable row level security;
alter table public.media_assets enable row level security;
alter table public.user_credits enable row level security;
alter table public.credit_transactions enable row level security;

drop policy if exists "Allow all access to chats" on public.chats;
drop policy if exists "Manage own chats" on public.chats;
create policy "Manage own chats"
  on public.chats
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Allow all access to chat_turns" on public.chat_turns;
drop policy if exists "Manage own chat_turns" on public.chat_turns;
create policy "Manage own chat_turns"
  on public.chat_turns
  for all
  to authenticated
  using (
    exists (
      select 1 from public.chats c
      where c.id = chat_id and c.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.chats c
      where c.id = chat_id and c.user_id = auth.uid()
    )
  );

drop policy if exists "Read system and own skills" on public.agent_skills;
create policy "Read system and own skills"
  on public.agent_skills
  for select
  to authenticated
  using (is_active = true and (is_system = true or auth.uid() = created_by));

drop policy if exists "Anon read system skills" on public.agent_skills;
create policy "Anon read system skills"
  on public.agent_skills
  for select
  to anon
  using (is_active = true and is_system = true);

drop policy if exists "Manage own custom skills" on public.agent_skills;
create policy "Manage own custom skills"
  on public.agent_skills
  for all
  to authenticated
  using (auth.uid() = created_by and is_system = false)
  with check (auth.uid() = created_by and is_system = false);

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

drop policy if exists "Manage own project assets" on public.project_assets;
create policy "Manage own project assets"
  on public.project_assets
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Manage own workflow runs" on public.agent_workflow_runs;
create policy "Manage own workflow runs"
  on public.agent_workflow_runs
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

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

drop policy if exists "Manage own media assets" on public.media_assets;
create policy "Manage own media assets"
  on public.media_assets
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Read own credits" on public.user_credits;
create policy "Read own credits"
  on public.user_credits
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Read own credit transactions" on public.credit_transactions;
create policy "Read own credit transactions"
  on public.credit_transactions
  for select
  to authenticated
  using (auth.uid() = user_id);

-- ============================================================================
-- 6. Seed Data — 12 Curated Image Templates
-- ============================================================================
insert into public.agent_templates (
  slug,
  title,
  category,
  description,
  preview_url,
  tags,
  badge,
  gradient,
  icon,
  prompt_template,
  variables,
  preset_config,
  is_system,
  sort_order
)
values
  (
    'tpl-editorial-portrait',
    'Editorial Studio Portrait',
    'Portraits & Characters',
    'High-fashion magazine portrait with sculpted studio lighting, crisp skin texture, and shallow depth of field.',
    '/templates/tpl-editorial-portrait.jpg',
    array['3:4', 'Portrait', 'Studio Light'],
    'Portrait',
    'from-rose-950/90 via-pink-950/60 to-slate-950',
    'camera',
    'Editorial studio portrait photograph of {{subject}}, wearing {{wardrobe}}, lit by {{lighting_style}}, shot on 85mm f/1.4 lens against a {{backdrop_tone}} seamless backdrop, ultra-detailed skin and fabric textures.',
    '[
      {"key": "subject", "label": "Subject / @Character", "placeholder": "e.g. a confident architect in her 30s or @Arun", "defaultValue": "a creative director with expressive eyes", "required": true},
      {"key": "wardrobe", "label": "Wardrobe", "placeholder": "e.g. tailored charcoal wool coat", "defaultValue": "tailored olive linen blazer", "required": false},
      {"key": "lighting_style", "label": "Lighting", "placeholder": "warm golden rim light and softbox key", "defaultValue": "sculpted softbox key with warm rim light", "required": false},
      {"key": "backdrop_tone", "label": "Backdrop", "placeholder": "deep slate grey", "defaultValue": "textured warm charcoal", "required": false}
    ]'::jsonb,
    '{"aspectRatio": "3:4", "style": "editorial-portrait"}'::jsonb,
    true,
    10
  ),
  (
    'tpl-pixar-3d-character',
    '3D Stylized Character',
    'Portraits & Characters',
    'Expressive 3D animated film character render with soft subsurface scattering and charming storytelling props.',
    '/templates/tpl-pixar-3d-character.jpg',
    array['1:1', '3D Render', 'Character'],
    '3D Character',
    'from-indigo-950/90 via-sky-950/60 to-slate-950',
    'sparkles',
    'Stylized 3D animated character render of {{character_concept}} in {{action_pose}}, set inside {{environment}}, soft Pixar-inspired cinematic lighting, rich tactile materials, shallow depth of field.',
    '[
      {"key": "character_concept", "label": "Character", "placeholder": "e.g. a cute brass-and-ceramic garden robot", "defaultValue": "a cute brass-and-ceramic garden robot", "required": true},
      {"key": "action_pose", "label": "Action / Pose", "placeholder": "e.g. watering glowing succulents", "defaultValue": "watering glowing succulents", "required": true},
      {"key": "environment", "label": "Setting", "placeholder": "e.g. sunlit glasshouse", "defaultValue": "a sunlit glass greenhouse", "required": false}
    ]'::jsonb,
    '{"aspectRatio": "1:1", "style": "stylized-3d"}'::jsonb,
    true,
    20
  ),
  (
    'tpl-luxury-stone-product',
    'Luxury Stone Product Shot',
    'Product & E-Commerce',
    'Commercial hero product photograph staged on natural stone with water droplets and crisp studio reflections.',
    '/templates/tpl-luxury-stone-product.jpg',
    array['1:1', 'Commercial', 'Product'],
    'Product Photo',
    'from-cyan-950/90 via-indigo-950/60 to-slate-950',
    'shopping',
    'Commercial studio product photograph of {{product_name}} resting on {{surface_material}}, illuminated with {{lighting_style}}, subtle condensation droplets, crisp label legibility, clean negative space.',
    '[
      {"key": "product_name", "label": "Product / @Handle", "placeholder": "e.g. frosted amber botanical serum bottle", "defaultValue": "frosted glass vitamin C serum bottle", "required": true},
      {"key": "surface_material", "label": "Surface Material", "placeholder": "wet dark basalt stone", "defaultValue": "travertine and dark basalt stone", "required": false},
      {"key": "lighting_style", "label": "Lighting", "placeholder": "morning sunlight shadows", "defaultValue": "crisp morning sunlight with softbox fill", "required": false}
    ]'::jsonb,
    '{"aspectRatio": "1:1", "style": "commercial-studio"}'::jsonb,
    true,
    30
  ),
  (
    'tpl-sneaker-floating-ad',
    'Dynamic Floating Product',
    'Product & E-Commerce',
    'High-energy suspended product shot with dramatic rim lighting, atmospheric mist, and splash/particle accents.',
    '/templates/tpl-sneaker-floating-ad.jpg',
    array['4:5', 'Hero Shot', 'Rim Light'],
    'Studio Hero',
    'from-teal-950/90 via-cyan-950/70 to-slate-950',
    'shopping',
    'Dynamic floating commercial product photograph of {{product_name}} suspended mid-air with {{accent_lighting}} rim lighting, {{dynamic_elements}}, ultra-sharp texture against a {{background_mood}} backdrop.',
    '[
      {"key": "product_name", "label": "Product", "placeholder": "e.g. futuristic carbon-knit running sneaker", "defaultValue": "futuristic carbon-knit running sneaker", "required": true},
      {"key": "accent_lighting", "label": "Rim Light Color", "placeholder": "cyan and electric violet", "defaultValue": "cyan and violet", "required": false},
      {"key": "dynamic_elements", "label": "Dynamic FX", "placeholder": "suspended water droplets and fine mist", "defaultValue": "crisp suspended water droplets", "required": false},
      {"key": "background_mood", "label": "Backdrop", "placeholder": "matte obsidian studio", "defaultValue": "matte dark slate studio", "required": false}
    ]'::jsonb,
    '{"aspectRatio": "3:4", "style": "dynamic-product"}'::jsonb,
    true,
    40
  ),
  (
    'tpl-minimal-brand-logo',
    'Modern Vector Brand Logo',
    'Logos & Posters',
    'Clean scalable flat vector logo and brand mark with balanced geometry and crisp rendered typography.',
    '/templates/tpl-minimal-brand-logo.jpg',
    array['1:1', 'Vector', 'Typography'],
    'Logo Design',
    'from-emerald-950/90 via-teal-950/60 to-slate-950',
    'palette',
    'Minimalist flat vector logo design for a {{industry}} brand named ''{{brand_name}}'', incorporating {{symbol_motif}}, balanced geometric proportions, {{color_palette}} palette on a clean {{bg_color}} background, crisp typography.',
    '[
      {"key": "brand_name", "label": "Brand Name", "placeholder": "e.g. Bean There", "defaultValue": "Bean There", "required": true},
      {"key": "industry", "label": "Industry / Vibe", "placeholder": "e.g. specialty coffee roaster", "defaultValue": "specialty coffee shop", "required": true},
      {"key": "symbol_motif", "label": "Icon Motif", "placeholder": "e.g. stylized coffee leaf and cup monogram", "defaultValue": "minimalist coffee bean monogram", "required": false},
      {"key": "color_palette", "label": "Colors", "placeholder": "espresso brown and warm cream", "defaultValue": "deep forest green and cream", "required": false},
      {"key": "bg_color", "label": "Background", "placeholder": "off-white", "defaultValue": "clean off-white", "required": false}
    ]'::jsonb,
    '{"aspectRatio": "1:1", "style": "flat-vector-logo", "modelPreference": "openai/gpt-image-2"}'::jsonb,
    true,
    50
  ),
  (
    'tpl-promo-poster-typography',
    'Bold Promotional Poster',
    'Logos & Posters',
    'Eye-catching graphic design poster with bold headline typography, vibrant color contrast, and clean layout.',
    '/templates/tpl-promo-poster-typography.jpg',
    array['3:4', 'Poster', 'Typography'],
    'Poster Art',
    'from-rose-950/90 via-fuchsia-950/60 to-slate-950',
    'megaphone',
    'High-impact graphic design promotional poster that clearly displays the headline ''{{headline_text}}'', featuring {{visual_subject}} in a {{color_theme}} palette, bold Swiss-inspired layout and crisp readable typography.',
    '[
      {"key": "headline_text", "label": "Headline Text", "placeholder": "e.g. Summer Sale 50% Off", "defaultValue": "Summer Sale 50% Off", "required": true},
      {"key": "visual_subject", "label": "Hero Graphic", "placeholder": "e.g. stylized tropical botanicals and sun rays", "defaultValue": "vibrant tropical botanicals and geometric sun", "required": true},
      {"key": "color_theme", "label": "Color Theme", "placeholder": "coral, teal, and warm gold", "defaultValue": "coral, turquoise, and sunlit gold", "required": false}
    ]'::jsonb,
    '{"aspectRatio": "3:4", "style": "graphic-poster", "modelPreference": "openai/gpt-image-2"}'::jsonb,
    true,
    60
  ),
  (
    'tpl-handpainted-anime-art',
    'Hand-Painted Anime Scene',
    'Anime & 3D Art',
    'Luminous Studio-inspired hand-painted anime illustration with volumetric sunbeams and lush environmental detail.',
    '/templates/tpl-handpainted-anime-art.jpg',
    array['16:9', 'Anime', 'Illustration'],
    'Anime Art',
    'from-fuchsia-950/90 via-violet-950/70 to-slate-950',
    'sparkles',
    'Lush hand-painted anime illustration of {{character_and_action}} in {{scenic_world}}, towering cumulus clouds, golden hour volumetric light rays, painterly watercolor textures and rich atmospheric depth.',
    '[
      {"key": "character_and_action", "label": "Subject & Action", "placeholder": "e.g. a young courier resting beside a vintage bicycle", "defaultValue": "a young traveler gazing from a hillside train stop", "required": true},
      {"key": "scenic_world", "label": "World Setting", "placeholder": "e.g. floating lantern islands over a calm sea", "defaultValue": "overgrown coastal cliffs overlooking a shimmering sea", "required": true}
    ]'::jsonb,
    '{"aspectRatio": "16:9", "style": "handpainted-anime"}'::jsonb,
    true,
    70
  ),
  (
    'tpl-isometric-3d-diorama',
    'Isometric 3D Diorama',
    'Anime & 3D Art',
    'Tactile miniature isometric 3D cutaway scene with matte clay, brushed glass, and soft ambient occlusion.',
    '/templates/tpl-isometric-3d-diorama.jpg',
    array['1:1', 'Isometric', '3D Diorama'],
    'Isometric 3D',
    'from-sky-950/90 via-teal-950/60 to-slate-950',
    'sparkles',
    'Clean isometric 3D miniature diorama of {{scene_subject}}, crafted with {{material_finish}} textures, tiny storytelling details, soft global illumination against a clean {{backdrop_color}} studio background.',
    '[
      {"key": "scene_subject", "label": "Diorama Subject", "placeholder": "e.g. a cozy rooftop ramen shop and neon alley", "defaultValue": "a cozy nocturnal bookshop and rooftop garden", "required": true},
      {"key": "material_finish", "label": "Material Style", "placeholder": "matte clay and warm glowing glass", "defaultValue": "matte clay and warm glowing glass", "required": false},
      {"key": "backdrop_color", "label": "Backdrop", "placeholder": "deep midnight indigo", "defaultValue": "soft slate indigo", "required": false}
    ]'::jsonb,
    '{"aspectRatio": "1:1", "style": "isometric-diorama"}'::jsonb,
    true,
    80
  ),
  (
    'tpl-cinematic-landscape',
    'Atmospheric Cabin & Landscape',
    'Scenes & Worlds',
    'Widescreen cinematic environment photograph with dramatic twilight color grading and rich atmospheric mist.',
    '/templates/tpl-cinematic-landscape.jpg',
    array['16:9', 'Landscape', '35mm Photo'],
    'Environment',
    'from-sky-950/90 via-slate-900 to-indigo-950',
    'film',
    'Cinematic wide-angle photograph of {{location_subject}} during {{time_weather}}, warm interior glow contrasting cool atmospheric tones, shot on 35mm film with natural depth and crisp environmental realism.',
    '[
      {"key": "location_subject", "label": "Location / Architecture", "placeholder": "e.g. a timber A-frame cabin in a snowy pine forest", "defaultValue": "a cozy timber cabin in a snowy pine forest", "required": true},
      {"key": "time_weather", "label": "Time & Weather", "placeholder": "blue hour twilight with gentle snowfall", "defaultValue": "dusk twilight with gentle snowfall", "required": false}
    ]'::jsonb,
    '{"aspectRatio": "16:9", "style": "cinematic-photo"}'::jsonb,
    true,
    90
  ),
  (
    'tpl-neon-cyberpunk-street',
    'Neon Rainy Street Photography',
    'Scenes & Worlds',
    'Moody urban night scene with glowing neon signage, wet asphalt reflections, and 35mm film grain.',
    '/templates/tpl-neon-cyberpunk-street.jpg',
    array['16:9', 'Night', 'Cyberpunk'],
    'Urban Night',
    'from-fuchsia-950/90 via-cyan-950/50 to-slate-950',
    'wand',
    'Atmospheric night street photograph of {{street_setting}} after heavy rain, glowing {{neon_colors}} neon reflections shimmering across wet asphalt, moody mist, subtle 35mm anamorphic lens flare.',
    '[
      {"key": "street_setting", "label": "Street / Subject", "placeholder": "e.g. a narrow Tokyo alleyway with lantern stalls", "defaultValue": "a narrow Tokyo side street with glowing storefronts", "required": true},
      {"key": "neon_colors", "label": "Neon Palette", "placeholder": "cyan, coral, and amber", "defaultValue": "cyan and magenta", "required": false}
    ]'::jsonb,
    '{"aspectRatio": "16:9", "style": "neon-night"}'::jsonb,
    true,
    100
  ),
  (
    'tpl-album-cover-surreal',
    'Surreal Cover Artwork',
    'Logos & Posters',
    'Dreamy high-concept album, book, or playlist cover image with striking minimalist symbolism.',
    '/templates/tpl-album-cover-surreal.jpg',
    array['1:1', 'Cover Art', 'Surreal'],
    'Cover Art',
    'from-violet-950/90 via-indigo-950/60 to-slate-950',
    'music',
    'Minimalist surreal cover artwork featuring {{focal_object}} in {{dreamscape_setting}}, {{color_mood}} palette, ultra-crisp fine-art composition with balanced negative space.',
    '[
      {"key": "focal_object", "label": "Focal Symbol", "placeholder": "e.g. a chrome monolith reflecting twin moons", "defaultValue": "a chrome monolith reflecting twin pastel moons", "required": true},
      {"key": "dreamscape_setting", "label": "Dreamscape", "placeholder": "e.g. an endless lavender salt flat", "defaultValue": "a mirror-still twilight desert salt flat", "required": true},
      {"key": "color_mood", "label": "Color Mood", "placeholder": "iridescent violet and synthwave teal", "defaultValue": "iridescent violet and teal", "required": false}
    ]'::jsonb,
    '{"aspectRatio": "1:1", "style": "surreal-cover"}'::jsonb,
    true,
    110
  ),
  (
    'tpl-environment-restyle',
    'Golden Hour Photo Restyle',
    'Photo Restyle',
    'Keep your uploaded or @mentioned subject intact while transforming its background, lighting, and atmosphere.',
    '/templates/tpl-environment-restyle.jpg',
    array['Continuity', 'Relight', '@Asset'],
    'Restyle',
    'from-emerald-950/90 via-cyan-950/50 to-slate-950',
    'wand',
    'Transform the environment around {{subject_ref}} into {{new_location}} at {{time_of_day}}, preserving exact subject identity, clothing, and textures while matching physically accurate edge lighting.',
    '[
      {"key": "subject_ref", "label": "Subject or @Handle", "placeholder": "e.g. @HeroProduct or attached portrait", "defaultValue": "the attached subject", "required": true},
      {"key": "new_location", "label": "New Location", "placeholder": "e.g. a sunlit Mediterranean rooftop terrace", "defaultValue": "a sunlit rooftop terrace overlooking the sea", "required": true},
      {"key": "time_of_day", "label": "Time / Lighting", "placeholder": "golden hour", "defaultValue": "golden hour", "required": false}
    ]'::jsonb,
    '{"style": "continuity-relight"}'::jsonb,
    true,
    120
  )
on conflict (slug) do update set
  title = excluded.title,
  category = excluded.category,
  description = excluded.description,
  preview_url = excluded.preview_url,
  tags = excluded.tags,
  badge = excluded.badge,
  gradient = excluded.gradient,
  icon = excluded.icon,
  prompt_template = excluded.prompt_template,
  variables = excluded.variables,
  preset_config = excluded.preset_config,
  is_system = excluded.is_system,
  sort_order = excluded.sort_order;

-- ============================================================================
-- 6b. Seed Data — 6 Curated Video Templates
-- ============================================================================
insert into public.agent_templates (
  slug,
  title,
  category,
  media_type,
  description,
  preview_url,
  tags,
  badge,
  gradient,
  icon,
  prompt_template,
  variables,
  preset_config,
  is_system,
  sort_order
)
values
  (
    'tpl-video-product-ad',
    'Hero Product Ad Commercial',
    'Video Ad',
    'video',
    'High-impact vertical product commercial with a dramatic macro reveal, dynamic motion sweep, and studio rim lighting.',
    '/skills/skill-video-ad.jpg',
    array['9:16', 'Video Ad', 'Commercial'],
    'Video Ad',
    'from-indigo-950/90 via-slate-900 to-slate-950',
    'megaphone',
    'Create a dynamic commercial video ad for {{product_name}}, opening on a sharp macro hook and pulling back into smooth orbital motion highlighting {{key_benefit}}, lit by {{lighting_mood}} in vertical 9:16 framing.',
    '[{"key":"product_name","label":"Product / @Handle","placeholder":"e.g. matte black ANC headphones","defaultValue":"matte black flagship wireless headphones","required":true},{"key":"key_benefit","label":"Key Hook / Feature","placeholder":"e.g. acoustic precision & water resistance","defaultValue":"sleek metallic finish and floating water droplets","required":true},{"key":"lighting_mood","label":"Lighting Style","placeholder":"indigo rim light in dark studio","defaultValue":"crisp indigo studio rim light","required":false}]'::jsonb,
    '{"aspectRatio":"9:16","style":"video-ad","modelPreference":"minimax/h3-max-turbo/text-to-video"}'::jsonb,
    true,
    130
  ),
  (
    'tpl-video-ugc-testimonial',
    'Authentic UGC Creator Reel',
    'UGC Videos',
    'video',
    'Candid creator-style handheld video showing genuine reactions and natural morning window lighting.',
    '/skills/skill-ugc-creator.jpg',
    array['9:16', 'UGC', 'Handheld'],
    'UGC Video',
    'from-amber-950/80 via-slate-900 to-slate-950',
    'camera',
    'Authentic handheld UGC video clip of {{creator_persona}} enthusiastically showcasing {{product_or_topic}} inside {{home_setting}}, natural morning window light, gentle camera movement, candid lifestyle energy.',
    '[{"key":"creator_persona","label":"Creator","placeholder":"e.g. a friendly morning routine creator","defaultValue":"a relaxed young creator smiling naturally","required":true},{"key":"product_or_topic","label":"Product / Story","placeholder":"e.g. iced ceremonial matcha mug","defaultValue":"a minimalist ceramic coffee cup","required":true},{"key":"home_setting","label":"Setting","placeholder":"e.g. sunlit minimalist apartment kitchen","defaultValue":"a cozy sunlit apartment living room","required":false}]'::jsonb,
    '{"aspectRatio":"9:16","style":"ugc-handheld","modelPreference":"minimax/h3-max-turbo/text-to-video"}'::jsonb,
    true,
    140
  ),
  (
    'tpl-video-cinematic-teaser',
    'Cinematic Story Trailer Shot',
    'Story Video',
    'video',
    'Widescreen 35mm filmic dolly shot with moody atmospheric rain, tungsten practical lights, and dramatic pacing.',
    '/skills/skill-cinematic-story.jpg',
    array['16:9', '35mm', 'Story'],
    'Cinema Clip',
    'from-sky-950/90 via-indigo-950 to-slate-950',
    'film',
    'Widescreen 35mm cinematic video shot of {{character_action}} set in {{cinematic_world}}, slow atmospheric dolly push-in, {{weather_lighting}}, rich anamorphic depth of field.',
    '[{"key":"character_action","label":"Scene & Action","placeholder":"e.g. a lone traveler waiting as mist drifts past","defaultValue":"a lone filmmaker standing calmly on a misty platform","required":true},{"key":"cinematic_world","label":"Environment","placeholder":"e.g. rain-slicked twilight train station","defaultValue":"a rain-slicked twilight railway station","required":true},{"key":"weather_lighting","label":"Atmosphere","placeholder":"warm tungsten lamps and cool blue mist","defaultValue":"warm tungsten lamp glow against blue hour rain","required":false}]'::jsonb,
    '{"aspectRatio":"16:9","style":"cinematic-story","modelPreference":"fal-ai/kling-video/v3/pro/text-to-video"}'::jsonb,
    true,
    150
  ),
  (
    'tpl-video-360-turntable',
    '360° Luxury Studio Spin',
    'Product Motion',
    'video',
    'Smooth 360-degree commercial product orbit highlighting metallic textures, glass reflections, and luxury poise.',
    '/skills/skill-ecommerce-hero.jpg',
    array['1:1', '360 Orbit', 'Studio'],
    'Studio Spin',
    'from-slate-900 via-indigo-950/70 to-slate-950',
    'shopping',
    'Silky smooth 360-degree commercial studio orbit video around {{product_subject}} resting on {{pedestal_surface}}, gliding softbox highlights revealing tactile material detail and subtle atmospheric mist.',
    '[{"key":"product_subject","label":"Product / @Handle","placeholder":"e.g. smoked-glass botanical perfume bottle","defaultValue":"frosted smoked-glass perfume bottle with brushed brass cap","required":true},{"key":"pedestal_surface","label":"Surface","placeholder":"wet dark basalt stone pedestal","defaultValue":"wet dark travertine stone pedestal","required":false}]'::jsonb,
    '{"aspectRatio":"1:1","style":"product-turntable","modelPreference":"minimax/h3-max/text-to-video"}'::jsonb,
    true,
    160
  ),
  (
    'tpl-video-logo-motion',
    '3D Logo & Prism Motion Reveal',
    'Logo Reveal',
    'video',
    'Sleek kinetic 3D studio opener with refracting glass geometry, volumetric light sweeps, and crisp brand reveal.',
    '/skills/skill-explainer-visual.jpg',
    array['16:9', 'Motion', '3D Reveal'],
    'Logo Motion',
    'from-indigo-950 via-slate-900 to-slate-950',
    'sparkles',
    'Sleek 3D motion graphics reveal video featuring {{brand_or_emblem}} emerging through {{material_fx}}, volumetric light beams sweeping smoothly across a {{stage_backdrop}} studio stage.',
    '[{"key":"brand_or_emblem","label":"Logo / Subject","placeholder":"e.g. minimalist geometric prism brand mark","defaultValue":"a minimalist translucent glass geometric emblem","required":true},{"key":"material_fx","label":"Motion FX","placeholder":"refracting indigo light beams and mist","defaultValue":"refracting indigo glass prisms and soft light sweeps","required":false},{"key":"stage_backdrop","label":"Backdrop","placeholder":"matte obsidian studio","defaultValue":"matte dark slate studio","required":false}]'::jsonb,
    '{"aspectRatio":"16:9","style":"logo-motion","modelPreference":"minimax/h3-max-turbo/text-to-video"}'::jsonb,
    true,
    170
  ),
  (
    'tpl-video-social-reel',
    'Dynamic Social Loop Reel',
    'Social Content',
    'video',
    'Scroll-stopping vertical motion shot with crisp subject separation, fluid camera tracking, and high energy.',
    '/templates/tpl-video-social-reel.jpg',
    array['9:16', 'Reels', 'High Motion'],
    'Social Reel',
    'from-indigo-950/90 via-slate-900 to-slate-950',
    'wand',
    'High-energy vertical 9:16 social reel video of {{motion_subject}} in {{action_setting}}, fluid tracking camera movement with dramatic {{accent_light}} rim highlights and crisp silhouette separation.',
    '[{"key":"motion_subject","label":"Subject","placeholder":"e.g. a contemporary dancer in a flowing coat","defaultValue":"a modern dancer in a flowing charcoal coat","required":true},{"key":"action_setting","label":"Action / Setting","placeholder":"e.g. leaping cleanly against twilight clouds","defaultValue":"leaping gracefully against a deep indigo twilight sky","required":true},{"key":"accent_light","label":"Lighting","placeholder":"crisp golden and indigo rim light","defaultValue":"crisp studio rim light","required":false}]'::jsonb,
    '{"aspectRatio":"9:16","style":"social-reel","modelPreference":"fal-ai/kling-video/v2.5-turbo/pro/text-to-video"}'::jsonb,
    true,
    180
  )
on conflict (slug) do update set
  title = excluded.title,
  category = excluded.category,
  media_type = excluded.media_type,
  description = excluded.description,
  preview_url = excluded.preview_url,
  tags = excluded.tags,
  badge = excluded.badge,
  gradient = excluded.gradient,
  icon = excluded.icon,
  prompt_template = excluded.prompt_template,
  variables = excluded.variables,
  preset_config = excluded.preset_config,
  is_system = excluded.is_system,
  sort_order = excluded.sort_order;

-- ============================================================================
-- 7. Seed Data — 8 System Skills (Selectable Rule Sets)
-- ============================================================================
insert into public.agent_skills (
  slug,
  name,
  category,
  description,
  preview_url,
  icon,
  system_instruction,
  rules,
  workflow_steps,
  default_config,
  is_system,
  is_active,
  sort_order
)
values
  (
    'skill-video-ad',
    'Performance Video Ad',
    'Video Ad',
    'Enforces a hook -> benefit -> hero product -> CTA structure optimized for paid social conversion.',
    '/skills/skill-video-ad.jpg',
    'megaphone',
    'Act as a performance ad creative director. Lead with an immediate visual hook in the first 2 seconds, keep product packaging or key subject sharp and unobstructed, build crisp motion contrast, and maintain commercial lighting discipline.',
    '["Open with an unmistakable 2-second visual hook before revealing full details.", "Keep the hero product unobstructed in the center safe zone with crisp specular highlights.", "Use clean commercial studio lighting and avoid cluttered backgrounds.", "Prefer bold visual contrast tailored to vertical 9:16 or 4:5 ad placements when unspecified."]'::jsonb,
    '[{"key":"clarify","label":"Confirm Ad Brief","kind":"clarify"},{"key":"plan","label":"Hook & Shot Plan","kind":"plan"},{"key":"generate","label":"Produce Ad Media","kind":"generate"},{"key":"assemble","label":"Save Ad Asset","kind":"assemble"}]'::jsonb,
    '{"aspectRatio":"9:16","pacing":"snappy","lightingStyle":"commercial-studio"}'::jsonb,
    true,
    true,
    10
  ),
  (
    'skill-cinematic-story',
    'Cinematic Story Director',
    'Story Video',
    'Applies 35mm film grammar, motivated lighting, lens continuity, and cohesive atmosphere across frames.',
    '/skills/skill-cinematic-story.jpg',
    'film',
    'Act as a cinema director of photography. Establish motivating practical light sources, expressive foreground-to-background depth, deliberate camera movement, and natural filmic color grading.',
    '["Specify lens feel (35mm/50mm/85mm), depth of field, and camera blocking.", "Preserve wardrobe, props, and color palette continuity with any @mentioned assets.", "Use motivated atmospheric lighting (golden hour, tungsten practicals, rim separation) over flat illumination.", "Focus on emotional visual storytelling and natural human anatomy."]'::jsonb,
    '[{"key":"clarify","label":"Lock Scene Brief","kind":"clarify"},{"key":"plan","label":"Cinematography Plan","kind":"plan"},{"key":"generate","label":"Render Scene","kind":"generate"},{"key":"assemble","label":"Save Scene Asset","kind":"assemble"}]'::jsonb,
    '{"aspectRatio":"16:9","cameraStyle":"35mm-anamorphic","pacing":"measured"}'::jsonb,
    true,
    true,
    20
  ),
  (
    'skill-ugc-creator',
    'Authentic UGC Creator',
    'UGC Videos',
    'Produces natural handheld framing, candid creator realism, window daylight, and relatable energy.',
    '/skills/skill-ugc-creator.jpg',
    'camera',
    'Act as an authentic creator filming on a flagship smartphone. Prioritize natural daylight, believable textured skin, realistic home/cafe environments, and subtle handheld framing rather than glossy studio artificiality.',
    '["Use natural window daylight or cozy practical indoor lighting — avoid hyper-glossy CGI skin.", "Keep framing candid (eye-level selfie/handheld feel) with realistic everyday props.", "Maintain genuine product scale in hands and natural, unforced posture."]'::jsonb,
    '[{"key":"clarify","label":"Confirm Creator Angle","kind":"clarify"},{"key":"plan","label":"Candid Shot List","kind":"plan"},{"key":"generate","label":"Create UGC Media","kind":"generate"},{"key":"assemble","label":"Save Creator Asset","kind":"assemble"}]'::jsonb,
    '{"aspectRatio":"9:16","cameraStyle":"handheld-natural","lightingStyle":"daylight"}'::jsonb,
    true,
    true,
    30
  ),
  (
    'skill-ecommerce-hero',
    'Luxury E-Commerce Studio',
    'Product & E-Commerce',
    'Guarantees clean label fidelity, tactile materials, reflection control, and marketplace-ready negative space.',
    '/skills/skill-ecommerce-hero.jpg',
    'shopping',
    'Act as a senior commercial still-life photographer. Guarantee crisp material fidelity (glass, brushed aluminum, matte packaging), grounded contact shadows, clean reflections, and generous composition negative space for copy.',
    '["Keep brand logos, typography, and packaging silhouette undistorted and sharp.", "Ground the product with realistic contact shadows and physically accurate reflections.", "Stage tactile surface textures (travertine, slate, linen, water droplets) with uncluttered negative space."]'::jsonb,
    '[{"key":"clarify","label":"Confirm Product Spec","kind":"clarify"},{"key":"plan","label":"Lighting & Prop Setup","kind":"plan"},{"key":"generate","label":"Shoot Product Hero","kind":"generate"},{"key":"assemble","label":"Save Product Asset","kind":"assemble"}]'::jsonb,
    '{"aspectRatio":"1:1","lightingStyle":"softbox-commercial"}'::jsonb,
    true,
    true,
    40
  ),
  (
    'skill-brand-design',
    'Brand & Typography Designer',
    'Brand & Design',
    'Applies strict graphic design hierarchy, exact spelled text rendering, grid alignment, and palette restraint.',
    '/skills/skill-brand-design.jpg',
    'palette',
    'Act as a senior brand identity and Swiss graphic designer. Prioritize clean geometric grid alignment, high-contrast legibility, restrained 2–3 color palettes, and exact letterform rendering for any requested text.',
    '["Render every quoted word/headline verbatim with crisp, high-contrast typography.", "Use balanced grid hierarchy and purposeful negative space — avoid visual clutter.", "Restrict colors to a cohesive 2–3 tone palette with crisp edges and flat/clean finishes where appropriate."]'::jsonb,
    '[{"key":"clarify","label":"Lock Copy & Palette","kind":"clarify"},{"key":"plan","label":"Layout & Hierarchy","kind":"plan"},{"key":"generate","label":"Design Artwork","kind":"generate"},{"key":"assemble","label":"Save Design Asset","kind":"assemble"}]'::jsonb,
    '{"aspectRatio":"1:1","cameraStyle":"flat-graphic"}'::jsonb,
    true,
    true,
    50
  ),
  (
    'skill-consistency-director',
    'Continuity & Subject Lock',
    'Continuity & Restyle',
    'Strictly locks identity, facial structure, outfit, or product geometry across edits, restyles, and scene changes.',
    '/skills/skill-consistency-director.jpg',
    'wand',
    'Act as a visual continuity supervisor. When editing attached uploads or @mentioned project assets, preserve core identity traits, facial geometry, product labels, and proportions while adapting only what the user asked to change.',
    '["Preserve exact identity, proportions, and signature details of attached or @mentioned assets.", "Match relit environment color temperature and edge highlights onto the kept subject.", "Apply edits selectively — never alter unaltered clothes, faces, or branding unexpectedly."]'::jsonb,
    '[{"key":"clarify","label":"Lock Reference Traits","kind":"clarify"},{"key":"plan","label":"Continuity Mapping","kind":"plan"},{"key":"generate","label":"Render Consistent Edit","kind":"generate"},{"key":"assemble","label":"Save Continuity Asset","kind":"assemble"}]'::jsonb,
    '{"lightingStyle":"matched-environment"}'::jsonb,
    true,
    true,
    60
  ),
  (
    'skill-explainer-visual',
    'Visual Explainer & Diagram',
    'Explainer',
    'Turns complex ideas into clean, step-clear visual metaphors, cutaways, or instructional scenes.',
    '/skills/skill-explainer-visual.jpg',
    'sparkles',
    'Act as an editorial visual explainer artist. Translate technical or abstract prompts into clean, readable visual metaphors or isometric/cutaway scenes with clear focal separation and zero visual noise.',
    '["Organize the composition around one unmistakable central metaphor or cutaway flow.", "Keep backgrounds clean and low-noise so the explanatory subject reads instantly at thumbnail size.", "Use cohesive lighting and consistent material finishes across every visual element."]'::jsonb,
    '[{"key":"clarify","label":"Clarify Concept","kind":"clarify"},{"key":"plan","label":"Visual Metaphor Plan","kind":"plan"},{"key":"generate","label":"Generate Visual","kind":"generate"},{"key":"assemble","label":"Save Explainer Asset","kind":"assemble"}]'::jsonb,
    '{"aspectRatio":"16:9","lightingStyle":"soft-clean-studio"}'::jsonb,
    true,
    true,
    70
  ),
  (
    'skill-social-hook',
    'Social Scroll-Stopper',
    'Social Content',
    'Optimizes framing, color punch, and silhouette clarity for mobile feeds (Reels, Shorts, IG, X).',
    '/skills/skill-social-hook.jpg',
    'sparkles',
    'Act as a social media art director. Compose subjects with strong silhouette separation and crisp mid-tone punch so every frame reads unmistakably on a small phone screen.',
    '["Compose for fast mobile legibility with one dominant subject filling at least 40% of the frame.", "Leave clean headroom/bottom margin away from UI overlay areas in vertical compositions.", "Use rich silhouette separation between subject and backdrop."]'::jsonb,
    '[{"key":"clarify","label":"Confirm Feed Goal","kind":"clarify"},{"key":"plan","label":"Mobile Framing Plan","kind":"plan"},{"key":"generate","label":"Create Social Media","kind":"generate"},{"key":"assemble","label":"Save Social Asset","kind":"assemble"}]'::jsonb,
    '{"aspectRatio":"3:4","pacing":"energetic"}'::jsonb,
    true,
    true,
    80
  )
on conflict (slug) do update set
  name = excluded.name,
  category = excluded.category,
  description = excluded.description,
  preview_url = excluded.preview_url,
  icon = excluded.icon,
  system_instruction = excluded.system_instruction,
  rules = excluded.rules,
  workflow_steps = excluded.workflow_steps,
  default_config = excluded.default_config,
  is_system = excluded.is_system,
  is_active = excluded.is_active,
  sort_order = excluded.sort_order;

update public.agent_skills
  set media_type = 'video'
  where slug in ('skill-video-ad', 'skill-cinematic-story', 'skill-ugc-creator', 'skill-social-hook');

update public.agent_skills
  set media_type = 'image'
  where slug in ('skill-ecommerce-hero', 'skill-brand-design', 'skill-consistency-director', 'skill-explainer-visual');
