# ResearchPilot — Vercel + Render + Neon + Gemini Deployment Guide

Use this guide to deploy ResearchPilot **without AWS**. The previous AWS Bedrock + EC2 + RDS + Amplify configuration is preserved on branch **`deploy/aws-bedrock`**.

## Stack Summary
- **Frontend:** Vercel (`frontend/`, Next.js 16)
- **Backend:** Render Web Service (`backend/Dockerfile`, FastAPI + LangGraph, Frankfurt region)
- **Database:** Neon Serverless PostgreSQL (free tier, SSL, does not expire after 30 days)
- **LLM:** Google Gemini API (`gemini-3.5-flash-lite` default, configurable via `GEMINI_MODEL`; switchable back to Bedrock via `LLM_PROVIDER=bedrock`)

---

## 1. Create the Database on Neon
1. Sign up / log in at https://neon.tech and create a project (region: **AWS Europe Central 1 / Frankfurt**).
2. Copy the **Connection string** (format: `postgresql://<user>:<password>@<host>/<db>?sslmode=require`).
3. No manual `psql` setup is required: `backend/app/main.py` calls `init_db()` on startup and creates all tables automatically.

*(Optional: you can also run `backend/app/db/schema.sql` in the Neon SQL Editor if you want the `updated_at` trigger installed.)*

---

## 2. Get a Gemini API Key
1. Open Google AI Studio at https://aistudio.google.com/apikey.
2. Create an API key and keep it private (never commit it to GitHub).
3. Default model is `gemini-3.5-flash-lite` (fast, high-throughput). Override with `GEMINI_MODEL=gemini-3.8-flash` on Render if you want stronger reasoning.

---

## 3. Deploy the Backend on Render
1. Sign up / log in at https://render.com and connect your GitHub account.
2. Click **New + → Blueprint**, select **`eyustarX/researchpilot`**, and choose branch **`dev`**.
3. Render reads [`render.yaml`](../render.yaml) automatically. Fill in the prompted secrets:
   - `GEMINI_API_KEY` — your Google AI Studio key
   - `DATABASE_URL` — your Neon connection string (`?sslmode=require`)
   - `OPENALEX_EMAIL` — your email for OpenAlex/Crossref polite pool
   - `CORS_ORIGINS` — temporarily `http://localhost:3000` (we update it after Step 4)
4. Click **Apply** and wait for the build to turn **Live**.
5. Verify: open `https://<your-render-service>.onrender.com/health` — you should see `{"status":"ok","database":"ok"}` (or healthy DB response).

*Note: Render's free tier sleeps after 15 minutes of inactivity. The first request after sleep takes ~30–60 seconds to wake up.*

---

## 4. Deploy the Frontend on Vercel
1. Sign up / log in at https://vercel.com and import **`eyustarX/researchpilot`**.
2. Configure:
   - **Root Directory:** `frontend`
   - **Framework Preset:** Next.js (auto-detected)
   - **Production Branch:** `dev` (or `main` once merged)
3. Add Environment Variables:
   - `NEXT_PUBLIC_API_URL` = `https://<your-render-service>.onrender.com` *(no trailing slash)*
   - `NEXT_PUBLIC_USE_MOCK` = `false` *(real backend is already the default)*
4. Click **Deploy** and copy your Vercel URL (e.g., `https://researchpilot-xxx.vercel.app`).

---

## 5. Wire CORS & Verify End-to-End
1. In Render → **Environment**, set:
   - `CORS_ORIGINS` = `https://<your-vercel-app>.vercel.app` *(comma-separate multiple origins if needed)*
2. Render redeploys automatically with the updated origin.
3. Open your Vercel URL and submit:
   `"How can machine learning improve road damage detection in developing countries?"`
4. Confirm:
   - Live 5-step progress updates through `planner → literature → evidence → reviewer → reporter → done`
   - Final report renders claims, clickable `[n]` references, interactive Evidence Map, methodology table, contradictions, gaps, and Markdown download
   - Reloading the report page preserves all data from Neon PostgreSQL.
