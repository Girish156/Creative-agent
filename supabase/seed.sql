-- Seed data for 12 Image-Only Templates across diverse visual image categories
-- Safe to re-run: uses ON CONFLICT (slug) DO UPDATE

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
    null,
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
    null,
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
    null,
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
    null,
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
    null,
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
    null,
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
    null,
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
    null,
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
    null,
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
    null,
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
    null,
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
    null,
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
