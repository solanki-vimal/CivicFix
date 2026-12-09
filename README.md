# CivicFix

A Web-Based Civic Issue Reporting and Resolution Tracking System.

A full-stack MERN web application where citizens report local infrastructure problems (potholes, garbage, broken streetlights, water leakage) with photos and GPS location. Issues are publicly visible, community-upvotable, and tracked through a complete resolution lifecycle by municipal authority accounts.

> **Status:** Phases 1–10 are implemented. Phase 11 (PWA setup and polish) is in progress; Phase 12 (deployment) is pending. Some implementation details still need integration verification.

---

## Progress by Phase

| Phase | Planned focus | Status |
|---|---|---|
| 1 | Repository setup, MongoDB Atlas, Express foundation, environment validation, Helmet, and rate limiting | Implemented |
| 2 | Local and Google auth, JWT cookie, Zod validation, password reset and email | Implemented; email service is provider-switchable |
| 3 | Department and category CRUD, Super Admin authorization, and category-to-department routing | Implemented |
| 4 | Issue lifecycle, geo search, pagination, status history, and upvotes | Implemented |
| 5 | Cloudinary image pipeline, Socket.IO status events, and analytics endpoints | Implemented |
| 6 | React/Vite foundation, cookie-aware API client, auth context, protected routes, and Google sign-in | Implemented |
| 7 | Public issue feed, map/list views, filters, infinite scroll, issue detail, timeline, comments, and upvotes | Implemented |
| 8 | Issue report form, validation, image preview, map pin, geolocation, and multipart submission | Implemented |
| 9 | Super Admin and department-scoped dashboards and management views | Implemented |
| 10 | In-app notifications, per-user real-time unread updates, status-change email, and official-comment badge | Implemented; integration verification remains |
| 11 | PWA setup, Cloudinary WebP optimization, API response consistency, profile page, password reset UI, upvote milestones, and role-view polish | Implemented; final role/account verification remains |
| 12 | Vercel, Render, and Atlas deployment, production configuration, published Postman collection, architecture diagram, and final testing | Pending |

**Phase 11 implemented:** manifest, 192px/512px app icons, service worker, app-shell precache, offline fallback/status, install guidance, Cloudinary WebP transformation, forgot/reset-password screens, editable profile display name, milestone notifications at 5/10/25/50/100 upvotes, standardized API responses, and role-scoped navigation/routes.

**Phase 11 verification:** the production client build and server syntax checks pass. The PWA was manually tested earlier; authenticated profile and milestone flows still need a live check with citizen and staff/admin accounts. API responses use a shared success envelope; see [API response shape](#api-response-shape).

The service worker is registered in production builds only. Use `npm run build` followed by `npm run preview` from `Client/` when checking install and offline behavior locally.

---

## Tech Stack (implemented so far)

**Backend**

| Layer | Technology |
|---|---|
| Runtime | Node.js |
| Server | Express.js |
| Database | MongoDB Atlas, Mongoose |
| Auth | Passport.js (Local + Google OAuth2), JWT, bcrypt |
| Validation | Zod |
| Email | Resend or Brevo, selected through `EMAIL_PROVIDER` |
| File storage | Multer (memory storage) + Cloudinary (resize/quality/WebP transform) |
| Real-time | Socket.io (authenticated user, issue, and department-admin rooms) |
| Security | Helmet, express-rate-limit, httpOnly/SameSite cookies |

**Frontend**

| Layer | Technology |
|---|---|
| Build tool | Vite |
| UI | React 18 |
| Routing | React Router 7 |
| HTTP client | Axios (`withCredentials: true` for the cookie-based JWT) |
| Forms | React Hook Form + Zod |
| Real-time | socket.io-client |
| PWA | Web app manifest, custom service worker, offline app shell |

React-Leaflet powers issue maps; Recharts powers the admin dashboards. The service worker is maintained in `Client/public/sw.js` without a PWA plugin.

---

## Getting Started

Backend and frontend run as two separate processes, in two terminals.

Create each local environment file from its template, then fill the required
server credentials and provider keys before starting the backend. The client
template contains only public API URLs; do not put secrets in `Client/.env`.
In PowerShell, from the repository root:

```powershell
Copy-Item Server/.env.example Server/.env
Copy-Item Client/.env.example Client/.env
```

**Backend:**
```bash
cd Server
npm install
npm run dev
```
Starts on `http://localhost:5000` (or the `PORT` you set in `.env`). Confirm it's running:
```bash
curl http://localhost:5000/health
```

**Frontend:**
```bash
cd Client
npm install
npm run dev
```
Starts on `http://localhost:5173`. This exact port matters — the backend's `CLIENT_URL`, CORS policy, and Socket.io CORS check are all set to `http://localhost:5173`; if Vite falls back to a different port because 5173 is already in use, requests will fail CORS.

### API response shape

Successful JSON API responses use `{ success: true, data, message?, meta? }`. `data` is always present (and is `null` when an action has no resource result). Pagination and additional counts are grouped in `meta`, for example:

```json
{
  "success": true,
  "data": [],
  "meta": {
    "pagination": { "page": 1, "limit": 20, "total": 0 }
  }
}
```

Errors use `{ success: false, message }`; internal stack traces are kept in server logs. Resource identifiers use MongoDB's `_id` field, including the authenticated user. Health endpoints and redirect-based Google OAuth are operational flow exceptions to the JSON API envelope.

### Environment Variables

**Server** — see `Server/.env.example` for the full list. `config/index.js` validates core settings and the selected email provider at startup:

- `PORT`, `NODE_ENV`, `CLIENT_URL`, `MONGO_URI`, `TRUST_PROXY_HOPS`
- `JWT_SECRET`, `JWT_EXPIRES_IN`
- `COOKIE_SAME_SITE` (`strict` locally; `none` by default in production for separately hosted Vercel/Render origins)
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL`
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
- `EMAIL_PROVIDER` (`resend` or `brevo`), the matching provider API key, and `EMAIL_FROM_ADDRESS`

**Client** — see `Client/.env.example`. Both fall back to sensible localhost defaults, so a `.env` file is optional for local development:

- `VITE_API_BASE_URL` (default `http://localhost:5000/api`)
- `VITE_SOCKET_URL` (default `http://localhost:5000`)

For Render, use `TRUST_PROXY_HOPS=1` so rate limits use the originating client IP. Set `CLIENT_URL` to the exact frontend origin with HTTPS and no trailing slash, and set the Google OAuth callback to the HTTPS backend URL. Production also requires a JWT secret of at least 32 characters. Cross-site cookies require `SameSite=None; Secure`; browsers that block third-party cookies may still reject cookies between the default `vercel.app` and `onrender.com` domains, so a shared custom site such as `app.example.com` and `api.example.com` is preferred.

### Deployment setup (Vercel + Render)

The repository includes `Client/vercel.json` for client-side route refreshes and a root `render.yaml` Blueprint for the API. In Vercel, import the repository and set the project root to `Client`; use the Vite build (`npm run build`) and output directory (`dist`). Set these Vercel environment variables for Production (and Preview if you want previews to use the API):

- `VITE_API_BASE_URL=https://<your-render-service>.onrender.com/api`
- `VITE_SOCKET_URL=https://<your-render-service>.onrender.com`

In Render, create a Blueprint from the repository root and provide the `sync: false` values prompted by the Blueprint. Set `MONGO_URI` to the Atlas URI for the presentation database, and set `CLIENT_URL` to the exact Vercel production origin. After the Render service is created, set `GOOGLE_CALLBACK_URL` to `https://<your-render-service>.onrender.com/api/auth/google/callback` and add the same URL to the Google OAuth client's authorized redirect URIs. The Blueprint selects Brevo; provide its API key and a verified sender address. Then update the Vercel variables with the actual Render URL and redeploy the frontend.

Do not set `PORT` manually in Render; the platform supplies it. The Blueprint uses Render's free web service plan, which sleeps when idle. Replace it with a paid plan if you later need an always-on demo.

---

## Project Structure

```
CivicFix/
├── README.md
├── LICENSE
└── Server/
    ├── server.js                    # App entry point
    ├── .env.example
    ├── config/
    │   ├── db.js                    # MongoDB connection
    │   ├── index.js                 # Environment variable validation
    │   ├── passport.js              # Local + Google OAuth2 strategies
    │   ├── cloudinary.js            # Cloudinary v2 credentials
    │   └── socket.js                # Socket.io init + emit helpers
    ├── controllers/
    │   ├── authController.js
    │   ├── departmentController.js  # includes getDepartmentAnalytics
    │   ├── categoryController.js
    │   ├── issueController.js       # includes getIssuesAnalyticsSummary
    │   └── commentController.js
    ├── middleware/
    │   ├── auth.js                  # protect + authorize(...roles)
    │   ├── errorHandler.js          # includes Multer error handling
    │   ├── rateLimiter.js           # authLimiter + generalLimiter
    │   ├── validate.js              # generic Zod body + query validators
    │   └── upload.js                # Multer memory storage config
    ├── models/
    │   ├── User.js
    │   ├── Department.js
    │   ├── Category.js
    │   ├── Issue.js
    │   ├── StatusHistory.js
    │   ├── Comment.js
    │   └── Notification.js
    ├── routes/
    │   ├── authRoutes.js
    │   ├── departmentRoutes.js      # includes /:id/analytics
    │   ├── categoryRoutes.js
    │   ├── issueRoutes.js           # includes /analytics/summary
    │   └── commentRoutes.js         # nested under /api/issues/:id/comments
    ├── utils/
    │   ├── AppError.js
    │   ├── generateToken.js         # JWT signing + cookie helper
    │   ├── sendEmail.js             # Provider-neutral email templates and interface
    │   └── uploadToCloudinary.js    # buffer -> Cloudinary stream upload
    └── validators/
        ├── authValidators.js
        ├── departmentValidators.js
        ├── categoryValidators.js
        ├── issueValidators.js
        └── commentValidators.js

Client/
├── index.html
├── vite.config.js
├── .env.example
└── src/
    ├── main.jsx                     # entry point: Router + AuthProvider + SocketProvider
    ├── App.jsx                      # route definitions
    ├── index.css                    # design tokens (palette, type, status colors)
    ├── api/
    │   ├── axiosClient.js           # withCredentials: true for the cookie-based JWT
    │   └── authApi.js
    ├── context/
    │   ├── AuthContext.jsx
    │   └── SocketContext.jsx
    ├── components/
    │   ├── ProtectedRoute.jsx
    │   ├── PublicOnlyRoute.jsx
    │   ├── AuthLayout.jsx           # shared split-panel shell for Login/Signup
    │   ├── FormField.jsx            # labeled input, optional show/hide toggle
    │   └── GoogleButton.jsx
    ├── pages/
    │   ├── LoginPage.jsx
    │   ├── SignupPage.jsx
    │   └── DashboardPage.jsx        # placeholder protected page
    └── validation/
        └── authSchemas.js           # mirrors Server/validators/authValidators.js
```

---

## Testing Approach

Each phase's models are tested and validated against a live MongoDB Atlas connection before controllers/routes are built on top of them — schema correctness is established first, per the course's schema-first requirement.

Controllers and routes are tested end-to-end using the Talend API Tester browser extension against a running local server connected to live Atlas: request/response shapes, status codes, authorization boundaries, rate limiting, cookie behavior, and edge cases (duplicate keys, invalid tokens, cross-role access) are all verified manually before a phase is considered complete.

Frontend features are tested manually in-browser against the real running backend — actual clicks and form input, not just that a component renders — checking both the visible behavior and the browser console/network tab for anything that fails silently.

---

## Additional Backend Hardening

These items were identified during a later server review and are not separate phases in the supplied plan. User-role changes and their department-head synchronization now commit in one MongoDB transaction.

Issue status transitions are enforced on the server and reflected in the issue-management form: pending → open/rejected; open → in progress/resolved/rejected; in progress → open/resolved/rejected; resolved or rejected → open.

Issue image uploads now use one three-image limit across the client, route, middleware, and schema. Successfully uploaded Cloudinary assets are removed if another upload or the issue/history transaction fails.

## License

This project is licensed under the [MIT License](LICENSE).
