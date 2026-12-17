# WatchTrack

WatchTrack is a full-stack personal media tracker for organizing movies, TV shows, and anime, recording episode progress, and reviewing watching habits in one place.

The application currently runs as a single-user system. User-owned data is stored through dedicated relationships, so authentication and multi-user support can be added later without redesigning the core data model.

## Table of contents

- [Features](#features)
- [Technology stack](#technology-stack)
- [Requirements](#requirements)
- [Quick start](#quick-start)
- [Running the services separately](#running-the-services-separately)
- [Environment variables](#environment-variables)
- [Database management](#database-management)
- [Importing TV Time data](#importing-tv-time-data)
- [Testing](#testing)
- [Project structure](#project-structure)
- [Production and Azure notes](#production-and-azure-notes)

## Features

### Personal home and quick search

- Cinematic spotlight featuring up to six currently watched titles, ordered by the latest episode activity
- One-click next-episode tracking, live progress, and direct links to title details
- Seven-day activity chart with clickable days and a consecutive-day streak
- Watchlist suggestions based on genres you personally rated at least 7/10, with visible recommendation reasons
- Time and media-type filters for tonight's picks; shows and anime use one episode's runtime
- A compact 45-day release preview that excludes episodes already marked watched
- Global library search with `Ctrl+K` (`Cmd+K` on macOS), arrow-key navigation, Enter, and Escape
- Direct navigation to library titles, page shortcuts, and a handoff to Discover for online searches

Suggestions use your existing library, not an external AI service, and require no new API key. Unknown runtimes are only included when no time limit is selected. Activity represents dated watch records, including bulk marks; it is not a session-duration log. Episode activity days use UTC, matching the history filters, while movie entries retain their selected calendar date. Undated imported progress contributes to totals but not daily activity or streaks. A streak remains active through today when the most recent active day was yesterday.

### Library and progress tracking

- Separate media types for movies, TV shows, and anime
- Watching, Watchlist, Completed, Dropped, and Rewatching statuses
- Dedicated pages for currently watching, watchlist, and completed titles
- Remove titles directly from a library card's status menu, with confirmation before removal
- Alphabetical title sorting
- Persistent favorites with a dedicated Favorites page
- Season- and episode-level progress for TV shows and anime
- Single-episode, full-season, and full-title bulk progress controls
- One-click action for marking the next episode as watched from the dashboard
- Filter-aware random picker for choosing what to watch next from the watchlist
- Automatic move to Completed when every episode has been watched
- Automatic episode completion when a title is manually set to Completed

### Ratings and personal records

- Episode ratings from 1 to 10 and optional short notes
- Automatic season and title rating averages
- Movie rating, watch date, rewatch count, and review fields
- Chronological watch history for movies and episodes
- Date filtering through a custom black-and-orange calendar with daily activity counts

### Search, upcoming releases, and statistics

- Live TMDB artwork for movies and TV shows, including older TV Time imports with missing posters
- On-demand movie/TV detail descriptions and metadata from TMDB, without overwriting personal records
- Movie and TV search through TMDB
- TMDB anime discovery and search for Japanese animated TV series
- Image-led discovery categories and one-tap franchise collections
- Upcoming episode view for followed titles
- Watched episode and movie totals
- Total watch time and average rating
- Genre, media type, and watch-status distributions
- Yearly watch activity

### Interface

- Dark and light themes
- Turkish and English language options
- Responsive layouts for phones, tablets, and desktop screens
- Poster-based library cards
- Desktop sidebar and mobile bottom navigation
- Appearance controls for accent and text colors, LED intensity (off, soft, bright), and compact or comfortable cards
- A saved personal appearance preset; text colors are stored separately for light and dark mode
- Optional spoiler protection hides unwatched episode names in details and the home spotlight, and episode subtitles in Upcoming. Individual names can be revealed on the detail page
- Collapsible three-line descriptions, detail-page favorites, and click-to-select ratings with an explicit clear button

Appearance preferences and the saved preset stay in this browser's local storage; they do not sync across devices. Favorites and watch records remain in the database.

Episode watch toggles and dashboard next-episode marks save immediately, without an undo delay. Marking an episode watched on its detail page also marks earlier aired episodes in the same season; unchecking it affects only that episode. Existing ratings and notes are preserved.

Confirmed library removals have an eight-second grace period. Choose **Undo** to cancel without changing the database or **Apply now** to skip the wait. Pending removals are not saved if the app is closed or reloaded before the grace period ends.

## Technology stack

| Layer | Technology |
| --- | --- |
| Backend | Python, Flask, Flask-SQLAlchemy, Flask-Migrate |
| Frontend | React 19, Vite, Lucide React |
| Database | SQLite with PostgreSQL-compatible models and migrations |
| External services | TMDB, TVMaze, AniList |
| Testing | Pytest, Vitest, Testing Library |

During local development, the Vite server proxies `/api` requests to the Flask backend. The backend uses SQLAlchemy for persistence and Alembic migrations for schema management.

## Requirements

- Python 3.11 or newer
- Node.js 20.19 or newer
- npm
- Git
- An optional TMDB API key for live movie and TV search
- A running PostgreSQL server when PostgreSQL is selected instead of SQLite

## Quick start

Clone the repository and run the setup scripts from Windows PowerShell:

```powershell
git clone https://github.com/doganerkartum/watchtrack.git
cd watchtrack
.\setup.ps1
.\start.ps1
```

Open the application at:

```text
http://localhost:5173
```

`setup.ps1` performs the following tasks:

1. Creates the `backend/.venv` Python virtual environment.
2. Installs the Python dependencies.
3. Creates `backend/.env` from the example file when it is missing.
4. Applies all database migrations.
5. Inserts demo data into an empty database.
6. Installs the frontend dependencies.
7. Creates `frontend/.env` from the example file when it is missing.

`start.ps1` launches the backend and frontend development servers together. Press `Ctrl+C` in the same terminal to stop both services.

If PowerShell blocks local scripts, allow them for the current terminal session and run the setup command again:

```powershell
Set-ExecutionPolicy -Scope Process Bypass
```

## Running the services separately

### Backend

Run the following commands from the repository root:

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
python -m flask --app run.py db upgrade
python -m flask --app run.py seed
python run.py
```

The backend is available at:

```text
API:          http://localhost:5000/api
Health check: http://localhost:5000/api/health
```

The `seed` command only inserts demo records when the database has no user. It does not overwrite an existing library or create duplicate records.

### Frontend

Open a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

The frontend is available at `http://localhost:5173`.

## Environment variables

### Backend

Local backend configuration is stored in `backend/.env`. The tracked template is `backend/.env.example`.

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `FLASK_ENV` | No | `development` | Flask runtime environment |
| `SECRET_KEY` | Yes in production | Local development value | Secret used for application security and sessions |
| `DATABASE_URL` | No | `sqlite:///watchtrack.sqlite3` | SQLAlchemy database connection string |
| `TMDB_API_KEY` | No | Empty | TMDB v3 key used for live movie and TV search |
| `TMDB_LANGUAGE` | No | `tr-TR` | Language and region code used for TMDB results |
| `FRONTEND_ORIGIN` | No | `http://localhost:5173` | Frontend origin allowed by the backend CORS policy |

The library, progress, history, and statistics features work without a TMDB key. Search across all three categories falls back to the local catalog.

To enable live movie and TV search, request a v3 API key from [TMDB API settings](https://www.themoviedb.org/settings/api), then update `backend/.env`:

```env
TMDB_API_KEY=your_tmdb_api_key
```

Restart the backend after changing the environment file.

### Live catalogue and personal data

The TMDB key is read only by Flask. Never put it in a `VITE_` variable, source file,
or Git commit. The ignored local `backend/.env` is for development; use Azure App
Service environment settings or a secret manager in production.

With the key configured, library artwork is resolved lazily through the backend
and redirected to TMDB's image CDN. No image files are downloaded to the server,
and no poster backfill or re-import is required. Imported titles are matched by
exact normalized title/original title and release year. A one-year festival/theatrical
release difference is allowed for a unique movie match only when its runtime is
within three minutes of the imported runtime. Ambiguous matches remain empty
instead of showing the wrong remake. Known TMDB IDs are fetched directly.
Anime uses TMDB TV metadata. Imported titles retain their original episode IDs, ratings, favorites and progress; existing artwork is a fallback when a match cannot be verified.

Successful catalogue lookups are cached only in process memory for six hours,
with a bounded 1,024-entry cache and at most four concurrent upstream lookups.
Unmatched titles are retried after ten minutes; failures after thirty seconds.
Restarting a worker clears its cache. Existing provider URLs or in-memory metadata
remain a fallback during outages. Library-list responses never wait for TMDB.

Watch statuses, ratings, notes, dates, favorites, episode identities, and imported
metadata snapshots still belong in the database. They are not stored by the TMDB
application key. Live detail responses overlay catalogue fields without changing
those records. Use persistent PostgreSQL storage when deploying; do not discard
the database. The application is still single-user and should remain private
until authentication and access control are added.

### Frontend

Frontend configuration is stored in `frontend/.env`.

| Variable | Default | Description |
| --- | --- | --- |
| `VITE_API_BASE_URL` | `/api` | Base URL used by the frontend API client |

When the frontend and backend are deployed to different origins, use the complete backend address:

```env
VITE_API_BASE_URL=https://api.example.com/api
```

## Database management

### SQLite

The default setup uses SQLite and does not require a separate database service. The database file is created at:

```text
backend/instance/watchtrack.sqlite3
```

Apply pending schema changes with:

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
python -m flask --app run.py db upgrade
```

### PostgreSQL

Create a PostgreSQL database, then replace `DATABASE_URL` in `backend/.env`:

```env
DATABASE_URL=postgresql://username:password@localhost:5432/watchtrack
```

Apply the migrations and optionally add the demo records:

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
python -m flask --app run.py db upgrade
python -m flask --app run.py seed
```

SQLite and PostgreSQL use the same models and migration history. No application code changes are required when switching databases.

## Demo data

The first setup populates an empty library with sample titles including Dark, Dune: Part Two, Frieren, Spirited Away, and The Bear. The records include episode progress, ratings, watch dates, and personal notes so the interface is not empty on first launch.

To initialize the database without demo data:

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
python -m flask --app run.py init-db --no-seed
```

## Importing TV Time data

A TV Time GDPR export ZIP can be imported directly into WatchTrack:

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
python -m flask --app run.py import-tvtime "C:\data\gdpr-data.zip"
```

The importer handles the following data:

- Movie statuses, watch dates, and rewatch counts
- Followed TV shows and episode progress
- TVMaze enrichment for titles, posters, genres, seasons, and episodes
- AniList metadata for anime that cannot be matched through TVMaze
- Idempotent updates, preventing duplicate titles and progress records when the same archive is imported again

To use only the data stored in the ZIP and skip online enrichment:

```powershell
python -m flask --app run.py import-tvtime "C:\data\gdpr-data.zip" --no-enrich
```

Creating a copy of `backend/instance/watchtrack.sqlite3` before importing a large archive is recommended.

## Testing

### Backend tests

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -q
```

### Frontend tests

```powershell
cd frontend
npm test
```

### Frontend production build

```powershell
cd frontend
npm run build
```

A successful frontend build is written to `frontend/dist`.

## Main API endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Backend health check |
| `GET` | `/api/dashboard` | Personal home, recent activity, watchlist suggestions, and upcoming preview |
| `GET` | `/api/library` | Paginated and filtered library |
| `POST` | `/api/library` | Add a title to the library |
| `GET` | `/api/library/:id` | Title, season, and episode details |
| `GET` | `/api/library/:id/artwork/:kind` | Resolve poster/backdrop through TMDB; redirect to the image CDN |
| `PATCH` | `/api/library/:id` | Update status, favorite state, rating, or movie log |
| `DELETE` | `/api/library/:id` | Remove a title from the library |
| `PATCH` | `/api/episodes/:id/progress` | Update episode progress, rating, and note |
| `POST` | `/api/library/:id/episodes/bulk` | Bulk-update season or title episode progress |
| `GET` | `/api/history` | Filter watch history by date and media type |
| `GET` | `/api/history/calendar` | Return daily watch counts for a calendar month |
| `GET` | `/api/search` | Search TMDB |
| `GET` | `/api/upcoming` | List upcoming episodes |
| `GET` | `/api/stats` | Return watch statistics |

## Project structure

```text
watchtrack/
|-- backend/
|   |-- migrations/                 Alembic database migrations
|   |-- tests/                      Backend and import tests
|   |-- watchtrack/
|   |   |-- importers/              TV Time GDPR importer
|   |   |-- services/               TMDB, TVMaze, and AniList clients
|   |   |-- api.py                  REST API endpoints
|   |   |-- dashboard.py            Read-only personal home summary and preference ranking
|   |   |-- commands.py             Flask CLI commands
|   |   |-- models.py               SQLAlchemy database models
|   |   |-- seed.py                 Demo data generation
|   |   `-- serializers.py          API response and aggregate helpers
|   |-- .env.example                Backend environment template
|   |-- requirements.txt            Python dependencies
|   `-- run.py                      Flask entry point
|-- frontend/
|   |-- src/
|   |   |-- components/             Reusable React components
|   |   |-- pages/                  Application pages
|   |   |-- api.js                  Backend API client
|   |   |-- i18n.jsx                Turkish and English translations
|   |   |-- router.jsx              Client-side routing
|   |   |-- styles.css              Base layout styles
|   |   `-- watchtrack-ui.css       WatchTrack visual design system
|   |-- .env.example                Frontend environment template
|   |-- package.json                Frontend scripts and dependencies
|   `-- vite.config.js              Vite, proxy, and test configuration
|-- README.md
|-- setup.ps1                       Automated local setup
`-- start.ps1                       Combined backend and frontend launcher
```

## Production and Azure notes

The backend WSGI entry point is `run:app`. An example startup command for Linux or Azure App Service is:

```bash
gunicorn --bind 0.0.0.0:8000 run:app
```

Complete the following configuration before a production deployment:

1. Set a strong, unique `SECRET_KEY`.
2. Provide an Azure Database for PostgreSQL connection through `DATABASE_URL`.
3. Set `FRONTEND_ORIGIN` to the public frontend origin.
4. Set `VITE_API_BASE_URL` to the public backend API before building the frontend.
5. Run `python -m flask --app run.py db upgrade` during deployment.
6. Publish the `frontend/dist` output through a static hosting service.

SQLite is suitable for local use. PostgreSQL is recommended for durable production storage on Azure.

## License

This repository was developed for personal use. No open-source license has been assigned yet.
