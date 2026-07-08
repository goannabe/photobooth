# Photobooth App — Progress Notes

_Last updated: 2026-07-07_

## What this project is
A responsive photobooth web app: users take 4 photos which get composited into a
classic photobooth strip. Users have accounts, can see their past strips, and can
drag-to-reorder photos before printing.

Originally scoped as a full AWS learning exercise (VPC, ECS Fargate, RDS, ALB,
Terraform, GitHub Actions, CloudWatch), but swapped to **free-tier equivalents**
because the AWS account is low on quota. Same architecture shape, different
providers — skills transfer back to AWS later by swapping Terraform providers.

Full original plan is saved at:
`C:\Users\oofuc\.claude\plans\right-now-i-want-sunny-pancake.md`

## Architecture (free-tier stack)
| Layer | Service |
|---|---|
| Frontend | Vercel (React + Vite) |
| Backend API | Render free web service (Node/Express, Dockerized) |
| Database | Neon (serverless Postgres) |
| Image storage | Cloudflare R2 (S3-compatible API) |
| Auth | Email/password, bcrypt + JWT, stored in Neon |
| IaC | Terraform (neon, cloudflare, vercel, render providers) |
| CI/CD | GitHub Actions (build/test) → Vercel/Render auto-deploy on push |

## Repo layout
```
photobooth/
  frontend/       Vite + React + TS app
  backend/        Express + TS API
  infra/          Terraform (Neon, R2, Vercel, Render)
  .github/workflows/ci.yml
  docker-compose.yml   (local Postgres on port 5433, not 5432 — 5432 was already
                         taken on this machine)
```

## What's DONE and verified

**Frontend** (`frontend/src/`)
- `Camera.tsx` — camera capture via `getUserMedia`, takes 4 shots, composites them
  into one strip image via canvas (`compositeStrip`).
- `PhotoStrip.tsx` — displays a strip's photos, drag-and-drop reorder.
- `AuthForm.tsx` — login/signup form.
- `api.ts` — fetch wrapper (signup, login, uploadStrip, listStrips, reorder),
  reads `VITE_API_URL` from env, attaches JWT from `localStorage`.
- `App.tsx` — wires it all together, handles auth state.
- Verified: `npm run build` succeeds, `tsc --noEmit` clean.

**Backend** (`backend/src/`)
- `index.ts` — Express app, `/health`, mounts `/auth` and `/photos` routers,
  calls `ensureSchema()` on boot (auto-creates tables if missing).
- `db.ts` — pg Pool + schema (`users`, `photo_strips`, `photos` tables).
- `storage.ts` — R2 client via `@aws-sdk/client-s3` (S3-compatible), signed URLs
  via `@aws-sdk/s3-request-presigner`.
- `middleware/auth.ts` — JWT verification middleware.
- `routes/auth.ts` — `POST /auth/signup`, `POST /auth/login` (bcrypt + JWT).
- `routes/photos.ts` — `POST /photos` (upload 4 shots + composited strip),
  `GET /photos` (list strips with signed URLs), `PATCH /photos/order` (reorder).
- `Dockerfile` — multi-stage build for Render deploy.
- Verified LIVE against a real local Postgres container (Docker Compose):
  - `/health` responds ok, schema auto-created.
  - Signup → returns JWT.
  - Login with correct password → JWT; wrong password → 401.
  - `/photos` without token → 401; with token → `[]` (empty list, correct).
  - NOT verified: actual image upload to R2 (used placeholder fake credentials
    locally, so the upload step itself was not exercised end-to-end).

**Infra**
- `infra/*.tf` — Terraform for Neon project, Cloudflare R2 bucket + API token,
  Vercel project (linked to GitHub repo, env var wired to Render URL), Render
  web service (Dockerfile-based, env vars for DB/R2/JWT).
- `infra/terraform.tfvars.example` — template for secrets (real file is
  gitignored).
- NOT verified: `terraform validate`/`plan`/`apply` — Terraform CLI is not
  installed in the dev environment used so far, and no real API keys exist yet.
- Note: Render's Terraform provider is community-maintained and its schema
  moves fast — double check `render_web_service` attribute names against
  https://registry.terraform.io/providers/render-oss/render before applying.

**CI**
- `.github/workflows/ci.yml` — on push/PR to `main`: builds frontend, builds +
  tests backend. No deploy step yet (Vercel/Render auto-deploy from git natively).

## Known gotchas encountered this session
- Local Postgres port 5432 was already taken on this machine → docker-compose
  maps it to host port **5433** instead. `backend/.env.example` already reflects
  this (`DATABASE_URL=...localhost:5433/...`).
- Docker Desktop needs to be running before `docker compose up -d` will work.
- Terraform CLI is not installed in the environment used for this session — HCL
  was hand-written and typo-checked but never run through `terraform validate`.

---

## Deploy Photobooth to free-tier infra via Terraform

_Added: 2026-07-07_

### Context
The app (frontend, backend, infra-as-code) is fully written but never deployed. The
plan is to provision free-tier cloud resources — Neon (Postgres), Cloudflare R2
(image storage), Vercel (frontend), Render (backend) — using the Terraform config
already written in `infra/*.tf`, then push to GitHub so Vercel/Render auto-deploy on
every push.

### What's already done
- All application code (frontend, backend) is written and locally verified — see
  "What's DONE and verified" above for exact status.
- `infra/*.tf` is fully written: Terraform config to create a Neon project, an R2
  bucket + scoped API token, a Vercel project (linked to the GitHub repo), and a
  Render web service (Dockerfile-based) wired together with the right env vars
  (`infra/neon.tf`, `infra/r2.tf`, `infra/vercel.tf`, `infra/render.tf`,
  `infra/providers.tf`, `infra/variables.tf`).
- `infra/.env` created and filled with real credentials, all five verified live
  against their respective provider APIs:
  - Neon API key — valid (confirmed via `/users/me`; org ID `org-curly-feather-73226575`
    also captured, since Neon's API now requires an org_id on some endpoints)
  - Cloudflare API token — valid (confirmed via the account-scoped
    `/accounts/{id}/tokens/verify` endpoint — note: `/user/tokens/verify` doesn't
    work for these newer `cfat_`-prefixed *account*-owned tokens, only `cfut_` *user*
    tokens; this tripped us up until we found the right endpoint)
  - Vercel API token — valid
  - Render API key — valid
  - GitHub token — valid
- `CLAUDE.md` created summarizing the whole project for future sessions.

### What's left, in order

1. **Add `neon_org_id` to Terraform config.** Neon's provider/API needs an org ID
   that wasn't in the original `variables.tf`. Add a `neon_org_id` variable in
   `infra/variables.tf`, wire it into `infra/neon.tf`'s `neon_project` resource
   (check the `kislerdm/neon` provider docs for the exact argument name — likely
   `org_id`).
2. **Generate `infra/terraform.tfvars` from `infra/.env`.** `terraform.tfvars` is
   the file Terraform actually reads (gitignored, same as `.env`). `.env` was just
   a staging area for credentials — Terraform doesn't read `.env` directly. Map
   each `.env` value to its `variables.tf` entry, following the shape sketched in
   `infra/terraform.tfvars.example`, including the new `neon_org_id`.
3. **Install Terraform CLI.** Not currently installed. Install (e.g. `winget
   install HashiCorp.Terraform`), confirm with `terraform version`.
4. **`terraform init`** from `infra/` — downloads the four providers (`neon`,
   `cloudflare`, `vercel`, `render`) declared in `infra/providers.tf`.
5. **`terraform plan`** — dry-run showing every resource Terraform intends to
   create, without touching anything. Review together — first-ever run of this
   HCL, likely to surface typos or provider schema mismatches, especially in
   `infra/render.tf` (community-maintained provider, schema moves fast).
6. **Fix any issues surfaced by `plan`**, iterate until clean.
7. **`terraform apply`** — actually creates the cloud resources. First
   quota-consuming step (all free-tier); confirm before running since not easily
   reversible (`terraform destroy` can tear it back down).
8. **Push the repo to GitHub** (`goannabe/photobooth`) — currently local-only.
   Needed so Render/Vercel can pull the Dockerfile/build from git, and so
   `.github/workflows/ci.yml` starts running.
9. **Real end-to-end verification** once `apply` succeeds and Vercel/Render finish
   their first auto-deploy:
   - Visit the live Vercel URL (desktop + mobile).
   - Full flow: signup → login → take 4 photos → strip appears → drag to
     reorder → refresh → order persists.
   - First time the actual R2 image-upload path gets exercised.
   - Check Render/Vercel dashboard logs for errors during/after this test.
10. **Optional hardening (can defer):** tighten CORS to the real Vercel domain
    instead of wide-open `cors()`, rate-limit auth routes, add a `/health` uptime
    ping.

### Core concepts (for future reference)
- **Variables vs. tfvars vs. .env** — `variables.tf` declares *what* inputs a
  config needs; `terraform.tfvars` supplies the *actual secret values*; `.env`
  here is just a human-friendly staging area, not Terraform-native.
- **Providers** — each cloud (Neon, Cloudflare, Vercel, Render) is a separate
  Terraform "provider" plugin, downloaded by `terraform init`, authenticated via
  credentials in `providers.tf`.
- **plan vs. apply** — Terraform's core safety mechanism: always preview (`plan`)
  before mutating real infrastructure (`apply`).
- **State** — once `apply` runs, Terraform tracks what it created in
  `terraform.tfstate` (gitignored, local for now) — this is how it knows what to
  change/destroy on future runs.

### Verification
- `terraform plan` output reviewed together, no errors, matches expected resource
  list (1 Neon project, 1 R2 bucket, 1 R2 API token, 1 Vercel project + env var, 1
  Render web service).
- `terraform apply` completes without error.
- Live end-to-end test (step 9 above) passes.
- No errors in Render/Vercel logs after the live test.
