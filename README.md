# SmartAttend – QR Attendance System

A responsive browser-based prototype with Teacher and Admin password login.

## Demo login
| Role | User ID | Password |
|---|---|---|
| Admin | `admin` | `admin123` |
| Teacher | `teacher` | `teach123` |


## Features
- Separate Teacher and Admin password login dashboards
- Teacher can create a time-limited QR session
- Student can scan the QR using a camera
- Prevents duplicate attendance for the same session
- Admin can add student demo accounts
- Attendance history and CSV export
- Responsive layout for mobile and desktop

## Run locally
Open `index.html` in a modern browser. For camera scanning, use localhost or HTTPS:
1. Install Python if needed.
2. Open a terminal in this folder.
3. Run `python -m http.server 8000`
4. Visit `http://localhost:8000`

## Publish using GitHub Pages
1. Sign in to GitHub and create a **public repository** named `smart-qr-attendance`.
2. Upload `index.html`, `style.css`, `app.js`, and `README.md` to the repository root.
3. Open **Settings → Pages**.
4. Under **Build and deployment**, select **Deploy from a branch**.
5. Select branch `main` and folder `/ (root)`, then Save.
6. Wait for GitHub Pages to publish. Your website URL will be shown on that Pages screen.

## Important limitation
This is a front-end demonstration. It stores users, QR sessions and attendance in the browser's `localStorage`. Data is not shared between different phones/computers, and demo passwords are not secure. It is **not suitable for official college attendance** yet. A real multi-device deployment needs a backend database and server-side authentication (for example Firebase Authentication + Firestore or a custom API), plus teacher/admin authorization and audit controls. Do not use real student personal data in this demo.

QR code and camera scanning libraries are loaded from public CDNs, so internet access is required for those features.


## Login scope
Only Teacher and Admin login are enabled in this build. Student self-registration and Student login are not included.
