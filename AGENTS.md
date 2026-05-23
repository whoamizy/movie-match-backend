# Movie Match Backend Agent Guide

## Project Overview

This repository contains the NestJS backend for Movie Match, an MVP app where two anonymous participants join a shared room, set movie preferences, swipe movies, and receive one final movie when both participants first like the same movie.

Core stack:

- NestJS
- Socket.io
- Prisma
- PostgreSQL
- TMDB API integration

## Common Commands

Install dependencies:

```bash
npm install
```

Generate Prisma Client:

```bash
npm run prisma:generate
```

Run database migrations:

```bash
npm run prisma:migrate
```

Start the backend in watch mode:

```bash
npm run start:dev
```

Start the full local stack with Docker:

```bash
npm run docker:up
```

Stop Docker services:

```bash
npm run docker:down
```

Follow backend logs:

```bash
npm run docker:logs
```

Run checks:

```bash
npm run lint
npm run build
npm test
npm run test:e2e
```

Validate Prisma schema without requiring a local `.env`:

```bash
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/movie_match npx prisma validate
```

## Environment

Copy `.env.example` to `.env` before local development.

Required variables:

- `DATABASE_URL`
- `TMDB_ACCESS_TOKEN` for live TMDB data

Optional variables:

- `TMDB_API_BASE_URL` defaults to `https://api.themoviedb.org`
- `TMDB_LANGUAGE` defaults to `ru-RU`

`TMDB_ACCESS_TOKEN` may be empty in tests or local flows that mock `TmdbClient`; live genre/movie requests return empty data without it.

Default API base path:

```text
/api/v1
```

Default local URL:

```text
http://localhost:4000/api/v1
```

## Docker Development

The repository includes `Dockerfile` and `docker-compose.yml` for local development.

Run:

```bash
npm run docker:up
```

This starts:

- `postgres`: PostgreSQL 16 on host port `5432`
- `backend`: NestJS API on host port from `.env` `PORT`, default `4000`

The backend container waits for PostgreSQL healthcheck, runs:

```bash
npx prisma db push
```

and then starts:

```bash
npm run start:dev
```

This is intentionally dev-friendly because this repository may not have committed Prisma migration files yet. For production-like deployment, prefer committed migrations and `prisma migrate deploy`.
The dev container accepts Prisma data-loss prompts automatically when pushing schema changes, so reset or back up local Docker data before changing persisted schemas you care about.

Docker database URL used inside the backend container:

```text
postgresql://postgres:postgres@postgres:5432/movie_match?schema=public
```

Host database URL for local tools:

```text
postgresql://postgres:postgres@localhost:5432/movie_match?schema=public
```

Open a PostgreSQL shell inside the Docker database:

```bash
docker exec -it movie-match-postgres psql -U postgres -d movie_match
```

List databases:

```bash
docker exec -it movie-match-postgres psql -U postgres -c "\\l"
```

Open Prisma Studio against the Docker database from the host:

```bash
npm run prisma:studio
```

If `.env` `PORT` changes, recreate the backend container:

```bash
npm run docker:down
npm run docker:up
```

The compose file maps the same port on host and inside the backend container, for example `PORT=4000` exposes:

```text
http://localhost:4000/api/v1
```

## Architecture Rules

Follow feature-module organization. Do not create global `controllers/`, `services/`, or `repositories/` folders for domain code.

Current feature modules:

- `sessions`: room creation, invite code/link, joining, and final movie state
- `participants`: anonymous participants and token validation
- `preferences`: MVP movie filters
- `movies`: TMDB API client, movie normalization, genre caching, PostgreSQL movie cache
- `swipes`: like/dislike actions
- `matches`: first mutual-like detection and automatic final movie selection
- `realtime`: Socket.io gateway and event listeners
- `prisma`: Prisma service/module
- `common`: shared guards, filters, decorators, logging, and types

Keep controllers thin. Controllers should validate/route requests and delegate business logic to services.

Keep Prisma calls inside repositories. Services should express business rules and coordinate repositories/events.

Prefer constructor injection. Do not use service locator patterns or direct `new Service()` calls.

Use `@nestjs/event-emitter` for cross-module reactions such as:

- `session.updated`
- `swipe.created`
- `match.created`

The realtime gateway should react to domain events instead of being called directly by business services.

## Authentication Model

MVP uses anonymous participants, not user accounts.

HTTP requests requiring a participant identity accept only the browser cookie set by session create/join:

```text
participantToken=<participantToken>
```

Session creation and join endpoints set the participant token in an HTTP-only cookie for browser clients. Frontend HTTP requests must include credentials, for example `credentials: 'include'`.

Socket.io clients connect to namespace:

```text
/sessions
```

and must rely on the same cookie. Socket.io clients should connect with `withCredentials: true`.

Only `tokenHash` is stored in the database. Never persist or log raw participant tokens.

## Public REST Flow

List TMDB movie genres:

```text
GET /api/v1/movies/genres
```

The genres response shape is:

```json
{
  "genres": [{ "id": 18, "name": "драма" }]
}
```

Genre IDs are TMDB numeric IDs. Preferences should send `genreIds`, not genre objects or slugs.

Create a room:

```text
POST /api/v1/sessions
```

Join a room:

```text
POST /api/v1/sessions/:inviteCode/join
```

Get the current session for the authenticated participant:

```text
GET /api/v1/sessions/current
```

Get selection readiness and participant preferences:

```text
GET /api/v1/sessions/:sessionId/selection-state
```

Update preferences:

```text
PATCH /api/v1/sessions/:sessionId/preferences
```

Preference payloads use this MVP shape:

```json
{
  "genreIds": [18, 35],
  "minRating": 7,
  "releaseYearFrom": 1990,
  "releaseYearTo": 2026
}
```

Get next movie:

```text
GET /api/v1/sessions/:sessionId/movies/next
```

Create swipe:

```text
POST /api/v1/sessions/:sessionId/swipes
```

The first movie liked by both participants automatically completes the room.
Read the final movie from `selection-state`, where it is returned as
`stage: "MATCHED"` with `matchedMovie`.

Leave a room:

```text
POST /api/v1/sessions/:sessionId/leave
```

## Testing Notes

Unit tests should mock repositories and external clients.

E2E tests may need permission to open a temporary local port when run inside sandboxed environments.

Do not require a real TMDB access token for unit tests. Mock `TmdbClient` instead.

Do not require a real PostgreSQL database for narrow service tests. Use repository mocks unless the test is explicitly an integration test.

## Code Style

- Keep files ASCII unless the existing file intentionally uses another charset.
- Use DTOs with `class-validator` for inbound API payloads.
- Return response shapes intentionally; do not leak Prisma internals from new endpoints.
- Keep module exports minimal. Export only providers that another module actually needs.
- Avoid circular module dependencies. If two modules need to react to each other, prefer events.
