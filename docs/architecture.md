# Architecture

The site is plain files, so there is no server of its own. Anything a browser sends can be forged, and
the code is public. Every permission is therefore enforced inside the database.

| Part | Job |
|---|---|
| `src/` | The website |
| `db/migrations/` | Tables (0001) and rules (0002) |
| `functions/auth/` | Sign-in relay, deployed to Neon as the function `auth` |
| `functions/files/` | Links to photos and voice messages, deployed to Neon as the function `files` |
| `tests/rules.test.ts` | Tests the real rules on an in-memory Postgres |
| `tests/browser/` | Tests the built site in desktop Chrome and iPhone Safari's engine |

## Permissions

| | View | Chat | Edit | Manage |
|---|---|---|---|---|
| Owner | Yes | Yes | Yes | Yes |
| Editor (default) | Yes | Yes | Yes | No |
| Viewer | Yes | Yes | No | No |

- `app.role_in(trip)` is the only place that decides someone's role. Every row rule uses it.
- `app.me()` is who is asking. Never call Neon's `auth.uid()`: it can lose the person's identity on a new connection (see 0005).
- Column rights decide which fields a browser may write. Owner, trip, version and invitation links are never writable.
- Strangers read published trips only through the `public_trips` view, which lists its public columns.
- Edits send the `version` they started from. If it has changed, nothing is saved and the person is told.
- `save_item` saves an activity, its day and its details together, and puts it in time order. Changing only the order is not an edit.
- When both trip dates move by the same number of days, a trigger moves the daily plan too.
- Browsers can only read expenses and paybacks. Functions write them (0010) and check that everyone in them belongs to the trip. Anyone who can
  edit the trip may record what someone else paid, and the page shows who added it.
- `import_trip` saves a whole trip from an Excel file in one step, through the same functions as the site. The file is read in the
  browser and never uploaded. `src/lib/import.ts` says which columns it reads. `scripts/make-template.py` makes the template.
- Invitations are written only by functions (0009). An emailed invitation works only for an account with that address: with its secret link,
  or without it once the address is confirmed. A join link needs a trip that isn't Private, and stops when the owner removes someone.
- An error with code `TS400` carries a message written for the person using Tosder.
- An expense is rejected unless its payments and shares both add up to its amount.
- A new table needs row rules in the same migration. A test fails if any table lacks them.

## Decisions

- **GitHub Pages with Neon** replaces Vercel, Clerk, Cloudinary and Pusher.
- **Sign-in relay:** iPhones block cookies between github.io and Neon, so the relay passes the session in a header and
  the browser keeps it in local storage. Scripts on the page could read it there, so never insert untrusted HTML.
- **Backends:** the live site uses Neon's `production` branch. Local runs and tests use `test`.
- **No email confirmation:** people can use Tosder straight after signing up, so an address is not proof of identity.
  Email invitations must check `emailVerified` before trusting one. Password reset still emails a code.
- **Visibility:** Private trips add people by email. Invite Only trips also allow a join link. Public trips can be discovered.
- **Invitations:** Tosder sends no email itself. The owner passes on the link in any chat app. The secret follows a `#`, so no server sees it.
- **Expenses:** one person pays; the cost is split equally or by exact amounts. The database decides equal shares, and the odd cents go to
  different people for different expenses. "Who owes whom" is paid minus share plus paybacks, in the main currency (`src/lib/split.ts`).
  Paybacks are kept in `settlements`. People who leave keep their part and their name.
- **Chat:** an open chat asks for changes every 3 seconds, slower when nobody touches the page, and not at all when it's out of view
  (`src/lib/chat.ts`). Elsewhere the unread count refreshes every minute. Neon Realtime would be instant, but in its beta it can't use row
  rules, and turning it on changes the whole Neon project for good. Deleting a message wipes its text.
- **Photos and voice:** the browser makes photos smaller, which also removes where they were taken, then sends them straight to Neon's file
  storage (bucket `chat`, private) with a form that `functions/files` signs. To open one, that function asks the database as the person
  (`open_files`, 0012), and signs a link for 10 minutes. Each device keeps what it opened. Tosder counts what it gives out and pauses files
  at 4 GB in 31 days, because Neon's free plan stops the whole project at 5 GB a month.
- **Live location:** the browser sends its place while Tosder is on screen (`location-provider.tsx`), at most every 10 seconds. The database
  keeps one row for each person and trip, hides it when sharing ends, and erases it the next time anyone's chat looks (0013). Maps come from
  OpenFreeMap, which is free and needs no account, but has no guarantee; it sees which area a person looks at, not who shares. `npm run build`
  copies the map library's worker into `public/`.
- **Notifications:** the database writes them (triggers in 0014), so a change counts whichever page or device made it. One person's plan
  changes share a line until it is read or 3 hours old; an expense has one line, for the people who pay or share it. New messages and
  invitations are counted where they live, not copied. They show inside Tosder only; alerts on a phone are not built.
- **Public trips:** strangers never read the tables. `app.public_card` and `open_public_trip` (0015) build what they may see, and the rule
  tests check that notes, money, bookings, members and the address of where people slept are not in it. Places and the plan show only if the owner chose
  that (`show_plan`). `copy_trip` copies the same public part. Reports go to `trip_reports`, which only Neon's console can read.
- **Currencies:** every amount keeps the currency it was typed in. Totals use the trip's main currency and the rates people enter
  for that trip. An amount without a rate is left out, and the page says so.
- **Planned amounts:** a category's own amount replaces the estimates of its activities.
- **Covers:** `src/lib/photo-list.ts` lists checked photos on Wikimedia Commons, loaded straight from there. `src/lib/photos.ts` picks one
  by the trip's name, stops or country. A drawing stands in when there is none. Always credit them: `/photo-credits` lists them all.
  People can choose another cover (0016): `src/lib/covers.ts` searches Wikimedia Commons from the browser and keeps the maker and licence
  with the trip, or they upload a picture, which is kept like a photo in a chat. Anyone may open an uploaded cover while its trip is public.
  Visitors without an account share a separate limit of 1 GB in 31 days.
- **Trip addresses** look like `/trips/view/?id=…`, because GitHub Pages can only serve pages that exist at build time.
- **Language:** English only.
- **Migrations** are applied to Neon by hand, to `test` first and then `production`. Refresh the Data API afterwards
  (update its settings in Neon), or new tables and functions return 404.

## Before a wide launch

- Emails use Neon's shared sender, which is rate limited. Add an email service.
- Google sign-in needs a Google client ID.

## Phases

1. Foundation (done) 2. User management (done, except photos and Google) 3. Trips (done, except photos and documents) 4. Itineraries (done, except photos) 5. Group collaboration (invitations, people and chat done; live updates of plans to do) 6. Budget and expenses (done) 7. Public community 8. Offline 9. Notifications and launch
