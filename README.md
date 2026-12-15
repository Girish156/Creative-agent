## Setup & Running Locally

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Supabase Database
1. Open your Supabase project -> **SQL Editor**.
2. Paste and execute the entire contents of [supabase/schema.sql](supabase/schema.sql).
   - Creates all 9 tables (`chats`, `chat_turns`, `agent_templates`, `agent_workflow_runs`, `agent_workflow_steps`, `project_assets`, `media_assets`, `user_credits`, `credit_transactions`).
   - Sets Row Level Security (`auth.uid() = user_id`) so each user's chats and assets stay private.
   - Seeds the 12 built-in image templates (preview images live in `public/templates/`).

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

user login details
you can create account and check or else present login info is
Username : test@gmail.com
Password : Test@123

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
