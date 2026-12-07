# sieve

A personal job aggregator for one user. It fetches job postings from public job boards, compares each posting with your CV, ranks the postings, and tracks your applications. It runs as one process with one SQLite file.

## What it does

- Fetches postings from Jobindex, LinkedIn (guest search), The Hub, Remotive, Arbeitnow, and Remote OK on a schedule, and removes duplicates across boards.
- Derives a structured profile from your CV. You can correct it by hand.
- Scores each posting. A language model extracts the facts and judges skills, experience, and preferences. Code checks location, language, work arrangement, and excluded companies, and computes the total from your weights.
- Shows a ranked list with filters, keyboard shortcuts, and an explanation for each score. On a phone, a swipe moves a posting between dismissed, new, saved, and applied.
- Writes cover letters and expanded match analyses from your CV.
- Tracks applications on a board with stages, notes, and interview dates.
- Sends a push notification through ntfy when a new posting scores high. This is optional.

## Requirements

- Node.js 24 or later and pnpm.
- A language model: a local OpenAI-compatible server, or the Claude Code command line.
- The Claude Code command line for the CV digest, cover letters, and expanded analyses. Without it, fill the profile by hand.

## Start

```sh
pnpm install
pnpm build
pnpm start
```

Open http://localhost:3000. The interface asks for your CV and your search terms.

`pnpm dev` runs the server and the client with reload. The client runs on http://localhost:5173 and sends API calls to port 3000. It listens on the local machine only. Set `DEV_HOST=0.0.0.0` to open it to your network, and set `AUTH_PASSWORD` when you do.

### In a container

```sh
podman-compose up -d --build     # or: docker compose up -d --build
```

The data is in the volume `sieve-data`. The port is open on the local machine only. To reach the application from other machines, change the port line and set `AUTH_PASSWORD`. This setup was tested with rootless podman 5.7, not with Docker.

## Configuration

| Variable        | Default                                          | Meaning                                         |
| --------------- | ------------------------------------------------ | ----------------------------------------------- |
| `PORT`          | `3000`                                           | The port of the server.                         |
| `DATA_DIR`      | `./data`                                         | The directory of the database and the backups.  |
| `AUTH_PASSWORD` | not set                                          | The login password. Without it there is no login, and the server accepts connections from the local machine only. |
| `HOST`          | `127.0.0.1` without a password, `0.0.0.0` with one or with `EDGE_ALLOWED_USER` | The address the server binds to.              |

All other settings are in the interface. The `Containerfile` and the variables `EDGE_ALLOWED_USER` and `APP_BASE` belong to the olympus-edge deployment. The spec `openspec/specs/edge-hosting` describes the behaviour they set.

## Language model providers

Select the provider under Settings. "Save and test" checks new settings before they are stored.

### Local endpoint (default)

Any server with the OpenAI chat completions API works. Enter the base URL and the model name.

| Server           | Base URL                        |
| ---------------- | ------------------------------- |
| Ollama           | `http://localhost:11434`        |
| LM Studio        | `http://localhost:1234`         |
| llama.cpp server | `http://localhost:8080`         |
| Lemonade Server  | `http://localhost:13305/api/v1` |

From a container, use `http://host.docker.internal:<port>`. With rootless podman, use the network address of the host instead, and make the model server listen on it.

A model of 12 B parameters or more is recommended. A small model such as Gemma 4 E4B ranks postings in a sensible order but scores about 20 points higher than Claude Code, so raise the notification threshold. Gemma 4 26B A4B scores close to Claude Code. Turn reasoning off on the model server, or calls pass the time limit of 180 seconds. `docs/matching-eval.md` has the results and the load options.

### Claude Code

This provider runs the installed `claude` command once for each model call, with no tools. Under Settings you select the model and the effort. The default is Haiku 5.5 at low effort.

1. Install Claude Code and run `claude` once to log in.
2. Start sieve as the same user, so the command finds the login.
3. Select "Claude Code" under Settings.

The `Dockerfile` image does not contain Claude Code. Add `RUN npm install -g @anthropic-ai/claude-code` and mount `~/.claude` and `~/.claude.json` into the container. This setup was not tested.

With this provider, posting text and your profile go to Anthropic, and the usage counts against your Claude plan. Each posting needs two calls.

### CV digest, cover letters, and expanded analysis

These tasks always run through the `claude` command, also when you selected the local endpoint for matching. The CV digest and cover letters use Fable 5.2 at medium effort. The expanded analysis has its own model and effort under Settings.

- A cover letter uses the language of the posting and only facts from your CV. Check every claim before you send it. You can edit it, copy it, and download it as a PDF file.
- An expanded analysis gives a verdict of "Apply", "Consider", or "Skip", strengths, gaps, and questions to ask. It does not change the score. Select cards in the list and select "Analyze", or turn on "Analyze new postings that score high" under Settings. Automatic analyses are capped at 20 a day. Under Filters, the Analysis chips show only the postings with a chosen verdict, or with "No analysis" the postings that have no analysis result yet.

## Notifications

Under Settings, enable notifications. The system generates a random topic and shows a subscribe link for the ntfy app or a browser. The default server is `https://ntfy.sh`, where anyone who knows the topic can read the messages, so keep it private. A message holds only the title, the company, the score, and a link. Set "Address of this app" so the link opens your installation.

## Backups

The system writes a copy of the database to `DATA_DIR/backups` every 6 hours and keeps the newest 10. To restore, stop the server and replace `DATA_DIR/sieve.db` with the backup file.

## Job boards

The system reads public pages and public APIs at a low request rate for each board. The LinkedIn guest search has no official support and can change or stop. The terms of each board remain your responsibility. You can disable each source under Settings.

Jobindex and The Hub list only a teaser, so the system fetches the full text of each posting. For Jobindex it follows the "Se jobbet" link, which can lead to an employer site. For The Hub it reads the job API. The Hub searches Denmark, Sweden, Norway, or Finland when the region names one of them or a large city in it. Otherwise it returns only remote jobs.

## Development

```sh
pnpm test        # unit tests, always on an in-memory database
pnpm e2e         # browser end-to-end tests, needs google-chrome, no network
pnpm format      # Prettier: formats the code in place
pnpm check       # typecheck, lint, format check, and spec checks
```

```
src/shared/            Zod schemas and API types for server and client
src/server/kernel/     database, task queue, events, settings, logger
src/server/sources/    adapter contract, HTTP client with rate limit, fetch runner, schedule
src/server/ingestion/  normalization, duplicates, description fetch, link check
src/server/profile/    CV import, profile derivation, preferences, versions
src/server/matching/   extract, constraints, judge, score, rescore planner
src/server/llm/        local endpoint client and Claude Code client
src/server/letters/    cover letters and PDF
src/server/analysis/   expanded match analysis
src/server/notifications/  ntfy
src/server/applications/   application tracking
src/server/http/       API routes, login, backups
src/client/            React interface
drizzle/               SQL migrations
openspec/              specification of the behaviour
```

To add a job board, create `src/server/sources/adapters/<name>.ts` that exports a `SourceAdapter` (see `adapter.ts`), add a recorded fixture and a parser test, and add the adapter to `src/server/sources/registry.ts`. When the search result holds only a teaser, set `teaserOnly` and add `fetchDescription`.

To change the database, edit `src/server/kernel/schema.ts` and run `pnpm db:generate`. The server applies new migrations at startup.
