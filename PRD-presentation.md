# BayHaul Junk Removal — Presentation PRD

> Source of truth: the Notion page **[AI Junk Removal PRD - Presentation](https://beneficial-grin-600.notion.site/AI-Junk-Removal-PRD-Presentation-3aefec80bad881b5a007fdb6ddc59bbd)**.
> This file mirrors that page. If the two disagree, Notion wins.

## 1. Product Overview

BayHaul Junk Removal helps a real-looking Bay Area junk hauling company take requests entirely online. A customer describes their junk and uploads a photo; an AI agent looks at both the text **and** the photo together and returns an estimated price plus a structured list of the items it detected. Once the customer is happy with the quote, they pick a pickup date, one of nine fixed 1-hour time slots, and an address. At that moment the backend calls a routing API to calculate the real driving distance and time from the company's fixed warehouse coordinates to the customer — so staff always know how far the job is before they accept it. The request lands in a staff dashboard where BayHaul's team can accept or decline it, optionally with a note; a declined request can be edited and resubmitted by the customer, which recalculates the drive.

## 2. Links

Live app: [bayhaul-junk-removal.vercel.app](https://bayhaul-junk-removal.vercel.app)

Momen editor: [editor.momen.app/tool/6oZnxYOYZjm](https://editor.momen.app/tool/6oZnxYOYZjm/WEB?code=Z3FCxFvAM8nMS&ref=6256176)

A demo recording (`demo-flow.mp4`) is attached to the Notion page.

## 3. How Generation Works

```mermaid
flowchart TD
    A["Customer signs up / logs in"] --> B["Customer describes junk + uploads a photo"]
    B --> C["Request saved with status quoted"]
    C --> D["AI Agent reads description + the photo together"]
    D --> E["Price and detected-items list written back to the request"]
    E --> F["Customer picks pickup date, time slot, and address"]
    F --> H["Driving route to customer calculated via OSRM"]
    H --> I["Distance + duration saved, status becomes scheduled"]
    I --> J["Staff dashboard shows the request with distance/time"]
    J --> K{"Staff accepts or declines"}
    K -->|Accept| L["Status becomes accepted"]
    K -->|Decline, optional note| M["Status becomes declined"]
    M --> N["Customer edits date/time/address and resubmits"]
    N --> H
```

## 4. What You'll Need

Two free third-party APIs, no keys required:

- **Nominatim (OpenStreetMap)** — `https://nominatim.openstreetmap.org/search` — called by the **frontend**, in the browser, to turn the pickup address the customer types into latitude/longitude before submitting the booking. Free, no key, but requires a descriptive `User-Agent` header on every request or it rejects the call.
- **OSRM (Open Source Routing Machine)** — `http://router.project-osrm.org/route/v1/driving/{coordinates}` — called by the **backend** to calculate real driving distance and duration from the warehouse's fixed coordinates to those pickup coordinates. Free public demo server, no key.

## 5. Build Prompts

### 5.1 Backend Prompt

If you use the [Momen plugin](https://github.com/momen-tech-org/momen-nocode-plugin) to build it, tell the project URL first.

```
Use Momen nocode plugin to build this project: {PROJECT_URL}.
```

If you use Momen in-product AI Copilot, just use this one.

```
Build only the backend for an AI-powered junk removal service. No front-end — just the data model, roles/permissions, and the automated logic behind it, callable via API.

COMPANY INFO (fixed constants — hardcode these wherever needed, do NOT create a table for them):
- Company name: BayHaul Junk Removal
- Warehouse / dispatch address: 1400 Fairway Drive, San Leandro, CA 94577
- Warehouse coordinates: latitude 37.7057984, longitude -122.1627950
- Business hours: Monday to Friday, 10:00 AM to 7:00 PM, Pacific Time
- The nine valid time slots are the text values "10-11", "11-12", "12-1", "1-2", "2-3", "3-4", "4-5", "5-6", "6-7"

DATA MODEL:
Create exactly one new table, removal_request, related many-to-one to the built-in account table (field name: customer). Its fields:
- description (text)
- photo (a single image)
- price_usd (number — a single estimated price, not a range)
- detected_items (text — the AI writes its item breakdown here as readable text)
- pickup_address (text)
- pickup_latitude, pickup_longitude (numbers — do NOT use a geo-point type)
- pickup_date (date)
- time_slot (text)
- status (text)
- driving_distance_miles, driving_duration_minutes (numbers)
- staff_note (text)

STATUS:
status is a text field holding one of exactly these four values: quoted, scheduled, accepted, declined. Nothing else ever writes to it. The complete state machine is:
- Create Request: creates a new record with status "quoted".
- Estimate Price: requires status "quoted", leaves status as "quoted".
- Book Pickup: requires status "quoted" or "declined", sets status to "scheduled".
- Decide: requires status "scheduled", sets status to "accepted" or "declined".

ROLES AND PERMISSIONS:
Two roles, built with the platform's role/permission system — do NOT add a role field to the account table.
- Logged-in customer: can read only the removal_request rows where customer is their own account. Cannot read anyone else's. Cannot write removal_request directly — all writes go through the actions below.
- BayHaul Staff: can read every removal_request from every customer, including contact info, address and photo.
Also close the platform's default open access: anonymous users get no access to any table at all, and a logged-in customer can only read and update their own account row. No role may call the AI agent or the OSRM API directly — those are only reachable through the actions below.
Create one staff account with email/password login: {staff_email} / {staff_password}, and grant it the BayHaul Staff role directly as data. Do not build an action flow for granting roles.

ACTIONS:

1. Create Request
Input: description, photo.
Insert a removal_request owned by the currently logged-in account, with status "quoted". Leave all other fields empty.

2. Estimate Price (AI)
Input: request_id.
Send the request's description AND its photo together to an AI agent. The agent returns one estimated price in USD, and a text breakdown of the items it detected (item types, approximate quantity, rough volume). Write those into price_usd and detected_items. Status stays "quoted".
The photo must actually be passed to the model as an image — the price must reflect what is visible in the photo, not just the text.

3. Book Pickup
Input: request_id, pickup_date, time_slot, pickup_address, pickup_latitude, pickup_longitude.
Only runs when the request's status is "quoted" or "declined".
Call OSRM to get the real driving route from the fixed warehouse coordinates above to the given pickup coordinates:
  GET http://router.project-osrm.org/route/v1/driving/-122.1627950,37.7057984;{pickup_longitude},{pickup_latitude}
Read routes[0].distance (meters) and routes[0].duration (seconds), convert to miles and minutes, and save them into driving_distance_miles and driving_duration_minutes. Also save pickup_date, time_slot, pickup_address, pickup_latitude, pickup_longitude. Set status to "scheduled".
This is the only place driving distance and duration are ever calculated.

4. Decide (staff)
Input: request_id, decision ("accept" or "decline"), optional staff_note.
Only runs when the request's status is "scheduled". Save staff_note if provided, and set status to "accepted" or "declined" accordingly. Never recalculate distance or duration here — they were already saved during booking.
```

### 5.2 Frontend Prompt

```
Use Momen nocode plugin to build the frontend of this project: {PROJECT_URL} with React and Vite, calling into the backend already built in this project.

When the customer submits a pickup address, geocode it in the browser with OpenStreetMap Nominatim (https://nominatim.openstreetmap.org/search, send a descriptive User-Agent header) and pass the resulting latitude and longitude to the Book Pickup action along with the address.

Use light green with soft pastel tones as the primary color palette. Keep the interface simple and clean, avoiding a typical SaaS-style look. Add junk removal-related visual elements throughout so the interface feels engaging and relevant to the subject.

Don't make the homepage just a login screen. Give it a clear value proposition with supporting copy explaining what the app does, along with junk removal-related visual elements, so it feels warm and inviting rather than a bare sign-in form.
```

## 6. Pre-Prepared Data

**Company info**

- **Company name:** BayHaul Junk Removal
- **Warehouse / dispatch address:** 1400 Fairway Drive, San Leandro, CA 94577
- **Business hours:** Monday–Friday, 10:00 AM–7:00 PM, Pacific Time (closed Saturday and Sunday)
- **Warehouse coordinates:** latitude `37.7057984`, longitude `-122.1627950` (hardcoded in the backend prompt — the OSRM route always starts here)
- **Appointment slots:** nine fixed 1-hour blocks — 10-11, 11-12, 12-1, 1-2, 2-3, 3-4, 4-5, 5-6, 6-7 (all Pacific Time)
- **Staff login (demo account):** `your_staff_email` / `your_staff_password`

**Customer pickup addresses (for live demo)** — real, mappable Bay Area addresses to type in when submitting a request during booking. Not baked into the backend prompt; entered live through the app so the geocode + OSRM drive-time calculation runs for real.

1. Winchester Mystery House — 525 South Winchester Blvd, San Jose, CA 95128
2. Pardee Home Museum — 672 11th St, Oakland, CA 94607

**Three real junk-related photos** saved in this folder (also attached to the Notion page as `photos.zip`), useful as sample uploads when demoing the AI price-estimate flow live.

| File | Description |
|---|---|
| `junk-photo-1.jpeg` | A driveway junk pile at golden hour — a broken chair, rolled-up carpets, cardboard boxes, and a trash bin stacked in front of a garage. This is the photo used in the live demo recording to test the AI price-estimate flow. |
| `junk-photo-2-curbside.jpg` | A pile of bulky household waste left curbside — a mattress and several chairs stacked together, the kind of load a customer would photograph and submit for a quote. |
| `junk-photo-3-garage.jpg` | A cluttered garage packed with tools, equipment, and miscellaneous supplies — represents an interior clean-out job rather than a single curbside pile. |
