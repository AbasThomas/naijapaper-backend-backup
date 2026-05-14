# NaijaPaper API


> **PRD Coverage:** This document covers the full NaijaPaper Product Requirements Document v2.0 scope — NestJS Backend · PostgreSQL · Redis · BullMQ · Gemini/Grok AI · Paystack · Termii · 2026

Nigeria's most intelligent exam preparation platform. Combines an exhaustive past-question bank, AI-powered adaptive tutoring in English and Pidgin, deep gamification, and full offline support — serving WAEC, JAMB, NECO, and professional exam candidates.

**Mission:** Help every Nigerian student pass their exam — whether they have data, electricity, or not.

---

## Table of Contents

1. [Tech Stack](#1-tech-stack)
2. [Architecture Overview](#2-architecture-overview)
3. [Prerequisites](#3-prerequisites)
4. [Getting Started](#4-getting-started)
5. [Environment Variables](#5-environment-variables)
6. [Module Reference](#6-module-reference)
7. [API Endpoint Reference](#7-api-endpoint-reference)
8. [Authentication](#8-authentication)
9. [Database](#9-database)
10. [Background Jobs (BullMQ)](#10-background-jobs-bullmq)
11. [WebSockets](#11-websockets)
12. [Offline Sync](#12-offline-sync)
13. [Payments & Webhooks](#13-payments--webhooks)
14. [Monetisation Model](#14-monetisation-model)
15. [MVP Roadmap — 12 Weeks](#15-mvp-roadmap--12-weeks)
16. [Deployment & DevOps](#16-deployment--devops)
17. [Security Checklist](#17-security-checklist)

---

## 1. Tech Stack

| Layer | Technology |
|---|---|
| Runtime | Node.js 20+ |
| Framework | NestJS 10 |
| Language | TypeScript 5 |
| Database | PostgreSQL 16 (via Prisma v7 + `@prisma/adapter-pg`) |
| Cache / Queues | Redis 7 (Upstash in production) |
| Job Queue | BullMQ via `@nestjs/bull` |
| ORM | Prisma v7 |
| AI Providers | Google Gemini 1.5 Flash · xAI Grok (configurable via `AI_PRIMARY_PROVIDER`) |
| Payments | Paystack |
| SMS OTP | Termii (Nigerian gateway) |
| Push Notifications | Firebase Admin SDK (FCM) |
| File Storage | Cloudflare R2 (S3-compatible) |
| WebSockets | Socket.io via `@nestjs/websockets` |
| PDF Generation | Puppeteer |
| Auth | JWT (access 15 min · refresh 30 days) + Google OAuth + Apple Sign-In |

---

## 2. Architecture Overview

```
src/
├── app.module.ts              # Root module — wires everything together
├── main.ts                    # Bootstrap: Swagger, CORS, validation pipe, global filter
├── prisma/
│   ├── prisma.module.ts
│   └── prisma.service.ts      # PrismaClient with @prisma/adapter-pg (Prisma v7)
├── common/
│   ├── decorators/            # @CurrentUser(), @Roles(), @Premium(), @Public()
│   ├── filters/               # GlobalExceptionFilter
│   └── guards/                # JwtAuthGuard, RolesGuard, SubscriptionGuard
├── gateways/
│   └── chat.gateway.ts        # Socket.io study group chat
├── modules/
│   ├── auth/                  # OTP, Google/Apple OAuth, JWT issuance
│   ├── users/                 # Profile, settings, FCM tokens, subjects
│   ├── subjects/              # Subject + topic catalogue, offline bundles
│   ├── questions/             # Question bank, full-text search, filters
│   ├── exams/                 # Mock creation, submission, scoring, review
│   ├── drills/                # Daily 5-question personalised micro-drills
│   ├── progress/              # Heatmap, accuracy tracking, XP, streaks
│   ├── ai/                    # Gemini/Grok proxy, SSE streaming, cache
│   ├── flashcards/            # Deck management, Leitner spaced repetition
│   ├── study-plans/           # AI-generated 30-day personalised plans
│   ├── community/             # Study groups, forum Q&A, live rooms
│   ├── notifications/         # FCM push via Firebase Admin SDK
│   ├── payments/              # Paystack transactions + webhook handler
│   ├── subscriptions/         # Plan management, quota enforcement
│   ├── gamification/          # XP, badges, leaderboard (Redis ZADD), challenges
│   ├── tracker/               # Exam dates, scholarships, BullMQ reminders
│   ├── parents/               # 6-digit PIN linking, read-only parent JWT
│   ├── admin/                 # Institution admin, bulk seats, cohort analytics
│   ├── reports/               # Puppeteer PDF generation → R2 upload
│   └── sync/                  # Offline sync conflict resolution
└── workers/
    ├── main.ts                # Separate worker process entry point
    ├── workers.module.ts
    ├── notification.worker.ts
    ├── study-plan.worker.ts
    ├── ai-moderation.worker.ts
    ├── ai-proctor.worker.ts
    └── study-plan.worker.ts
```

**Key design decisions:**
- **Prisma v7** — `datasource.url` lives in `prisma.config.ts`, not `schema.prisma`. The `pg.Pool` adapter is passed directly to `PrismaClient`.
- **Two processes** — `npm run start:dev` runs the HTTP API; `npm run start:worker` runs BullMQ processors in a separate process.
- **Redis dual role** — BullMQ job queues + leaderboard sorted sets (`ZADD`/`ZREVRANGE`) + OTP TTL storage.
- **SSE for AI** — AI responses stream via Server-Sent Events (`Observable` from NestJS `@Sse()`), not WebSockets.
- **WebSockets for chat** — Socket.io gateway handles real-time study group messaging and AI moderation.

---

## 3. Prerequisites

- **Node.js** v20+
- **PostgreSQL** 16 (local or managed — Railway/Supabase)
- **Redis** 7 (local or Upstash)
- A **Termii** account for SMS OTP (get API key at [termii.com](https://termii.com))
- A **Google Cloud** project with OAuth 2.0 credentials (for Google Sign-In)
- A **Paystack** account (test keys work for local dev)
- A **Firebase** project with a service account (for FCM push)
- A **Gemini** API key from [Google AI Studio](https://aistudio.google.com)

For local development, PostgreSQL and Redis can be run via Docker:

```bash
docker compose up db redis -d
```

---

## 4. Getting Started

```bash
# 1. Install dependencies
npm install

# 2. Set up environment variables
cp .env.example .env
# Edit .env and fill in all required values (see Section 5)

# 3. Generate Prisma client (required after every schema change)
npx prisma generate

# 4. Run database migrations
npm run prisma:migrate

# 5. Seed the database (subjects, topics, sample questions, achievements)
npm run prisma:seed

# 6. Start the API server (watch mode)
npm run start:dev

# 7. Start the background worker process (separate terminal)
npm run start:worker
```

The API will be available at `http://localhost:3000`.  
Swagger docs are at `http://localhost:3000/api`.

### Available Scripts

| Script | Description |
|---|---|
| `npm run start:dev` | Start API in watch mode |
| `npm run start:worker` | Start BullMQ worker process |
| `npm run build` | Compile TypeScript to `dist/` |
| `npm run start:prod` | Run compiled API (`dist/main`) |
| `npm run prisma:generate` | Regenerate Prisma client |
| `npm run prisma:migrate` | Run pending migrations (`prisma migrate dev`) |
| `npm run prisma:seed` | Seed database with initial data |
| `npm run prisma:studio` | Open Prisma Studio GUI |
| `npm run lint` | ESLint with auto-fix |
| `npm test` | Run Jest test suite |

---

## 5. Environment Variables

Copy `.env.example` to `.env` and fill in every value before running the app.

### App

| Variable | Description | Example |
|---|---|---|
| `NODE_ENV` | Runtime environment | `development` |
| `PORT` | HTTP port | `3000` |
| `APP_URL` | Public base URL | `http://localhost:3000` |

### Database

| Variable | Description | Example |
|---|---|---|
| `DATABASE_URL` | PostgreSQL connection string | `postgresql://naija:secret@localhost:5432/naijapaper` |

### Redis

| Variable | Description | Example |
|---|---|---|
| `REDIS_URL` | Redis connection string | `redis://localhost:6379` |

### JWT

| Variable | Description | Example |
|---|---|---|
| `JWT_ACCESS_SECRET` | Secret for signing access tokens | `a-long-random-string` |
| `JWT_REFRESH_SECRET` | Secret for signing refresh tokens | `another-long-random-string` |
| `JWT_ACCESS_EXPIRES_IN` | Access token TTL | `15m` |
| `JWT_REFRESH_EXPIRES_IN` | Refresh token TTL | `30d` |

### Termii (SMS OTP)

| Variable | Description |
|---|---|
| `TERMII_API_KEY` | API key from Termii dashboard |
| `TERMII_SENDER_ID` | SMS sender name (e.g. `NaijaPaper`) |
| `TERMII_BASE_URL` | `https://api.ng.termii.com/api` |

> **Dev shortcut:** When `NODE_ENV=development`, OTPs are logged to the console instead of being sent via SMS. No Termii key needed for local dev.

### Google OAuth

| Variable | Description |
|---|---|
| `GOOGLE_CLIENT_ID` | OAuth 2.0 client ID |
| `GOOGLE_CLIENT_SECRET` | OAuth 2.0 client secret |

### Apple OAuth

| Variable | Description |
|---|---|
| `APPLE_CLIENT_ID` | Apple Services ID |
| `APPLE_TEAM_ID` | Apple Developer Team ID |
| `APPLE_KEY_ID` | Sign In with Apple key ID |
| `APPLE_PRIVATE_KEY` | Private key (.p8 contents) |

### AI Providers

| Variable | Description | Example |
|---|---|---|
| `GEMINI_API_KEY` | Google Gemini API key | — |
| `GEMINI_MODEL` | Model name | `gemini-1.5-flash` |
| `GROK_API_KEY` | xAI Grok API key | — |
| `GROK_BASE_URL` | Grok API base URL | `https://api.x.ai/v1` |
| `GROK_MODEL` | Model name | `grok-beta` |
| `AI_PRIMARY_PROVIDER` | Which provider to use | `gemini` or `grok` |
| `FREE_AI_QUERIES_PER_DAY` | Daily AI query limit for free users | `5` |
| `PREMIUM_AI_QUERIES_PER_DAY` | Daily limit for premium users | `999999` |

### Paystack

| Variable | Description |
|---|---|
| `PAYSTACK_SECRET_KEY` | Secret key (`sk_live_...` or `sk_test_...`) |
| `PAYSTACK_PUBLIC_KEY` | Public key (`pk_live_...` or `pk_test_...`) |
| `PAYSTACK_WEBHOOK_SECRET` | Used to verify HMAC-SHA512 webhook signatures |
| `PAYSTACK_BASE_URL` | `https://api.paystack.co` |

### Firebase (FCM)

| Variable | Description |
|---|---|
| `FIREBASE_PROJECT_ID` | Firebase project ID |
| `FIREBASE_PRIVATE_KEY` | Service account private key (include `\n` newlines) |
| `FIREBASE_CLIENT_EMAIL` | Service account email |

### Cloudflare R2

| Variable | Description |
|---|---|
| `R2_ACCOUNT_ID` | Cloudflare account ID |
| `R2_ACCESS_KEY_ID` | R2 access key |
| `R2_SECRET_ACCESS_KEY` | R2 secret key |
| `R2_BUCKET_NAME` | Bucket name (e.g. `naijapaper`) |
| `R2_PUBLIC_URL` | Public CDN URL for the bucket |

### Rate Limiting

| Variable | Description | Default |
|---|---|---|
| `THROTTLE_TTL` | Window in seconds | `60` |
| `THROTTLE_LIMIT` | Max requests per window per user | `100` |

---

## 6. Module Reference

### `auth`
Handles all authentication flows. Phone OTP via Termii (stored in-memory in dev, Redis in production with 5-minute TTL). Google OAuth verifies the `id_token` against Google's tokeninfo endpoint. Apple OAuth decodes the JWT. On success, issues a short-lived access token (15 min) and a long-lived refresh token (30 days). Also creates a default `Subscription` record for new users.

### `users`
User profile management. Handles `PATCH /users/me` (name, school, state, exam target, exam date, language preference), avatar upload to R2, FCM token registration, and subject selection. Also exposes the AI quota endpoint which counts today's `AiMessage` records.

### `subjects`
Subject and topic catalogue. Returns subjects with download size and version hash for offline bundle management. The `/bundle` endpoint returns a ZIP of questions, notes, and cached AI responses for a subject.

### `questions`
Full question bank with filtering by subject, topic, year, difficulty, and type (MCQ/Theory). Supports full-text search. Questions include English and Pidgin explanations, image URLs, and correct answer.

### `exams`
Mock exam lifecycle. `POST /exams/create` selects questions weighted by year, difficulty distribution, and the user's weak topics. `POST /exams/:id/submit` scores answers, calculates percentile, awards XP, and enqueues the AI proctor analysis job. `GET /exams/:id/review` returns questions with correct answers and lazy AI explanations.

### `drills`
Daily micro-drill generation. `GET /drills/today` returns 5 personalised questions targeting the user's weakest topics. `POST /drills/complete` updates streak and banks XP. The BullMQ `daily-drills` cron job pre-generates drills at 06:00 WAT for all active users.

### `progress`
Tracks per-topic accuracy, attempt counts, and last-attempted timestamps. Powers the heatmap (`GET /progress/heatmap`) which returns mastery percentages per topic, colour-coded red (<40%) → amber (40–70%) → green (>70%). Also aggregates overall stats for the dashboard summary.

### `ai`
Proxies requests to Gemini or Grok (controlled by `AI_PRIMARY_PROVIDER`). Injects a Pidgin-tuned system prompt when `lang=pidgin`. Streams responses via Server-Sent Events (`Observable<MessageEvent>`). Caches explanations in `ai_explanation_cache` table to avoid redundant API calls. Also handles AI chat sessions and AI proctor post-exam analysis.

**Pidgin system prompt:**
> "You are a patient Naija teacher. Explain in simple Nigerian Pidgin English. Use common Nigerian examples. Be encouraging."

### `flashcards`
Deck management and Leitner-box spaced repetition scheduling. AI can auto-generate cards from a topic or question set. Cards track `interval_days`, `ease_factor`, `due_date`, and `repetitions`. The Flutter app syncs review ratings (Again/Hard/Good/Easy) back to NestJS.

### `study-plans`
AI-generated 30-day personalised study plans tied to the user's exam date and weak topics. `POST /study-plans/regenerate` recalculates the plan based on latest performance. Individual tasks can be marked complete via `PATCH /study-plans/me/tasks/:id`.

### `community`
Study groups (real-time Socket.io chat), peer Q&A forum (threaded, upvote/downvote, AI-verified answers), and live study rooms. Group messages are persisted to `group_messages`. The AI moderation BullMQ worker checks each message for factual errors and posts a correction tagged "AI Fact Check" if needed.

### `notifications`
FCM push notification delivery via Firebase Admin SDK. Notification types: `STREAK_ALERT`, `EXAM_REMINDER`, `LEADERBOARD_CHANGE`, `COMMUNITY_REPLY`, `SUBSCRIPTION`, `CHALLENGE`, `REFERRAL`, `SYSTEM`. Notifications are persisted to the `notifications` table and can be marked as read.

### `payments`
Initiates Paystack transactions and returns the `authorization_url` for the Flutter WebView. The `POST /webhooks/paystack` endpoint verifies the HMAC-SHA512 signature before processing any event. On `charge.success`, activates the subscription and sends an FCM push notification.

### `subscriptions`
Manages subscription plans and status. Enforces AI query quotas via `SubscriptionGuard`. Plans: `FREE`, `MONTHLY`, `THREE_MONTH`, `ANNUAL`, `FAMILY`, `INSTITUTION`.

### `gamification`
XP system, streak management, badge unlocking, and leaderboard. Leaderboard uses Redis sorted sets (`ZADD`/`ZREVRANGEBYSCORE`) for O(log N) ranking. Scoped by national, state, or exam type. Weekly challenges with BullMQ reset every Monday 00:00 WAT.

### `tracker`
Centralised board for exam registration windows, exam days, results dates, and scholarship deadlines. `POST /tracker/reminders` creates BullMQ delayed jobs that fire FCM pushes at 30 days, 7 days, 1 day, and morning-of.

### `parents`
Parent linking via a 6-digit PIN (24-hour expiry). `POST /parents/join` issues a read-only JWT scoped to a single student's data. The parent dashboard exposes streak, mock scores, heatmap, and activity log — but cannot modify any student data.

### `admin`
Institution admin features. Bulk seat management, CSV student import, aggregate cohort analytics, and broadcast messaging. Protected by `RolesGuard` requiring `INSTITUTION_ADMIN` or `SUPER_ADMIN` role.

### `reports`
On-demand PDF generation using Puppeteer. Renders an HTML template with the student's progress data, uploads the PDF to Cloudflare R2, and returns a presigned download URL. Used for parent progress reports and institution cohort exports.

### `sync`
Offline sync conflict resolution. `POST /sync/batch` accepts an array of queued actions (`ANSWER`, `PROGRESS`, `FLASHCARD_REVIEW`, `DRILL_COMPLETE`) from the Flutter app's local Drift database. Applies them server-side using last-write-wins per question, recalculates XP, and returns the authoritative server state.

---

## 7. API Endpoint Reference

All endpoints require a `Bearer` JWT in the `Authorization` header unless marked **public**.

### Auth (public)

| Method | Endpoint | Description |
|---|---|---|
| POST | `/auth/send-otp` | Send OTP SMS to phone via Termii |
| POST | `/auth/verify-otp` | Verify OTP → returns `accessToken` + `refreshToken` |
| POST | `/auth/google` | Google `id_token` → returns tokens |
| POST | `/auth/apple` | Apple `id_token` → returns tokens |
| POST | `/auth/refresh` | Exchange refresh token → new access token |
| POST | `/auth/logout` | Invalidate refresh token |

### Users & Profile

| Method | Endpoint | Description |
|---|---|---|
| GET | `/users/me` | Current user profile + subscription + AI quota |
| PATCH | `/users/me` | Update name, school, state, exam target, exam date, language |
| POST | `/users/me/avatar` | Upload avatar → stored in R2, returns URL |
| POST | `/users/me/fcm-token` | Register FCM push token |
| GET | `/users/me/ai-quota` | Daily AI query count remaining |
| POST | `/users/me/subjects` | Set user's selected subjects |

### Subjects & Questions

| Method | Endpoint | Description |
|---|---|---|
| GET | `/subjects` | All subjects with download size and version hash |
| GET | `/subjects/:id/bundle` | Download offline ZIP bundle |
| GET | `/questions` | Filter: `subject`, `topic`, `year`, `difficulty`, `q` (search) |
| GET | `/questions/:id` | Single question with options, answer, explanations |

### Exams & Drills

| Method | Endpoint | Description |
|---|---|---|
| POST | `/exams/create` | Create exam session (type, subjects, count, timed) |
| GET | `/exams/:id` | Get exam session state (for app restart recovery) |
| POST | `/exams/:id/submit` | Submit answers → score, percentile, XP |
| GET | `/exams/:id/results` | Full results breakdown |
| GET | `/exams/:id/review` | Question-by-question review with correct answers |
| GET | `/exams/recent` | User's last 10 exam sessions |
| GET | `/drills/today` | Today's 5 personalised drill questions |
| POST | `/drills/complete` | Submit drill → update streak + XP |

### AI & Study Coach

| Method | Endpoint | Description |
|---|---|---|
| GET | `/ai/explain/:questionId?lang=` | **SSE stream** — explain question in `en` or `pidgin` |
| GET | `/ai/chats` | List user's AI chat sessions |
| POST | `/ai/chats` | Create new AI chat session |
| POST | `/ai/chats/:id/messages` | **SSE stream** — send message, receive streamed response |
| GET | `/ai/proctor-analysis/:sessionId` | AI proctor post-exam "what went wrong" report |
| POST | `/ai/flashcards/generate` | Generate flashcard deck from topic or question set |

### Progress & Gamification

| Method | Endpoint | Description |
|---|---|---|
| GET | `/progress/heatmap?subject=` | Topic mastery heatmap for a subject |
| GET | `/progress/summary` | Overall stats: XP, streak, accuracy, rank |
| GET | `/leaderboard?scope=&exam=` | Ranked XP leaderboard (national / state / exam) |
| GET | `/achievements` | All achievements with earned/locked status |
| GET | `/achievements/progress` | Progress towards locked achievements |
| GET | `/challenges/active` | Current week's active challenges |
| POST | `/challenges/:id/join` | Join a challenge |

### Community

| Method | Endpoint | Description |
|---|---|---|
| GET | `/groups` | Study groups (filter by exam/subject) |
| POST | `/groups` | Create new group (premium) |
| GET | `/groups/:id/messages?cursor=` | Paginated message history |
| GET | `/forums/questions` | Paginated forum questions with filters |
| POST | `/forums/questions` | Post a new forum question |
| GET | `/forums/questions/:id` | Question detail with threaded answers |
| POST | `/forums/questions/:id/answers` | Post an answer |
| POST | `/forums/answers/:id/vote` | Upvote or downvote |
| GET | `/live-rooms/upcoming` | Upcoming live study room sessions |

### Payments & Subscriptions

| Method | Endpoint | Description |
|---|---|---|
| GET | `/subscriptions/plans` | All plans with pricing |
| POST | `/subscriptions/initiate` | Initiate Paystack transaction → `authorization_url` |
| POST | `/webhooks/paystack` | **Public** — Paystack event webhook (HMAC-SHA512 verified) |
| GET | `/subscriptions/me` | Current subscription details |
| POST | `/referrals/apply` | Apply referral code → credit both users |

### Parents, Tracker & Sync

| Method | Endpoint | Description |
|---|---|---|
| POST | `/parents/invite` | Generate 6-digit PIN for parent linking |
| POST | `/parents/join` | Link parent to student via PIN |
| GET | `/parents/students/:id/summary` | Parent view: streak, mocks, weak topics |
| GET | `/parents/students/:id/heatmap` | Parent view: read-only heatmap |
| GET | `/tracker/exams` | Upcoming exam dates |
| GET | `/tracker/scholarships?state=` | Scholarship list (optionally state-filtered) |
| POST | `/tracker/reminders` | Set BullMQ reminder jobs for an event |
| POST | `/sync/batch` | Sync offline queue of answers and progress |
| POST | `/reports/generate` | Generate PDF report → returns R2 download URL |

---

## 8. Authentication

### Flow Overview

```
Phone OTP:
  POST /auth/send-otp  →  Termii SMS (or console log in dev)
  POST /auth/verify-otp  →  { accessToken, refreshToken, userId }

Google OAuth:
  POST /auth/google  { idToken }  →  verify via Google tokeninfo  →  tokens

Apple OAuth:
  POST /auth/apple  { idToken, fullName }  →  decode JWT  →  tokens
```

### Token Strategy

| Token | TTL | Storage (Flutter) | Usage |
|---|---|---|---|
| Access token | 15 minutes | `flutter_secure_storage` | `Authorization: Bearer <token>` on every request |
| Refresh token | 30 days | `flutter_secure_storage` | `POST /auth/refresh` when access token expires |

The Flutter Dio interceptor catches `401` responses, automatically calls `/auth/refresh`, updates the stored token, and retries the original request transparently.

### New User Registration

On first successful OTP/OAuth verification, the backend:
1. Creates a `User` record with a unique `referralCode`
2. Creates a default `Subscription` record (`plan: FREE, status: ACTIVE`)
3. Returns tokens

### Guards

| Guard | Applied to |
|---|---|
| `JwtAuthGuard` | All routes globally (use `@Public()` to opt out) |
| `RolesGuard` | Admin routes — checks `UserRole` enum |
| `SubscriptionGuard` | Premium features — checks `SubscriptionStatus` |

---

## 9. Database

### Prisma v7 Setup

Prisma v7 removed `url` from the `datasource` block in `schema.prisma`. The connection URL now lives in `prisma.config.ts` at the project root:

```typescript
// prisma.config.ts
import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: process.env.DATABASE_URL! },
});
```

`PrismaClient` is instantiated with the `@prisma/adapter-pg` driver adapter (required in v7 for PostgreSQL):

```typescript
// src/prisma/prisma.service.ts
import * as pg from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
super({ adapter } as any);
```

### Key Entities

| Table | Purpose |
|---|---|
| `users` | Core user record — profile, XP, streak, subscription status |
| `subjects` | Subject catalogue with exam type tags and offline bundle metadata |
| `topics` | Topics per subject with syllabus position |
| `questions` | Full question bank — MCQ and Theory, English + Pidgin explanations |
| `exam_sessions` | Mock exam instances with config, answers JSON, score, percentile |
| `exam_answers` | Per-question answer records linked to a session |
| `user_progress` | Per-topic accuracy and attempt counts (powers the heatmap) |
| `flashcard_decks` / `flashcard_cards` | Spaced repetition decks with Leitner scheduling fields |
| `study_plans` / `study_tasks` | AI-generated 30-day plans with per-day task breakdown |
| `ai_chats` / `ai_messages` | Conversation history for the AI Study Coach |
| `ai_explanation_cache` | Cached AI explanations per question per language |
| `groups` / `group_messages` | Study group chat rooms and message history |
| `forum_questions` / `forum_answers` | Peer Q&A forum with votes and AI-verified flag |
| `subscriptions` | User subscription plan, status, and Paystack codes |
| `notifications` | In-app notification records |
| `achievements` / `user_achievements` | Badge definitions and earned records |
| `challenges` / `challenge_entries` | Weekly themed challenges with progress tracking |
| `tracker_events` / `user_reminders` | Exam/scholarship deadlines and BullMQ reminder job IDs |
| `parent_links` | 6-digit PIN linking parents to students |
| `sync_queue` | Offline action queue — synced flag tracks what's been processed |
| `bookmarks` | User-bookmarked questions |
| `referrals` | Referral sender/receiver pairs with credit tracking |
| `daily_drills` | Pre-generated daily drill sets per user per date |

### Common Commands

```bash
npx prisma generate          # Regenerate client after schema changes
npm run prisma:migrate       # Apply pending migrations (creates migration files)
npm run prisma:seed          # Seed subjects, topics, sample questions, achievements
npm run prisma:studio        # Open Prisma Studio at http://localhost:5555
npx prisma migrate reset     # ⚠️ Drop and recreate DB (dev only)
```

---

## 10. Background Jobs (BullMQ)

Workers run in a **separate process** (`npm run start:worker` → `src/workers/main.ts`). They connect to the same Redis instance as the API.

| Job Name | Trigger | What It Does |
|---|---|---|
| `daily-drills` | Cron: 06:00 WAT daily | Generates 5 personalised questions per active user based on weak topics. Stores in Redis cache for instant `GET /drills/today` response. |
| `exam-reminders` | Delayed — set when user pins an event | Fires FCM push notifications at 30 days, 7 days, 1 day, and morning-of the exam/deadline. |
| `ai-proctor-analysis` | Immediately after `POST /exams/:id/submit` | Calls Gemini/Grok to generate a "what went wrong" narrative. Stores result in DB for `GET /ai/proctor-analysis/:sessionId`. |
| `study-plan-generation` | After first login + after each mock submission | Calls AI to regenerate the user's personalised 30-day study plan based on latest performance and exam date. |
| `leaderboard-reset` | Cron: Monday 00:00 WAT | Archives weekly top-10 winners, clears Redis leaderboard sorted sets. |
| `report-generation` | On-demand via `POST /reports/generate` | Puppeteer renders an HTML progress report template → PDF → uploads to Cloudflare R2 → returns presigned URL. |
| `ai-moderation` | Per chat message in study groups | Checks message content for factual errors via AI. If an error is detected, posts a correction in the group tagged "AI Fact Check". |
| `sync-processor` | `POST /sync/batch` from reconnecting Flutter clients | Processes batched offline actions (answers, progress, flashcard reviews, drill completions). Handles conflicts with last-write-wins per question. |

### Queue Names

Queues are registered in each module's `BullModule.registerQueue()` call. The worker process imports `WorkersModule` which registers all processors.

---

## 11. WebSockets

The `ChatGateway` (`src/gateways/chat.gateway.ts`) uses Socket.io via `@nestjs/websockets`.

### Namespace: `/groups`

| Event (client → server) | Payload | Description |
|---|---|---|
| `joinRoom` | `{ groupId: string }` | Join a study group room |
| `sendMessage` | `{ groupId, text, type? }` | Send a message to the room |
| `leaveRoom` | `{ groupId: string }` | Leave the room |

| Event (server → client) | Payload | Description |
|---|---|---|
| `message` | Message object | New message broadcast to all room members |
| `userJoined` | `{ userId, name }` | Member joined notification |
| `aiFactCheck` | Correction message | AI moderation correction posted to room |

### Connection

The JWT is passed as a header on connection. The gateway validates it via `JwtAuthGuard` on the `handleConnection` hook.

```javascript
// Flutter client example
final socket = io('https://api.naijapaper.com', OptionBuilder()
  .setTransports(['websocket'])
  .setExtraHeaders({'Authorization': 'Bearer $token'})
  .build());

socket.emit('joinRoom', { 'groupId': groupId });
socket.on('message', (data) => handleNewMessage(data));
```

---

## 12. Offline Sync

NaijaPaper is offline-first. The Flutter app (Drift SQLite) queues all writes locally and syncs when connectivity is restored.

### Sync Actions

| Action | Description |
|---|---|
| `ANSWER` | Exam or drill answer submitted offline |
| `PROGRESS` | Topic progress update |
| `FLASHCARD_REVIEW` | Flashcard rating (Again/Hard/Good/Easy) |
| `DRILL_COMPLETE` | Drill session completion |

### Sync Endpoint

```
POST /sync/batch
Body: { records: SyncRecord[] }
Response: { syncedIds: string[], serverProgress: ProgressUpdate[] }
```

### Conflict Resolution

Last-write-wins per question. The server applies all queued actions in chronological order, recalculates XP and streak, and returns the authoritative state. The Flutter app updates its local Drift DB with the server response.

---

## 13. Payments & Webhooks

### Payment Flow

```
1. Flutter: POST /subscriptions/initiate  →  { authorization_url }
2. Flutter: open authorization_url in WebView (Paystack checkout)
3. User completes payment (card / bank transfer / USSD / mobile money)
4. Paystack: POST /webhooks/paystack  →  NestJS verifies signature
5. NestJS: activates subscription, sends FCM push, updates user quota
6. Flutter: GET /users/me  →  subscription status updated, content unlocks
```

### Webhook Verification

The webhook handler verifies the `x-paystack-signature` header using HMAC-SHA512 with `PAYSTACK_WEBHOOK_SECRET` before processing any event. **Never skip this check.**

```typescript
const hash = crypto
  .createHmac('sha512', process.env.PAYSTACK_WEBHOOK_SECRET)
  .update(rawBody)
  .digest('hex');

if (hash !== req.headers['x-paystack-signature']) {
  throw new UnauthorizedException('Invalid webhook signature');
}
```

### Handled Webhook Events

| Event | Action |
|---|---|
| `charge.success` | Activate subscription, send FCM push |
| `subscription.disable` | Set subscription status to `CANCELLED` |
| `invoice.payment_failed` | Set status to `EXPIRED`, notify user |

---

## 14. Monetisation Model

### Free Tier

- 2 subjects: English Language + Mathematics
- 5 AI queries per day
- Daily drills, streaks, leaderboard participation
- Basic mock exams (up to 40 questions)
- Community read-only access
- Scholarship tracker (view only, no reminders)

### Premium Plans

| Plan | Price | Key Extras |
|---|---|---|
| Monthly | ₦2,000/mo | All subjects, unlimited AI, full mocks, offline downloads, no ads, advanced analytics |
| 3-Month | ₦5,000 | All Monthly benefits — 17% saving |
| Annual | ₦15,000/yr | All Monthly benefits — 38% saving — priority support |
| Family | ₦25,000/yr | 4 student accounts + 2 parent dashboards |
| Institution | Custom | Bulk seats, admin dashboard, cohort analytics, SLA support |

### Additional Revenue Streams

- **Referral credits** — both parties unlock 1 subject or 10 AI queries (viral growth driver)
- **Scholarship affiliate fees** — revenue share from application portals
- **Sponsored exam prep bundles** — branded question packs from publishers
- **Premium parent reports** — enhanced PDF analytics (₦500 one-time)
- **Tutoring marketplace** — v2 roadmap, 15% commission

---

## 15. MVP Roadmap — 12 Weeks

### Phase 1: Core Engine (Weeks 1–4)
Goal: A working app students can actually use to prepare for exams.

| Week | Deliverables |
|---|---|
| 1 | NestJS setup, Prisma schema, PostgreSQL + Redis, JWT auth, Termii OTP, Flutter project with GoRouter + Riverpod + Dio |
| 2 | Question bank seeding (5 subjects), `GET /questions` with filters, Flutter: Question Bank Browser |
| 3 | `POST /exams/create` + `/submit`, exam scoring, Flutter: Mock Setup + Active Exam + Results + Review, Drift answer persistence |
| 4 | `GET /ai/explain` SSE, Gemini + Pidgin prompt, Flutter: AI Explanation Drawer, Paystack integration, Paywall screen |

### Phase 2: Engagement Layer (Weeks 5–8)
Goal: Retention — users open the app every day.

| Week | Deliverables |
|---|---|
| 5 | Heatmap calculation, Flutter: Heatmap screen, BullMQ daily drill job, Flutter: Drill screen |
| 6 | XP system, streak logic, badges, Redis leaderboard, Flutter: Dashboard with streak ring + leaderboard peek |
| 7 | Parent linking (6-digit PIN), parent JWT, Flutter: Parent Dashboard, PDF reports (Puppeteer + R2) |
| 8 | Offline content download (Drift + file system), Sync module, Flutter: Offline manager + sync status |

### Phase 3: Community & Intelligence (Weeks 9–12)
Goal: Network effects — students bringing students.

| Week | Deliverables |
|---|---|
| 9 | Socket.io ChatGateway, group message persistence, AI moderation worker, Flutter: Community Hub + Study Group Chat |
| 10 | AI Study Coach full chat (SSE), voice mode, Flutter: AI Tutor Home + Chat Screen |
| 11 | Adaptive difficulty engine, 30-day study plan generation, Leitner flashcards, Flutter: Study Plan + Flashcard screens |
| 12 | Tracker module, BullMQ reminder jobs, Referral system, Challenge system, Forum Q&A, polish pass |

### Post-Launch v1.1 (4–8 weeks after launch)
- Yoruba, Igbo, and Hausa UI localisation
- Live Study Rooms (Agora/LiveKit voice)
- AI Proctor Simulator full implementation
- Institution Admin Dashboard
- Career Path Explorer
- Performance: question pre-caching, image lazy loading, startup time optimisation

---

## 16. Deployment & DevOps

### Environment Strategy

| Environment | Purpose |
|---|---|
| Development | Local Docker Compose: NestJS + PostgreSQL + Redis. `.env` for secrets. |
| Staging | Railway project (staging env). Mirrors production. Used for QA + beta testers. Seeded with anonymised data. |
| Production | Railway project (prod env). Separate PostgreSQL with daily backups. Upstash Redis. Cloudflare R2 for assets. |

### Docker (Local Dev)

```yaml
# docker-compose.yml
services:
  api:
    build: .
    ports: ['3000:3000']
    env_file: .env
    depends_on: [db, redis]

  worker:
    build: .
    command: node dist/workers/main
    env_file: .env
    depends_on: [db, redis]

  db:
    image: postgres:16-alpine
    environment:
      POSTGRES_DB: naijapaper
      POSTGRES_USER: naija
      POSTGRES_PASSWORD: secret
    ports: ['5432:5432']

  redis:
    image: redis:7-alpine
    ports: ['6379:6379']
```

```bash
# Start only the infrastructure (DB + Redis), run NestJS locally
docker compose up db redis -d
npm run start:dev
```

### GitHub Actions CI/CD

On push to `main`:
1. Run `npm ci && npm test`
2. Build Docker image
3. Deploy API to Railway (`railway up --service api`)
4. Build Flutter app bundle (`flutter build appbundle`)
5. Upload to Google Play Store

### Infrastructure Stack

| Component | Provider |
|---|---|
| NestJS API | Railway (Lagos-adjacent region for low latency) |
| Worker Process | Railway (same project, separate service) |
| PostgreSQL | Railway PostgreSQL or Supabase (managed, auto-backups) |
| Redis | Upstash (serverless, pay-per-request) |
| File Storage | Cloudflare R2 (zero egress fees — critical for Nigerian bandwidth costs) |
| Push Notifications | Firebase Admin SDK (FCM) |
| SMS OTP | Termii (~₦3/SMS, better Nigeria carrier delivery than Twilio) |
| Email | Resend or AWS SES |
| Error Monitoring | Sentry |
| Uptime Monitoring | Better Uptime |

---

## 17. Security Checklist

- All secrets in environment variables — never committed to Git
- Paystack webhook verified with HMAC-SHA512 signature before processing
- JWT access tokens expire in 15 minutes; refresh tokens in 30 days
- Rate limiting: 100 requests/minute per user (`ThrottlerModule`)
- SQL injection protection via Prisma's parameterised queries
- AI responses cached — never re-call API for the same question (cost + security)
- CORS restricted to app bundle ID + staging domain
- Cloudflare R2 presigned URLs for file access — no public bucket
- Parent JWT has read-only scopes — cannot modify student data
- Admin JWT requires `INSTITUTION_ADMIN` or `SUPER_ADMIN` role (`RolesGuard`)
- `NODE_ENV=development` logs OTPs to console instead of sending SMS — never deploy with this in production

---

*NaijaPaper PRD v2.0 — NestJS + Flutter — 2026*
