# Photobooth App

Responsive photobooth web app: users take 4 photos, composited into a classic
photobooth strip. Accounts, past-strip history, drag-to-reorder before printing.

Originally scoped as a full AWS exercise (VPC, ECS Fargate, RDS, ALB, Terraform,
GitHub Actions, CloudWatch), swapped to **free-tier equivalents** because the AWS
account is low on quota. Same architecture shape — swap Terraform providers to
move back to AWS later. Full original plan:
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
  docker-compose.yml   local Postgres on port 5433 (5432 was taken on this machine)
```

## Frontend (`frontend/src/`)
- `Camera.tsx` — camera capture via `getUserMedia`, takes 4 shots, composites
  into one strip image via canvas (`compositeStrip`).
- `PhotoStrip.tsx` — displays a strip's photos, drag-and-drop reorder.
- `AuthForm.tsx` — login/signup form.
- `api.ts` — fetch wrapper (signup, login, uploadStrip, listStrips, reorder),
  reads `VITE_API_URL` from env, attaches JWT from `localStorage`.
- `App.tsx` — wires it all together, handles auth state.

## Backend (`backend/src/`)
- `index.ts` — Express app, `/health`, mounts `/auth` and `/photos` routers,
  calls `ensureSchema()` on boot.
- `db.ts` — pg Pool + schema (`users`, `photo_strips`, `photos`).
- `storage.ts` — R2 client via `@aws-sdk/client-s3`, signed URLs via
  `@aws-sdk/s3-request-presigner`.
- `middleware/auth.ts` — JWT verification middleware.
- `routes/auth.ts` — `POST /auth/signup`, `POST /auth/login`.
- `routes/photos.ts` — `POST /photos`, `GET /photos`, `PATCH /photos/order`.
- `Dockerfile` — multi-stage build for Render deploy.

## Infra
- `infra/*.tf` — Terraform for Neon project, R2 bucket + API token, Vercel
  project, Render web service.
- `infra/terraform.tfvars.example` — template for secrets (real file gitignored).
- Render's Terraform provider is community-maintained and its schema moves
  fast — double-check `render_web_service` attributes against
  https://registry.terraform.io/providers/render-oss/render before applying.

## Known gotchas
- Local Postgres port 5432 was taken → docker-compose maps to host **5433**
  (`backend/.env.example` reflects this).
- Docker Desktop must be running before `docker compose up -d`.
- Terraform CLI not installed in the dev environment used so far — HCL is
  hand-written, never run through `terraform validate`.

## Verification status
- Frontend: `npm run build` succeeds, `tsc --noEmit` clean.
- Backend: verified live against local Docker Postgres (health, signup, login,
  auth-protected routes). NOT verified: actual R2 image upload (placeholder
  fake credentials used locally).
- Infra: NOT verified (`terraform validate`/`plan`/`apply` never run).
- CI (`.github/workflows/ci.yml`): builds frontend, builds+tests backend on
  push/PR to `main`. No deploy step (Vercel/Render auto-deploy from git).

See `PROGRESS.md` for the detailed running log and next-step checklist.
