# Architecture

## Structure

| Folder | Holds |
|---|---|
| `src/app` | Pages and API routes |
| `src/components` | Shared interface parts |
| `src/server` | Sessions, permissions and service connections. Server only |
| `src/db` | Schema and migrations |
| `src/lib` | Code used by both browser and server |
| `tests` | Tests against an in-memory Postgres with the real migrations |

## Rules

1. Every private page calls `requireUser`. Every private API route calls `requireApiUser`.
2. Every read or change of private trip data goes through `requireTripAccess`.
3. `trips.owner_id` is the only source of ownership. `trip_members` holds everyone else.
4. Public pages never use `requireTripAccess`. They use a separate query that selects only public fields.
5. Neon is the source of truth. Pusher only signals that something changed.
6. Amounts are exact decimals. The database rejects an expense if its payments or shares don't add up.

## Permissions

| | View | Chat | Edit | Manage |
|---|---|---|---|---|
| Owner | Yes | Yes | Yes | Yes |
| Editor (default) | Yes | Yes | Yes | No |
| Viewer | Yes | Yes | No | No |

## Decisions

- **Visibility:** in Private trips the owner adds people by email. Invite Only trips also allow a join link. Public trips can be discovered.
- **Expenses:** equal and custom splits. "Who owes whom" is calculated from paid minus owed.
- **Language:** English only.
- **Offline:** devices create record IDs. A trigger raises `version` on each edit so conflicts can be detected. `sync_operations` stops a retried change from being applied twice.
- **Database connection:** the standard `pg` driver, so the same code runs on Neon and on local Postgres.
- **Access checks:** made in each page and route, following Clerk's guidance, instead of by URL pattern.
- **Added to the original spec:** `sync_operations` and `trip_activity_log`.

## Known issue

`npm audit` reports a moderate issue in an old `esbuild` used by `drizzle-kit`. It is a development tool and isn't part of the deployed app.

## Phases

1. **Foundation (done)** 2. User management 3. Trips 4. Itineraries 5. Group collaboration 6. Budget and expenses 7. Public community 8. Offline 9. Notifications and launch
