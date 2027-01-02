# Deployment

Erusea runs in production on two services:

- **Vercel** serves the React app in `frontend/`.
- **Railway** runs this Laravel API and its MySQL database, both in the Southeast Asia (Singapore) region.

Vercel forwards every `/api/*` and `/sanctum/*` request to Railway (see `frontend/vercel.json`), so the browser only ever talks to the Vercel site. Login cookies and CSRF tokens therefore work exactly as they do locally through the Vite dev proxy, and no CORS setup is needed.

```mermaid
flowchart LR
  B[Browser] -->|"https://&lt;project&gt;.vercel.app"| V[Vercel]
  V -->|static files + React routes| D[(frontend/dist)]
  V -->|"/api/*, /sanctum/* + X-Origin-Secret"| R[Railway: Laravel API<br/>Apache + PHP 8.3]
  R -->|private network| M[(Railway MySQL)]
  R -->|image uploads| I[ImageKit]
```

Local development is unchanged: `docker compose up` still uses `docker/backend/Dockerfile`, `entrypoint.sh` and `backend/.env`. Nothing in this document affects it.

## Branches and releases

- Day-to-day work happens on `develop` or on feature branches made from it.
- Only `main` deploys. It is protected, so changes reach it through a pull request from `develop` after CI passes.
- Merging into `main` redeploys whichever side changed:
  - Railway rebuilds when `backend/**`, `docker/backend/**` or `.dockerignore` changes.
  - Vercel rebuilds when `frontend/**` changes.

### Releasing changes to both the API and the frontend

Railway takes several minutes to build, while Vercel finishes in about a minute. For a few minutes after a release, the new frontend can therefore talk to the old API. Either keep API changes backward compatible, or release the backend change first and the frontend change in a later release.

### Destructive migrations take two releases

Railway runs migrations before it switches traffic to the new code, so the old code briefly runs against the new schema. A migration that drops or renames a column or table would break those requests. Split it:

1. **Release 1:** change the code so it no longer uses the column or table. Deploy.
2. **Release 2:** add the migration that drops or renames it. Deploy.

Adding tables, or adding nullable columns or columns with defaults, is safe in a single release.

## Railway

Railway's older `railway.json` config file is deprecated, so the service is configured in the dashboard.

### Backend service settings

| Setting | Value |
|---|---|
| Source | This GitHub repo, branch `main`, Root Directory empty |
| Watch paths | `backend/**`, `docker/backend/**`, `.dockerignore` |
| Dockerfile | set by the `RAILWAY_DOCKERFILE_PATH` variable below |
| Pre-deploy command | `php artisan migrate --force` |
| Start command | empty (the image's own `apache2-foreground`) |
| Healthcheck | `/api/health`, timeout 120 s |
| Restart policy | On Failure |
| Region | Southeast Asia (Singapore) |
| Public domain | `erusea-production.up.railway.app`, port 8080 |

### Backend variables

Values live only in Railway. Never commit them.

| Variable | Value / purpose |
|---|---|
| `RAILWAY_DOCKERFILE_PATH` | `docker/backend/Dockerfile.prod` |
| `PORT` | `8080`, the port Apache listens on |
| `APP_NAME` | `Erusea` |
| `APP_ENV` | `production` |
| `APP_DEBUG` | `false`. Also keeps `/api/health` down to `{"status": ...}` |
| `APP_KEY` | secret: encrypts sessions and cookies. Changing it logs everyone out |
| `APP_URL` | the Vercel URL |
| `LOG_CHANNEL`, `LOG_LEVEL` | `stderr`, `info`: logs show in Railway's log viewer |
| `DB_CONNECTION` | `mysql` |
| `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD` | references such as `${{MySQL.MYSQLHOST}}` to the MySQL service |
| `SESSION_DRIVER`, `CACHE_STORE` | `database` (no disk needed) |
| `SESSION_SECURE_COOKIE`, `SESSION_SAME_SITE` | `true`, `lax` |
| `SANCTUM_STATEFUL_DOMAINS` | the Vercel host without `https://`, e.g. `erusea.vercel.app`. Add a custom domain here, comma separated |
| `QUEUE_CONNECTION` | `sync` |
| `ATTENDANCE_TIMEZONE` | `Asia/Jakarta` |
| `IMAGEKIT_PRIVATE_KEY`, `IMAGEKIT_FOLDER` | secret key, `/Erusea` |
| `ORIGIN_SECRET` | secret: must equal Vercel's `ORIGIN_SECRET` |

### MySQL service

- Region Singapore, and no TCP proxy under **Settings → Networking**. The backend connects over Railway's private network. If you need to open the database from your PC, add the proxy temporarily and remove it afterwards.
- Backups: **Daily** (kept 6 days) and **Weekly** (kept 27 days), under the **Backups** tab.

## Vercel

| Setting | Value |
|---|---|
| Root Directory | `frontend` |
| Framework | Vite (also set in `vercel.json`) |
| Build command / output | `npm run build` / `dist` |
| Node.js version | 22, as in CI |
| Production branch | `main` |
| `ORIGIN_SECRET` variable | the same value as Railway, **Production** environment only |

`frontend/vercel.json` has two rules:

1. `routes` forwards `/api/*` and `/sanctum/*` to the Railway domain and adds the `X-Origin-Secret` header.
2. `rewrites` serves `index.html` for every other path that isn't a file, so React Router handles pages like `/inventory` on refresh.

`ORIGIN_SECRET` is set for Production only, so preview deployments send no secret and the API refuses them. A preview therefore can't read or change production data. Test unfinished work locally instead.

If the Railway domain ever changes, update `dest` in `frontend/vercel.json` and the expected URL in `frontend/src/test/vercelConfig.test.ts`.

## How the API protects itself

- **Origin secret.** `EnsureRequestCameThroughVercel` answers 403 to any request without the right `X-Origin-Secret`, apart from `/api/health`, which Railway's healthcheck needs. The check is off when `ORIGIN_SECRET` is empty, as it is locally.
- **Trusted proxies.** `bootstrap/app.php` trusts `X-Forwarded-*` headers so Laravel sees the visitor's HTTPS, host and IP address. This is only safe because the origin secret stops anyone from sending faked headers straight to Railway.
- **Login limits.** Register and login allow 10 attempts per minute per email and IP address, and 20 per minute per email.

### Rotating `ORIGIN_SECRET`

Do this if the value may have leaked. Login fails for about a minute in between.

1. Generate a value: `docker compose run --rm --no-deps --entrypoint php backend -r "echo bin2hex(random_bytes(32)), PHP_EOL;"`
2. Set it on Railway's backend service and deploy the staged change.
3. Set the same value in Vercel (Production) and redeploy the latest production deployment.

## Backups and restoring

Railway's **Backups** tab on the MySQL service lists every backup.

- To look at old data without touching the live database, use **⋮ → Restore into new service**. This creates a separate copy. Delete it when you're done, because it's billed like any service.
- **Restore** in place replaces the live data with the backup. Everything written since that backup is lost.

## Checking the production image locally

CI's `docker` job builds the production image and smoke-tests it on every change to the backend. To do the same by hand:

```powershell
docker build -f docker/backend/Dockerfile.prod -t erusea-api .
docker run --rm -p 8080:8080 -e APP_KEY=base64:... -e APP_DEBUG=false `
  -e DB_CONNECTION=sqlite -e DB_DATABASE=/tmp/db.sqlite `
  -e SESSION_DRIVER=database -e CACHE_STORE=database erusea-api
# In another terminal:
docker exec <container> sh -c "touch /tmp/db.sqlite && php artisan migrate --force"
curl http://localhost:8080/api/health
```
