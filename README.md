# Creative Agent — AI Image & Video Studio (`fal Agent SDK`)

An interactive AI creative agent web app inspired by [pollo.ai/agent](https://pollo.ai/agent) and [fal.ai/agent](https://fal.ai/agent), built with **Next.js 16 (App Router)**, **TypeScript**, **Tailwind CSS v4**, **`@fal-ai/client` Agent SDK**, **OpenUI**, **Supabase**, and **Razorpay**.

Users describe what they want in natural language (or pick a curated visual template, attach images/videos/URLs), track multi-step execution live, answer agent questions via interactive OpenUI forms, and generate or edit images and videos with per-model credit billing.

---

## Scope: Version 1 vs. Version 2

### Version 1 — Shipped Live
1. **End-to-End Streaming Creative Agent Chat (`fal Agent SDK`)**: Prompt in -> live streaming status, operation progress bar, assistant explanation, and generated image cards / video player.

2. **Guided Clarifications & OpenUI Forms (`@openuidev/react-ui`, `@openuidev/react-lang`)**: Structured OpenUI cards, callouts, choice chips, and input forms rendered inline when the agent asks clarifying questions or needs user confirmation before expensive generations.

3. **Structured Workflow Step Tracker + Single-Step Revision**: Tracks multi-step execution (*Confirm Brief -> Visual Plan -> Generate Media -> Save Asset*) in Postgres and lets users revise/regenerate a single step without restarting the whole chat.

4. **Selectable Creative Skills (Rules Mode) & Curated Templates (`agent_skills`, `agent_templates`)**:
   - **Skills**: Selectable creative rule sets (`Performance Video Ad`, `Cinematic Story Director`, `Authentic UGC Creator`, `Luxury E-Commerce Studio`, `Brand & Typography Designer`, `Continuity & Subject Lock`, `Visual Explainer & Diagram`, `Social Scroll-Stopper`) that attach cleanly in chat without auto-filling or altering your prompt, enforcing their domain rules, system instructions, and workflow stages (`app/components/SkillPickerModal.tsx`, `app/api/skills/route.ts`).
   - **Templates**: Categorized image & video presets with preview thumbnails, inline `{{variable}}` fill-in bar, and searchable modal library.

5. **Multimodal Generate / Reference / Edit Continuity (`@Mention` + `<BeforeAfter>`)**: Upload images/videos or attach URLs, choose `"Edit this"` vs. `"Use as reference"` via OpenUI choice chips, click **Edit** on any media card to compare Before/After results interactively, and browse all uploaded & generated media from the sidebar **My Media** gallery.

6. **Independent Image & Video Model Selection**: Switch between **5 Image models** (`FLUX.1 Schnell`, `Z Image Turbo`, `Nano Banana`, `Nano Banana 2`, `Nano Banana Pro`) and **4 Video models** (`H3 Max Turbo`, `H3 Max`, `Kling 2.5 Turbo Pro`, `Kling 3 Pro`) without selecting both at once.

7. **Authentication, Private Recents & Credit Billing (Supabase + Razorpay)**: Email/password authentication via Supabase Auth, strictly user-scoped `Recents` history (`chats.user_id` + RLS), per-model credit rate enforcement (`credits/image`, `credits/MP`, `credits/sec`), and Razorpay order creation, signature verification, and webhook fulfillment.

8. **Light / Dark Atelier UI**: CSS variable theming (`Light` default + `Dark` toggle), responsive layout, reduced-motion support, and 3D tilt interactions.


### Version 2 — Planned Next (Priority Order)
1. **Audio & 3D Generation** — Adds voiceovers, sound effects, and 3D object outputs so users can complete full ad/storyboards without leaving the thread.

2. **In-Thread Visual Canvas & Mask/Crop Editing** — Lets users brush-mask, crop, or upscale a generated frame right inside the result card instead of re-prompting from scratch.

3. **Custom User Templates** — Lets creators save their own tuned prompts, aspect ratios, and `{{variable}}` skeletons for repeat client work.

4. **Public Share Links & Team Canvases** — Lets users share a read-only showcase URL or collaborate with teammates on shared project assets.

5. **Billing Self-Service Portal** — Lets subscribers download GST/tax receipts, cancel monthly/yearly packs, and view transaction history cleanly in-app.

---


## Environment Variables

Create a `.env.local` file in the project root (excluded from Git via `.gitignore`).

| Variable | Required? | Description |
| --- | --- | --- |
| `FAL_KEY` | **Required** | Your fal.ai API key (`<key_id>:<key_secret>`) for the fal Agent SDK & media uploads |
| `NEXT_PUBLIC_SUPABASE_URL` | **Required** | Supabase project URL (`https://<project-ref>.supabase.co`, also accepts `SUPABASE_URL`) |
| `SUPABASE_SERVICE_ROLE_KEY` | **Required** | Supabase service-role key for server routes (user creation, credit ledger, storage bucket) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | **Required** | Supabase public anon/publishable key (also checks `SUPABASE_ANON_KEY` / `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`) |
| `RAZORPAY_KEY_ID` | Optional | Razorpay API Key ID (required only when testing credit checkout) |
| `NEXT_PUBLIC_RAZORPAY_KEY_ID` | Optional | Public Razorpay Key ID exposed to Checkout modal |
| `RAZORPAY_KEY_SECRET` | Optional | Razorpay Key Secret used to create orders and verify payment signatures |
| `RAZORPAY_WEBHOOK_SECRET` | Optional | Razorpay webhook signing secret (`/api/razorpay/webhook`) |

---

## Setup & Running Locally

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Supabase Database
1. Open your Supabase project -> **SQL Editor**.
2. Paste and execute the entire contents of [supabase/schema.sql](supabase/schema.sql).
   - Creates all 10 tables (`chats`, `chat_turns`, `agent_skills`, `agent_templates`, `agent_workflow_runs`, `agent_workflow_steps`, `project_assets`, `media_assets`, `user_credits`, `credit_transactions`).
   - Sets Row Level Security (`auth.uid() = user_id`) so each user's chats and assets stay private.
   - Seeds the 8 built-in creative skills and 12 built-in image templates (preview images live in `public/templates/`).

### 3. Add `.env.local`
Copy the environment variables from the table above into `.env.local`.

### 4. Start the Development Server
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000).

### Production Build & Lint
```bash
npm run lint
npm run build
npm start
```

---

## Access & Usage Walkthrough (For Reviewers)
1. **Browse Unauthenticated**: Open the home page to preview the hero workspace, model selector, category chips, and curated templates.
2. **Sign Up / Log In**: Click **Log in** in the header (or submit any prompt) to create an email + password account (`6+` characters), or sign in with the test reviewer account:
   - **Username / Email:** `test@gmail.com`
   - **Password:** `Test@123`
   *(Each user gets an isolated `Recents` sidebar, private `My Media` library, and credit balance.)*
3. **Credits & Billing**:
   - New accounts start at `0` credits and open the **Buy Credits** modal when credits are required for generation.
   - In local/test environments with Razorpay test keys configured, you can complete a test checkout (or grant test credits directly in Supabase Table Editor -> `public.user_credits`).
4. **Generate & Iterate**:
   - Pick an Image or Video model, optionally choose a Skill or Template or upload a reference/target image, video, or URL, and click **Generate**.
   - Answer any clarifying OpenUI questions inline, inspect workflow steps, click **Edit** on any media card for Before/After comparison, download results, or open **My Media** in the sidebar to reuse uploaded/generated assets.
