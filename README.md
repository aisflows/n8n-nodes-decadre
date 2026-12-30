# n8n-nodes-decadre

Official community node for **[DeCadre](https://aisflows.com/decadre/)** — AI video reference analyzer that breaks any public video (up to 3.5 min / 200 MB) into Image/Video/Audio AI prompts, Ref Swap prompts, `.cube` 3D LUTs, storyboards, and ready timelines for CapCut, DaVinci Resolve, Premiere Pro, Final Cut Pro, HyperFrames, Remotion, and Blender 3D Previs across 11 languages.

Built directly on the **DeCadre REST API** (`https://aisflows.com/api/decadre/*`) with **zero runtime dependencies**, light/dark themed SVG icons, and **`usableAsTool: true`** so it works both in standard n8n workflows and natively as an **n8n AI Agent Tool**.

## Operations

### Analysis
- **Analyze Video (Start & Wait):** Starts analysis from a public `https://` video URL (`POST /analyze`), polls until finished (`GET /jobs/:id`), and returns the full result (`GET /jobs/:id/result`).
- **Start:** Starts an asynchronous breakdown (`standard` = 1 credit, `pro` = 2 credits) and returns `job_id` immediately. Supports `Idempotency-Key`.
- **Get Status:** Checks current progress, stage, and ETA (`GET /jobs/:id`).
- **Get Result:** Retrieves the completed breakdown digest, scenes, prompts, and download links (`GET /jobs/:id/result`).
- **Upgrade to Pro:** Upgrades a completed URL-based Standard job to Pro Deep for +1 credit (`POST /jobs/:id/upgrade`).
- **List Recent:** Lists recent breakdowns from your DeCadre library (`GET /jobs`).
- **Cancel / Archive:** Cancels an active job (auto-refunding credits) or archives a completed job (`DELETE /jobs/:id`).

### Artifact
- **Read:** Downloads structured files (`GET /jobs/:id/artifacts/:name`): `creator_compact.json`, `targets.json`, `film_brief.md`, `human_summary.md`, `prompts.md` (Pro), `previs_handoff.json` (Pro), `subtitles.srt`, `look_match.cube`, `timeline_premiere.xml` (Pro), `timeline.fcpxml` (Pro), `timeline.edl` (Pro), `av_script.csv`, `hyperframes_storyboard.json`, `remotion_timeline.json`, etc.

## Credentials Setup
1. Open **https://aisflows.com/decadre/?tab=mcp** (API token is unlocked with the Studio pack).
2. Generate your personal bearer token (`decadre_mcp_...`).
3. In n8n, create a **DeCadre API** credential, paste your token, keep the default API Base URL `https://aisflows.com/api/decadre`, and click **Test** (calls `GET /capabilities` at 0 credits).

## Ready-to-Import Workflow Templates (`templates/`)
1. `templates/01_video_url_to_ai_prompts_webhook.json` — POST video URL webhook -> DeCadre Analyze & Wait -> Read Film Brief -> JSON response.
2. `templates/02_form_video_to_decadre_telegram.json` — n8n Form Trigger -> DeCadre Breakdown -> Read Summary -> Telegram Digest.
3. `templates/03_ai_video_director_agent.json` — Chat Trigger -> n8n AI Agent using DeCadre natively as an AI Tool (`usableAsTool: true`).

## Publishing as an n8n Verified Community Node (`$0`, no KYC)
1. Push this directory as a public GitHub repo: `https://github.com/aisflows/n8n-nodes-decadre`.
2. Add your npm granular publish token (`NPM_TOKEN`) in GitHub repo **Settings -> Secrets -> Actions**.
3. Push tag `v1.0.0` — `.github/workflows/publish.yml` automatically builds, lints (`@n8n/eslint-plugin-community-nodes`), tests, and publishes to npm with `--provenance`.
4. Submit `n8n-nodes-decadre` and the 3 workflow templates in the **n8n Creator Portal** (`https://creators.n8n.io/`).
