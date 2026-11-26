# VoiceAuth — Delivery Portal (Gate Kiosk)

The kiosk a **delivery agent** uses at the campus gate. The kiosk takes the agent's photo, the agent speaks their details, the system fills in a check-in form from the recording, the agent confirms it, and the backend checks the order against the deliveries students registered in the **Student Portal** (`../Student_portal`, `/verify` on port 5002). The screen then shows **Accepted** or **Not accepted**.

## Code organization

```
Delivery_portal/
├── frontend/                      React + Vite + Tailwind kiosk UI   → port 5173
│   ├── index.html
│   ├── vite.config.js
│   ├── package.json / package-lock.json
│   ├── public/favicon.svg
│   ├── .env                       optional backend URLs (not committed)
│   ├── README.md                  frontend details
│   └── src/
│       ├── main.jsx
│       ├── App.jsx
│       ├── index.css
│       ├── components/
│       │   ├── CameraFeed.jsx
│       │   ├── SpeakButton.jsx
│       │   ├── DetailsForm.jsx
│       │   ├── SubmitButton.jsx
│       │   └── VerifyOverlay.jsx
│       ├── hooks/useAudioRecorder.js
│       └── lib/
│           ├── api.js
│           └── fields.js
└── backend/                       Python + Flask + SQLite API        → port 5000
    ├── run.py
    ├── requirements.txt
    ├── .env                       API key and settings (not committed)
    ├── README.md                  full API reference
    └── app/
        ├── __init__.py
        ├── config.py
        ├── db.py
        ├── schema.sql
        ├── errors.py
        ├── gemini.py
        ├── validation.py
        ├── verification.py
        └── routes/
            ├── extract.py
            ├── checkin.py
            └── orders.py
```

## Frontend — role of each file

| File | Role |
| --- | --- |
| `index.html` | Page shell; loads `src/main.jsx`. Title "Campus Gate Entry System". |
| `vite.config.js` | Dev server on port 5173 with React and Tailwind plugins. Proxies `/api/*` and `/checkin/*` to the backend (`http://localhost:5000` by default, overridable in `.env`). |
| `src/main.jsx` | Mounts `<App />` and loads `index.css`. |
| `src/App.jsx` | The kiosk page and its flow: camera + photo strip on the left; Speak button, check-in form and Submit on the right. Holds the photo, form values, errors and result; sends the recording for extraction; validates and submits; shows pop-up messages. |
| `src/index.css` | Tailwind import, theme fonts, and the shared `card` / `label` styles. |
| `src/components/CameraFeed.jsx` | Live webcam preview with rounded corners and a **Capture photo** button; returns the current frame as a JPEG. |
| `src/components/SpeakButton.jsx` | **Speak here** toggle: first press starts recording, second press stops and sends. Shows a timer and an input-level bar. |
| `src/components/DetailsForm.jsx` | Editable check-in form (seven fields), pre-filled from the server's reply, with per-field error messages. Appears after the first recording. |
| `src/components/SubmitButton.jsx` | **Submit check-in** button with a "Verifying…" state. |
| `src/components/VerifyOverlay.jsx` | Full-screen overlay: revolving spinner while the order is verified, then an **Accepted** / **Not accepted** card with the order ID and entry number. |
| `src/hooks/useAudioRecorder.js` | Microphone recording with `MediaRecorder` (webm/ogg/mp4, whichever the browser supports), elapsed time and live input level. |
| `src/lib/api.js` | `extractFromAudio()` → `POST /api/extract`; `submitCheckIn()` → `POST /checkin/submit` with the photo and form fields. Turns error replies into readable messages. |
| `src/lib/fields.js` | The form's fields (agent name, agent mobile, student name, app, order ID, hostel, Aadhaar), suggestion lists, mapping of the server's reply onto the form, validation, and cleaning before submit. |
| `public/favicon.svg` | Kiosk icon. |

## Backend — role of each file

| File | Role |
| --- | --- |
| `run.py` | Entry point: `python run.py` starts the app on `HOST`/`PORT` from `.env` (default `127.0.0.1:5000`). |
| `requirements.txt` | Pinned packages: Flask, flask-cors, google-genai, pydantic, python-dotenv, requests. Needs Python 3.10+. |
| `app/__init__.py` | `create_app()`: loads config, enables CORS, opens the database, registers error handlers and the three route groups. |
| `app/config.py` | Reads settings from `backend/.env`: Gemini key and models, transcription mode and languages, database path, verification URL / token / timeout, upload limit, CORS origins. |
| `app/db.py` | One SQLite connection per request; creates the tables from `schema.sql` on start, adds the `app_order_id` column to older databases; `flask --app run init-db` command. |
| `app/schema.sql` | The three tables: `photo_ids` (agent photos), `delivery_agents` (name, Aadhaar, mobile, photo id) and `delivery_orders` (order id, delivery person, app, hostel, student, entry time). |
| `app/errors.py` | Returns every error as JSON `{ "error": "…" }`; Gemini failures become `502`. |
| `app/gemini.py` | Speech to form fields. `transcribe()` sends the recording to Gemini 3.5 Transcribe; `extract_entities()` asks Gemini Flash to return the seven form fields as JSON (schema in `CheckInEntities`). |
| `app/validation.py` | Cleans and checks form data: trims text, normalises mobile (10 digits), Aadhaar (12 digits) and order ID, reports missing or invalid fields, masks Aadhaar for listings. |
| `app/verification.py` | Matching with the student portal: posts the form values (plus `order_id`) to `ORDER_VERIFY_URL` (`http://localhost:5002/verify`) and turns the reply into `accepted` / `not_accepted`. Raises an error if the server is down, slow or replies unexpectedly. |
| `app/routes/extract.py` | `GET /api/health` and `POST /api/extract`: audio in → transcript + form fields out. |
| `app/routes/checkin.py` | `POST /checkin/submit`: validates, saves photo + agent + order in one transaction, verifies the order, returns the result. Also `GET /checkin/orders` (recent entries, Aadhaar masked) and `GET /checkin/photos/<id>`. |
| `app/routes/orders.py` | `GET /api/orders`: the whole `delivery_orders` table as JSON. |

## How a check-in flows

1. **Photo**: `CameraFeed` captures the agent's photo.
2. **Speak**: `SpeakButton` + `useAudioRecorder` record the agent; `api.js` posts the audio to `/api/extract`.
3. **Fill**: `extract.py` → `gemini.py` (transcribe, then extract fields) → `validation.py` cleans them → `fields.js` puts them in `DetailsForm`.
4. **Confirm**: the agent edits the form; `fields.js` checks every field before submit.
5. **Save**: `checkin.py` validates again and writes `photo_ids`, `delivery_agents` and `delivery_orders`.
6. **Match**: `verification.py` asks the student portal's `/verify` whether the order ID is registered and still `Expected`.
7. **Result**: `VerifyOverlay` shows **Accepted** or **Not accepted**.

## Run it

```bash
# 1. backend (http://127.0.0.1:5000), Python 3.10+
cd Delivery_portal/backend
python -m venv .venv && .venv\Scripts\activate        # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
python run.py                                          # needs GEMINI_API_KEY in backend/.env

# 2. frontend (http://localhost:5173), second terminal
cd Delivery_portal/frontend
npm install
npm run dev

# 3. for order matching, also run the student portal's orders server (port 5002)
cd Student_portal/backend && python orders_server.py
```

`backend/.env` holds `GEMINI_API_KEY` plus the optional settings listed in `backend/README.md`. The API reference is in `backend/README.md`; frontend details are in `frontend/README.md`.
