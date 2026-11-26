# VoiceAuth — Guard Portal (Staff Dashboard)

The guard / staff side of VoiceAuth: a **Flutter** dashboard where security staff log in and look up students, registered orders and delivery-agent entry logs, backed by a small **Flask + SQLite** login server.

## Code organization

```
guard_portal/
├── lib/
│   └── main.dart                  the whole Flutter app (one file)
├── backend/                       Python + Flask + SQLite
│   ├── auth_utils.py              password hashing helpers
│   ├── staff_database_init.py     staff.db (staff accounts)
│   ├── staff_login_server.py      staff register / login API → port 5021
│   └── dovenv/                    local Python virtual environment (not source)
├── web/                           Flutter web shell: index.html, manifest.json, icons
├── android/ ios/ linux/ macos/ windows/   generated Flutter platform projects
├── pubspec.yaml                   app name, Dart SDK and package dependencies
├── pubspec.lock                   exact package versions
├── analysis_options.yaml          lint rules (flutter_lints; generated folders excluded)
├── .metadata                      Flutter tool bookkeeping (don't edit)
├── gurad.iml                      IntelliJ / Android Studio module file
└── .gitignore
```

`build/`, `.dart_tool/` and `.idea/` are created by Flutter and the IDE and are not part of the source.

### `lib/main.dart`

| Part | Role |
| --- | --- |
| `main()` / `VoiceAuthDashboardApp` | Starts the app; Material 3 theme (indigo seed, black buttons, white cards); opens on `LoginPage`. |
| `ApiService` | All calls to the staff server at `http://127.0.0.1:5021`: `login()`, `register()` and `fetchList(endpoint)` for the dashboard tables. |
| `DemoData` | Sample students, orders and delivery logs used in demo mode; `getTab(i)` returns the list for a tab. |
| `LoginPage` | Username + password login. On success opens the dashboard; if the server can't be reached it shows "Cannot connect to Flask server.". **Test Demo Login** opens the dashboard with `DemoData` instead of the server. Links to registration. |
| `RegisterPage` | New staff account: first name, last name, username, email, password. Goes back to login after success. |
| `DashboardPage` | App bar with "Signed in as …", **Refresh** and **Logout**. A side `NavigationRail` with three tabs: **Students**, **Orders** and **Delivery Logs**. Each tab has a search box that filters rows on any column, and shows its data in a `DataTable`. |

Tab data comes from `GET /students`, `GET /orders` and `GET /delivery-logs` on the staff server (or from `DemoData` in demo mode).

### Backend files

| File | Role |
| --- | --- |
| `auth_utils.py` | `generate_password_hash()` (PBKDF2-SHA256, random salt, stored as `salt$hash`) and `check_password_hash()`. Same helper as in the student portal. |
| `staff_database_init.py` | Creates `staff.db` with the `staff` table (`staff_id`, `username`, `first_name`, `last_name`, `email`, `password`); `username` and `email` are unique. Exposes `get_db_connection()` and runs `init_db()` on import. |
| `staff_login_server.py` | Flask app on **port 5021** with CORS enabled (the Flutter web app runs on a different port). `GET /` welcome message, `POST /register` (all five fields required, password hashed), `POST /login` (`200` on success, `401` otherwise). |

> The dashboard tabs call `/students`, `/orders` and `/delivery-logs`, which `staff_login_server.py` does not serve yet, so with a real login those tabs show an error. Use **Test Demo Login** to see the dashboard with sample data until those endpoints are added.

### Dependencies

- **Flutter app** (`pubspec.yaml`): Dart SDK `^3.14.0`, `http` for the API calls, `material_ui`; `flutter_lints` for linting.
- **Backend**: `Flask` and `flask-cors` (installed in `backend/dovenv`).

## Run it

```bash
# 1. backend (http://127.0.0.1:5021)
cd guard_portal/backend
python -m venv dovenv && dovenv\Scripts\activate     # or reuse the existing dovenv
pip install flask flask-cors
python staff_login_server.py

# 2. Flutter app (second terminal)
cd guard_portal
flutter pub get
flutter run -d chrome
```

Register a staff account on the login screen, then log in, or use **Test Demo Login**.
