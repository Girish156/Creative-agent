# GoStudio.ai Assignment Write-Up — AI Creative Agent

## 1. User Problems I Focused On
Most first-time users interacting with AI image/video tools hit four recurring friction points:
1. **Blank-page paralysis**: Users know the outcome they want (a studio product shot, promotional poster, or portrait) but don't know how to structure lighting, lens, or style prompts.
2. **All-or-nothing regeneration**: When a single step misses the mark—aspect ratio, framing, or visual direction—standard chat threads force users to restart or re-explain context manually.
3. **Loss of subject & session continuity**: Referencing a previously uploaded character/product across multiple turns breaks unless those assets are indexed and reusable by name.
4. **Unclear cost & shared workspace leakage**: Users need to know upfront how much an Image vs. Video model costs per run, and signed-in users must never see someone else's recent chats or generations.

---

## 2. Version 1 — What I Built & Why
- **Streaming Agent Thread (`@fal-ai/client` Agent SDK + NDJSON)**: The prompt box streams live phases (`Starting`, tool execution progress, percentage progress bar, OpenUI structured clarifications, and finished image cards / video player) with zero dead air.
- **Pre-Generation Clarification Gate + OpenUI Forms**: Before triggering expensive generation runs, `lib/orchestrator.ts` checks missing template variables or high-leverage ambiguity and renders structured OpenUI cards/buttons (`OpenUITheme.tsx`) rather than guessing blindly.
- **Selectable Skills (Rules Mode) vs. Image Templates**: Kept **Skills** (`agent_skills`) and **Templates** (`agent_templates`) cleanly separated—selecting a Skill attaches domain rules, system direction, and workflow stages as an active chat mode without overwriting the user's prompt, while Image Templates (`TemplateVariablesBar.tsx`) provide 12 pre-structured `{{variable}}` starting points for first-time users.
- **Workflow Step Tracker & Single-Step Revision**: Every workflow turn persists runs and steps (`agent_workflow_runs`, `agent_workflow_steps`) and lets users click **Revise this step** to tweak one stage without wiping earlier progress.
- **Reusable Project Assets (`@` Mentions) & Media Storage**: Both user uploads and generated outputs automatically register into `project_assets` and persist to Supabase (`creative-media` bucket + `media_assets` table), enabling `@handle` autocomplete across follow-ups.
- **Independent Image vs. Video Model Picker + Credit Settlement**: Choosing an Image model clears any active Video model (and vice versa), upfront credit checks open Razorpay Checkout cleanly when credits are insufficient, and actual post-run deduction scales by unit (`credits/image`, `credits/MP`, or `credits/second`).
- **Private Per-User History (`Recents`)**: Each signed-in user's chats and remote fal conversations are strictly isolated by `user_id` (plus Supabase RLS policies) and reset cleanly on log out/login.

---

## 3. Scope Trade-Offs & Version 2 Roadmap
To fit a focused 1–2 day build without half-finished features, I made deliberate cuts:
- **Scoped Skills to Rule Sets + Image Presets First**: Focused Skills strictly as selectable creative rule sets (8 system skills) and Templates as curated Image Presets so the UX stays intuitive without bloated forms or redundant catalogs.
- **Cut Email OAuth & Broad Admin Dashboards**: Focused auth cleanly on fast email/password Supabase sessions (`HttpOnly` HMAC cookies) rather than debugging multi-provider OAuth redirect flows.

**Version 2 (Priority Order)**:
1. **Audio & 3D Generation** — Adds voiceovers, music/SFX, and 3D assets directly inside the same creative thread.
2. **In-Thread Visual Canvas (Masking, Crop, Upscale)** — Lets users refine parts of a generated image visually without full prompt rewrites.
3. **Custom User Templates** — Lets creators save their own recurring prompt structures and team styles.
4. **Shareable Read-Only Links** — Lets users showcase finished generations or collaborate across teams with one click.
5. **Billing Self-Service Portal** — Lets recurring subscribers download invoices and manage active plans in-app.

---

## 4. What I Learned
1. **SDK Streaming & Recovery Edge Cases**: Because `@fal-ai/client` Agent responses stream asynchronously and occasionally pause for `waiting_for_input` or emit partial status updates, pairing NDJSON streaming with clean phase reconciliation prevents "stuck running" workflow cards once artifacts arrive.
2. **Layered Persistence & Fallback Hygiene**: Keeping Postgres schema upgrades clean in a single idempotent `supabase/schema.sql` and guarding queries with explicit `user_id` ownership checks prevents cross-tenant data leaks even across evolving database states.
3. **CSS 3D & UI Restraint**: Moving `perspective` from a whole grid container onto individual `.ca-card` elements eliminated off-center parallax text overlap on outer rows/columns, and keeping the palette restrained (Slate + Indigo with clear focus states) makes generated visual artwork the centerpiece.
