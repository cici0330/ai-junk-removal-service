# BayHaul Junk Removal — frontend v2

Second-pass frontend, built against the **simplified backend** (Momen project `6oZnxYOYZjm`),
not the original one. Kept beside `../frontend` so the two can be compared side by side.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # -> dist/
```

## What changed from v1

The backend was rebuilt from a much shorter prompt, so the frontend contract changed with it:

| | v1 (`../frontend`) | v2 (this folder) |
|---|---|---|
| Backend project | `k5PBKyGyP5E` | `6oZnxYOYZjm` |
| Photos per request | many (`removal_photo` child table) | exactly one (`photo` column) |
| Price | `price_low_usd` – `price_high_usd` range | single `price_usd` |
| Coordinates | `pickup_location` GEO_POINT | `pickup_latitude` / `pickup_longitude` |
| Action flows | 7 | 4 |
| Rebooking | separate `Resubmit` flow | same `Book Pickup` flow, allowed from `declined` |
| Accept / decline | two flows | one `Decide` flow with a `decision` argument |

## Where the geocoding happens

The backend's Book Pickup action takes **coordinates**, not an address string — it never calls
Nominatim. So this frontend geocodes in the browser (`geocodeAddress` in `src/lib/api.js`) and
passes `pickup_latitude` / `pickup_longitude` along with the address. OSRM is called server-side
only, from inside the Book Pickup action.

Note: browsers refuse to set a `User-Agent` header on `fetch`, so the one in `geocodeAddress` is
dropped and the browser's own UA is sent instead. Nominatim accepts that; the header is kept
because the operating rules ask for a descriptive one wherever it can be set.

## Async estimate

`Estimate Price` is an asynchronous action flow (it runs an AI agent), so invoking it returns a task
id rather than a result. Rather than opening the runtime WebSocket, `estimatePrice()` polls the
request row every 2s until `price_usd` is populated. Typical wait is 10–20 seconds.

## Routes

| Path | Page | Access |
|---|---|---|
| `/` | marketing home | public |
| `/login` | customer sign-in / register | public |
| `/requests` | my requests | signed in |
| `/new` | new request (photo + description) | signed in |
| `/requests/:id` | quote, booking, rebooking | signed in |
| `/staff/login` | dispatch sign-in | public |
| `/staff` | all requests, filterable | `BayHaul Staff` role |
| `/staff/requests/:id` | accept / decline with a note | `BayHaul Staff` role |

Route guards are convenience only — the real enforcement is the backend's row-level permissions and
action-flow allow-lists. A customer who forges their way to `/staff` gets an empty list and a 403 on
`Decide`.

## Deploying

`vercel.json` rewrites every path to `index.html` so deep links like `/requests/3` survive a refresh.
