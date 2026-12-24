# Findly

A full-stack e-commerce project with a **primary focus on the backend**. A Next.js frontend is included to consume the API.

## Architecture
```
Browser ──▶ Next.js (frontend) :3001
   │
   └──────▶ nginx :8080 ──▶ NestJS API :3000 ──▶ PostgreSQL + MongoDB
```

## Backend (core)
- NestJS (TypeScript)
- PostgreSQL + pgvector via Prisma
- MongoDB via Mongoose
- Redis (runs in Docker Compose, not yet used by the code)
- Swagger for API documentation

Done:
- [x] Environment variable validation at startup
- [x] helmet, CORS whitelist, ValidationPipe
- [x] Unified error response format
- [x] `/health` check for PostgreSQL and MongoDB
- [x] Docker Compose and nginx reverse proxy with rate limiting

Planned:
- [ ] Users and authentication
- [ ] Products, categories, inventory
- [ ] Orders, reviews, reports
- [ ] AI search

## Frontend
- Next.js 16 and React 19 (currently the starter scaffold)
- Has a Dockerfile, but is not part of Docker Compose yet

## Infrastructure
- Docker Compose, nginx
- CI/CD (not set up yet)

## Prerequisites
- Node.js 22 or later
- Docker Desktop
- Free ports: 3000, 3001, 5432, 6379, 8080, 27017

## Getting started
1. Create the env files, then set the same passwords in both:
   ```bash
   cp .env.example .env
   cp backend/.env.example backend/.env
   ```
2. Start the backend and databases:
   ```bash
   docker compose up -d --build
   ```
3. Create the database tables:
   ```bash
   cd backend
   npm ci
   npx prisma migrate deploy --config prisma7.config.ts
   ```
4. Verify: http://localhost:8080/health should return `"status":"ok"`.

## URLs
| Service | URL |
|---|---|
| Frontend (dev server) | http://localhost:3001 |
| API via nginx | http://localhost:8080/api |
| API direct | http://localhost:3000/api |
| Swagger | http://localhost:3000/api/docs |
| Health | http://localhost:3000/health |

## Development with hot reload
Run these from the project root.

Backend:
```bash
docker compose up -d postgres mongo redis
docker compose stop backend nginx
cd backend
npm ci
npm run prisma:generate
npm run start:dev
```

Frontend (in another terminal):
```bash
cd frontend
npm ci
npm run dev -- -p 3001
```

## Project structure
```
backend/    NestJS API
frontend/   Next.js app
nginx/      Reverse proxy config
```