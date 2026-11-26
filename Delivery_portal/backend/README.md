# Campus Gate Entry System — Backend

Python + Flask + SQLite 3 backend for the VoiceAuth front end.

1. **`POST /api/extract`**: receives the agent's voice recording, transcribes it with
   **Gemini 3.5 Transcribe** (`gemini-3.5-transcribe`) and asks a second Gemini model
   (`gemini-3.5-flash`, structured JSON output) to pull out the check-in form fields.
2. **`POST /checkin/submit`**: receives the front end's Submit (photo + form), stores it in
   SQLite, then asks the **order-verification server** (`http://localhost:5002/verify`) whether a
   student logged a matching order, and only then replies to the front end with `accepted` /
   `not_accepted`.
3. **`GET /api/orders`**: the whole `delivery_orders` table as JSON.

## Setup

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate     macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env        # then put your GEMINI_API_KEY in .env
python run.py               # http://127.0.0.1:5000
```

The database file (`instance/campus_gate.sqlite3`) and its tables are created automatically on
start. To create them by hand: `flask --app run init-db`.

## API

### `POST /api/extract`
multipart/form-data: `audio` (webm / ogg / m4a / wav / mp3)

```json
{
  "id": "6f1c…",
  "transcript": "Hi, I'm Ravi Kumar from Swiggy, order for Vipul Yadav in hostel 12 …",
  "entities": {
    "agent_name": "Ravi Kumar",
    "agent_mobile": "9876543210",
    "student_name": "Vipul Yadav",
    "app": "Swiggy",
    "app_order_id": "SWG12345",
    "hostel": "Hostel 12",
    "aadhaar_number": "234567890123"
  }
}
```

The `entities` keys match the front-end form exactly. Fields that were not said come back as `""`.
Mobile numbers are returned as 10 digits and Aadhaar as 12 digits.

### `POST /checkin/submit`
multipart/form-data: `snapshot` (jpeg/png/webp), `agent_name`, `agent_mobile`, `student_name`,
`app`, `app_order_id`, `hostel`, `aadhaar_number`, optional `captured_at`, `recording_id`.

Flow: save photo, agent and order (one transaction) → POST the order to `ORDER_VERIFY_URL` →
wait for its answer → reply.

`201` → `{ "id", "entry_id", "app_order_id", "agent_id", "photo_id", "returning_agent", "status": "accepted" | "not_accepted", "accepted": true|false, "verification_message" }`

(`entry_id` is our own `delivery_orders.order_id`; `app_order_id` is the order number from the form.)

`502` → the entry was saved but the verification server could not be reached or replied with
something unexpected: `{ "error": "Entry #7 saved, but it could not be verified: …", "entry_id": 7, … }`

`400` → `{ "error": "...", "fields": { "agent_mobile": "Enter a valid 10-digit mobile number" } }`

An agent is identified by Aadhaar number. When the same agent comes again, their row is reused:
name, mobile and photo are refreshed (the photo keeps the same `photo_id`) and a new order is added.

### Order-verification server (VoiceAuth `orders_server.py`, port 5002)

A separate Flask server holding the orders students have registered. For every check-in this
backend sends **all the form values** as JSON, plus `order_id` (the same value as `app_order_id`,
which is what that server looks up) and our own entry details:

```http
POST http://localhost:5002/verify
Content-Type: application/json
Authorization: Bearer <ORDER_VERIFY_TOKEN>      (only if set)

{
  "agent_name": "Ravi Kumar",
  "agent_mobile": "9876543210",
  "student_name": "Vipul Yadav",
  "app": "Swiggy",
  "app_order_id": "SWG12345",
  "hostel": "Hostel 12",
  "aadhaar_number": "234567890123",
  "order_id": "SWG12345",
  "entry_id": 7,
  "delivery_person_id": 3,
  "entered_at": "2026-11-19 09:41:12"
}
```

Replies understood:

| Reply                                             | Shown as       |
| ------------------------------------------------- | -------------- |
| `{"verified": true, ...}`                         | Accepted       |
| `{"verified": false}` (orders_server answers 404) | Not accepted   |
| `{"status": "accepted" / "not_accepted"}`, `{"accepted": true/false}` | as stated |

Anything else, a 5xx, or no answer within `ORDER_VERIFY_TIMEOUT` seconds (default 15) → `502`.
If the server is moved off this machine, use an `https://` URL: the body includes the Aadhaar number.

### `GET /api/orders`
Every row of `delivery_orders`, oldest first:

```json
{
  "count": 2,
  "orders": [
    { "order_id": 1, "app_order_id": "SWG12345", "delivery_person_id": 1, "app": "Swiggy",
      "hostel": "Hostel 12", "student_name": "Vipul Yadav", "entered_at": "2026-11-19 09:41:12" }
  ]
}
```

### Other endpoints
- `GET /api/health`: status and configured models
- `GET /checkin/orders?limit=50`: recent entries joined with agent details (Aadhaar masked)
- `GET /checkin/photos/<photo_id>`: the stored photo

Errors are always JSON: `{ "error": "message" }`. Gemini failures return `502`.

## Database (SQLite 3)

| Table             | Columns                                                                                   |
| ----------------- | ----------------------------------------------------------------------------------------- |
| `photo_ids`       | `photo_id` (PK), `photo` (BLOB), `mime_type`, `captured_at`, `created_at`                 |
| `delivery_agents` | `agent_id` (PK), `name`, `aadhaar_number` (unique), `mobile_number`, `photo_id` → `photo_ids`, `created_at`, `updated_at` |
| `delivery_orders` | `order_id` (PK), `app_order_id` (order number from the app), `delivery_person_id` → `delivery_agents`, `app`, `hostel`, `student_name`, `entered_at` |

Foreign keys are enforced (`PRAGMA foreign_keys = ON`): an agent cannot reference a photo that does not
exist, and an order cannot reference an agent that does not exist. The three inserts for a check-in run
in a single transaction. Databases created before `app_order_id` existed get the column added
automatically on start.

> Aadhaar numbers are stored in plain text so they can be looked up. Keep the database file private
> and out of git (it is ignored by `.gitignore`).

## Configuration (`.env`)

| Variable                  | Default                 | Notes                                         |
| ------------------------- | ----------------------- | --------------------------------------------- |
| `GEMINI_API_KEY`          | —                       | required                                      |
| `GEMINI_TRANSCRIBE_MODEL` | `gemini-3.5-transcribe` |                                               |
| `GEMINI_EXTRACT_MODEL`    | `gemini-3.5-flash`      | any Gemini model with JSON-schema output      |
| `TRANSCRIBE_MODE`         | `SMART`                 | or `VERBATIM`                                 |
| `TRANSCRIBE_LANGUAGES`    | auto-detect             | e.g. `en-IN,hi-IN`                            |
| `DATABASE_PATH`           | `instance/campus_gate.sqlite3` |                                        |
| `MAX_UPLOAD_MB`           | `25`                    |                                               |
| `ORDER_VERIFY_URL`        | `http://localhost:5002/verify` | order-verification endpoint            |
| `ORDER_VERIFY_TOKEN`      | —                       | optional bearer token for that server         |
| `ORDER_VERIFY_TIMEOUT`    | `15`                    | seconds                                       |
| `CORS_ORIGINS`            | `http://localhost:5173` | only needed when not using the Vite proxy     |
| `HOST` / `PORT`           | `127.0.0.1` / `5000`    |                                               |
