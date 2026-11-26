# VoiceAuth — Student Portal

VoiceAuth is an automated security authentication system that streamlines campus entry for delivery personnel using Speech-to-Text (STT) technology. It replaces manual gate logbooks with a dual-interface workflow: a student-facing web portal to pre-register expected deliveries, and a voice-activated kiosk for the security gate.

This folder is the **student side**: students create an account, log in, and register the deliveries they are expecting. The delivery kiosk (`../Delivery_portal`) checks every arriving order against these registrations through the `/verify` endpoint.

## Team Details

| Name | Enrollment No |
| :--- | :--- |
| Nikhil Gohel | 26M2124 |
| Pratyush Gadge | 26M2103 |
| Vipul Yadav | 26M2131 |

## Code organization

```
Student_portal/
├── backend/                       Python + Flask + SQLite
│   ├── auth_utils.py              password hashing helpers
│   ├── database_init.py           users.db (student accounts)
│   ├── login_server.py            register / login API          → port 5001
│   ├── orders_db.py               orders.db (registered deliveries)
│   ├── orders_server.py           deliveries + /verify API      → port 5002
│   ├── voiceauth_stt_api.py       early Whisper speech-to-text prototype
│   ├── start_servers.py           starts the servers in one go
│   ├── requirements_backend.txt
│   └── .gitignore                 keeps *.db and __pycache__ out of git
├── frontend/
│   ├── student-login/             React + Vite login / register page → port 5175
│   ├── student-portal/            React + Vite student dashboard     → port 5177
│   ├── package-lock.json          empty placeholder (no root package)
│   └── requirements_frontend.txt  empty placeholder
├── .gitignore
└── .gitattributes
```

### Backend files

| File | Role |
| --- | --- |
| `auth_utils.py` | `generate_password_hash()` salts and hashes a password with PBKDF2-SHA256 (100 000 rounds) and stores it as `salt$hash`; `check_password_hash()` verifies a login attempt against it. |
| `database_init.py` | Creates `users.db` with the `users` table (`id`, `username`, `password`) and exposes `get_db_connection()`. Runs `init_db()` on import. |
| `login_server.py` | Flask app on **port 5001**. `POST /register` creates a student (username = student email, hashed password); `POST /login` checks the password and stores the username in the Flask session cookie. `GET /` is a welcome message. |
| `orders_db.py` | Creates `orders.db` with the `deliveries` table (`id`, `username`, `order_id`, `platform`, `item`, `expected_date`, `status` default `Expected`) and exposes `get_db_connection()`. Runs `init_db()` on import. |
| `orders_server.py` | Flask app on **port 5002**. Uses the same `secret_key` as the login server, so it can read the session set at login. See the endpoint table below. |
| `voiceauth_stt_api.py` | Early prototype of the kiosk's speech-to-text: loads `openai/whisper-base` through Hugging Face `transformers` and exposes `POST /transcribe` (WAV file in, text out) on Flask's default port 5000. The kiosk in `Delivery_portal` no longer uses it. |
| `start_servers.py` | Runs `database_init.py`, then starts `login_server.py` and `voiceauth_stt_api.py` as child processes and stops both on Ctrl+C. It does **not** start `orders_server.py`; run that separately. |
| `requirements_backend.txt` | `Flask`, plus `numpy`, `torch` and `transformers` for the Whisper prototype. |

#### `orders_server.py` endpoints

| Method | Path | Used by | What it does |
| --- | --- | --- | --- |
| `GET` | `/me` | student portal | Returns the logged-in username, or `401` if not logged in |
| `POST` | `/logout` | student portal | Clears the session |
| `GET` | `/deliveries` | student portal | The logged-in student's deliveries, newest first |
| `POST` | `/deliveries` | student portal | Registers a delivery: `order_id`, `platform`, `item`, `expected_date` |
| `PATCH` | `/deliveries/<id>` | — | Changes a delivery's `status` (e.g. to `Received`) |
| `POST` | `/verify` | delivery kiosk | Looks up `order_id` among deliveries still marked `Expected`: `{"verified": true, "delivery": {...}}`, or `404 {"verified": false}` |

### Frontend apps

Both apps are plain React + Vite (no Tailwind) and share the same look through their own `App.css`.

| File | Role |
| --- | --- |
| `student-login/index.html` | Page shell, title "VoiceAuth \| Student Login" |
| `student-login/src/main.jsx` | Mounts `LoginPage` and loads `App.css` |
| `student-login/src/LoginPage.jsx` | One card that switches between **Log in** and **Register**. Posts `{username, password}` to `/login` or `/register`; after a successful login it redirects to the portal at `http://localhost:5177`. |
| `student-login/src/App.css` | Page, card, form and button styles |
| `student-login/vite.config.js` | Dev server on port 5175; proxies `/login` and `/register` to `localhost:5001` |
| `student-portal/index.html` | Page shell, title "VoiceAuth \| Student Portal" |
| `student-portal/src/main.jsx` | Mounts `Portal` and loads `App.css` |
| `student-portal/src/Portal.jsx` | Checks the session with `/me` (sends the user back to the login page at `localhost:5175` if not logged in). Sidebar with three pages: **Overview** (Expected / Received / Total counts and the 5 latest deliveries), **Register delivery** (platform, order ID, item, expected date) and **My deliveries** (deliveries still `Expected`). `DeliveryTable` renders the tables. **Log out** calls `/logout`. |
| `student-portal/src/App.css` | Sidebar, cards, stats, form, table and status-badge styles |
| `student-portal/vite.config.js` | Dev server on port 5177; proxies `/me`, `/logout` and `/deliveries` to `localhost:5002` |
| `*/package.json` | Scripts `dev` and `build`; depends on `react`, `react-dom`, `vite`, `@vitejs/plugin-react` |

### How the login carries over between ports

Both pages are reached through Vite proxies on `localhost`. The login server sets a Flask session cookie for `localhost`; browsers don't separate cookies by port, so the portal sends the same cookie to the orders server. Because both servers use the same `secret_key`, the orders server can read who is logged in.

## Run it

```bash
# backend (two terminals, from Student_portal/backend)
pip install Flask
python login_server.py          # http://localhost:5001
python orders_server.py         # http://localhost:5002

# frontend (two more terminals)
cd frontend/student-login  && npm install && npm run dev    # http://localhost:5175
cd frontend/student-portal && npm install && npm run dev    # http://localhost:5177
```

Open http://localhost:5175, register, log in, and register a delivery. The databases (`users.db`, `orders.db`) are created in `backend/` on first run.
