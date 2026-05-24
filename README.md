# Movie Match Backend

NestJS backend for the Movie Match MVP, with Socket.io realtime sessions,
Prisma, PostgreSQL, and TMDB integration.

## Local Development

Copy `.env.example` to `.env`, then run:

```bash
npm install
npm run prisma:generate
npm run docker:up
```

The API is served at `http://localhost:4000/api/v1` by default.

## Health Endpoints

- `GET /api/v1/health/live` confirms that the API process is running.
- `GET /api/v1/health/ready` confirms that PostgreSQL is reachable.

## Deploy To Koyeb + Neon After Merge

The production container applies committed Prisma migrations before starting
the API. Create a new empty Neon database for the initial deployment.

1. In Neon, obtain both connection strings with `sslmode=require`:
   - A pooled URL for runtime API traffic: `DATABASE_URL`.
   - A direct URL for Prisma migrations: `DIRECT_URL`.
2. In Koyeb, create a public Web Service from the GitHub repository `master`
   branch and choose the repository `Dockerfile` builder.
3. Configure the Koyeb environment variables and secrets:

```env
NODE_ENV=production
API_PREFIX=api/v1
FRONTEND_ORIGIN=http://localhost:3000
DATABASE_URL=<neon-pooled-url>
DIRECT_URL=<neon-direct-url>
TMDB_API_BASE_URL=https://api.themoviedb.org
TMDB_ACCESS_TOKEN=<tmdb-token>
TMDB_LANGUAGE=ru-RU
```

Koyeb supplies `PORT` automatically for its Web Service. Until a public
frontend exists, `FRONTEND_ORIGIN` may remain the local development origin.
After the frontend is deployed, replace it with that exact origin and
redeploy the backend.

4. Configure an HTTP health check in Koyeb:

```text
GET /api/v1/health/live
```

5. After the deployment becomes healthy, verify:

```text
GET /api/v1/health/ready
GET /api/v1/movies/genres
```

For later database schema changes, commit new migrations generated during
development. Koyeb will run `npm run prisma:migrate:deploy` at container
startup before starting the API.
