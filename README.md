# AgroSphere

AgroSphere is a field operations system for agricultural outgrower programmes. Field agents capture farmer and crop data on a phone, including when they are offline. Headquarters reviews that data, sets prices and locations, and manages the programme from a web dashboard.

The project has three modules:

| Module | Folder | What it does |
| --- | --- | --- |
| **Backend API** | `backend/` | Express server and MySQL database. Creates its tables on startup and stores farmers, purchases, mappings, aggregation, and HQ configuration. |
| **Admin web** | `admin-web/` | Headquarters dashboard. Analytics, Excel import and export, and the HQ Setup Console. |
| **Mobile app** | `mobile-app/` | Field app for agents. Works offline in the browser (installable PWA) and as an Android app. |

Field work covered by the mobile app:

- **Registration** — onboard farmers and issue grower codes
- **Input supply** — record seeds, seedlings, and other inputs
- **Buying** — weigh bags and record purchases
- **Farm mapping** — capture GPS farm boundaries
- **Training** — record attendance and open training materials
- **Field activities** — record work done on a farmer's field
- **Aggregation** — load, offload, clean, process, and dispatch crop

Records are saved on the device first, then sent to the API with **Sync** when the phone is online.

## Requirements

- [Node.js](https://nodejs.org/) 22 (the Android build workflow uses Node 22)
- [MySQL](https://dev.mysql.com/) 8
- For the Android app: JDK 21 and Android Studio

## 1. Database

Create an empty database. The name must match `DB_NAME` in the backend environment file:

```sql
CREATE DATABASE agrosphere CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

The API creates every table the first time it starts, and it inserts sample locations, crops, and two field agents when those tables are empty. No other SQL needs to be run.

## 2. Backend API

From `backend/`, create a `.env` file (this file is gitignored):

```env
DB_HOST=127.0.0.1
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_NAME=agrosphere
PORT=5000
JWT_SECRET=a-long-random-string
SUPER_ADMIN_USERNAME=ict
SUPER_ADMIN_EMAIL=ict@agrosphere.local
SUPER_ADMIN_PASSWORD=choose-a-password
```

Install dependencies and start the server:

```bash
cd backend
npm install
node server.js
```

You should see `AgroSphere API running on http://localhost:5000`.

Check the database connection:

```bash
curl http://localhost:5000/api/health
```

A healthy response is `{ "status": "ok", "message": "Backend & MySQL connected" }`.

On a fresh database the API seeds two field logins:

| Username | Password | District |
| --- | --- | --- |
| `kadoma` | `1234` | Kadoma |
| `murewa` | `1234` | Murewa |

Change or replace these from **HQ Setup Console** before any real use. They are phone logins, separate from admin accounts.

The first time the API starts, it creates an ICT super admin from `SUPER_ADMIN_USERNAME`, `SUPER_ADMIN_EMAIL`, and `SUPER_ADMIN_PASSWORD`. Sign in to the admin site with that email or username. Change the password after the first sign-in. The value stays in `backend/.env`, which is not committed.

## 3. Admin web

The dashboard talks to the API on port `5000` while you are in development. Start the backend first.

```bash
cd admin-web
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173) and sign in.

Admin access has three roles:

- **ICT super admin** — creates organisational admins, district admins, and other ICT accounts. Adds provinces, districts, and wards. Resets passwords for every admin account.
- **Organisational admin** — one active account per district. Creates district admins for that home district and resets their passwords.
- **District admin** — uses the dashboard and HQ tools. Cannot create accounts or reset other people's passwords.

Every admin picks the district they are working in and can switch at any time. The home district does not lock the data they can open. Each change is stored with the signed-in person's name and the district they were working in.

In development the admin site is proxied to the API, so sign-in stays on port 5173. Restart `npm run dev` after pulling this change.

Useful screens:

- **Admin accounts** — ICT and organisational admins manage people and review who did what
- **Analytics Overview** — farmers, purchases, weight, and spend
- **HQ Setup Console** — locations (ICT only), crop prices, inputs, processing centers, training materials, field agents, and APK releases
- **Import Excel Data** — bulk load farmers, buying, inputs, and training
- Data tabs for farmers, input supply, buying, farm mapping, training, field activities, and aggregation, each with Excel export

Production build:

```bash
cd admin-web
npm run build
```

## 4. Mobile app

In development the field app also calls the API on port `5000` of the same machine. Start the backend first.

```bash
cd mobile-app
npm install
npm run dev
```

Open [http://localhost:5173/app/](http://localhost:5173/app/).

If the admin site is already using port 5173, Vite moves this app to the next free port (often `5174`). The path stays `/app/`, for example [http://localhost:5174/app/](http://localhost:5174/app/).

Sign in with a field agent such as `kadoma` / `1234`. The first login needs the API. After that, new records stay on the device (IndexedDB) until you tap **Sync**.

On a phone browser you can install it as an app (Chrome: menu, then **Install app** or **Add to Home screen**. Safari: Share, then **Add to Home Screen**).

### Android

```bash
cd mobile-app
npm install
npm run build
npx cap sync android
npx cap open android
```

In Android Studio, run the `app` configuration on a device or emulator. A debug APK can also be built from the command line:

```bash
cd mobile-app/android
gradlew.bat assembleDebug
```

The APK is written to `mobile-app/android/app/build/outputs/apk/debug/app-debug.apk`. On macOS or Linux use `./gradlew assembleDebug`.

Upload a release from **HQ Setup Console** so phones can download the latest APK from `http://localhost:5000/download/latest.apk`.

A push to `main` also builds a debug APK with GitHub Actions (`.github/workflows/build-apk.yml`).

## Run everything from one server

Build both front ends, then start the API. It serves the admin site at `/` and the field app at `/app/`.

```bash
cd admin-web
npm install
npm run build

cd ../mobile-app
npm install
npm run build

cd ../backend
npm install
node server.js
```

| App | URL |
| --- | --- |
| Admin dashboard | [http://localhost:5000](http://localhost:5000) |
| Field app | [http://localhost:5000/app/](http://localhost:5000/app/) |
| API health | [http://localhost:5000/api/health](http://localhost:5000/api/health) |

In production the front ends call the API on the same origin. In development (`npm run dev`) they call `http://<this-machine>:5000`, so the backend must be running on port 5000.
