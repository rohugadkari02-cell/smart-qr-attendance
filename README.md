# SmartAttend – QR Attendance System

A responsive QR Attendance System frontend connected to Supabase Authentication and PostgreSQL.

## Features
- Student, Teacher and Admin sign-in using Supabase Auth
- Student and Teacher self-registration with email confirmation
- Administrator-only approval of student and teacher requests
- Student types a class name; the app validates it against an existing class and stores the matching class UUID
- Teacher creates a time-limited QR session using the secure `start_qr_session` database function
- Student scans the QR and marks attendance through `mark_qr_attendance`
- Attendance history and CSV export
- Responsive layout for mobile and desktop

## Supabase configuration
The frontend uses the project's Supabase URL and publishable key in `app.js`. A publishable key is intended for browser use; never place a Supabase secret/service-role key in frontend code.

Before publishing, verify:
- Row Level Security is enabled on all application tables
- RLS policies restrict each role to its permitted records
- `profiles`, `students`, `teachers`, `classes`, `subjects`, `student_requests`, `teacher_requests`, `qr_sessions`, and `attendance` match the expected schema
- The RPC functions `start_qr_session`, `mark_qr_attendance`, `approve_student_request`, `approve_teacher_request`, and `reject_registration` exist with the argument names documented in the project setup
- Supabase Auth email confirmation is enabled and the GitHub Pages URL is listed in Authentication → URL Configuration → Redirect URLs

## Registration flow
1. Student or Teacher creates an account.
2. Supabase sends an email confirmation message.
3. After confirming the email, the user signs in.
4. The app creates a pending registration request from the signup metadata.
5. Admin reviews and approves or rejects the request.
6. The dashboard becomes available after approval.

Administrator accounts must be provisioned securely by an existing administrator. Public Admin self-registration is intentionally disabled.

## Publish with GitHub Pages
1. Replace the repository's `index.html`, `app.js`, `style.css`, and `README.md` with these files.
2. Commit the changes to the `main` branch.
3. Open repository Settings → Pages and confirm deployment from `main` / root.
4. Open the published site over HTTPS.

## Important deployment checks
- Never expose a Supabase secret/service-role key.
- Test with dedicated test accounts before entering real student data.
- Confirm all RLS policies and RPC function permissions before production use.
- Camera scanning requires HTTPS (GitHub Pages supports HTTPS) and browser camera permission.
- The app expects the existing `student_requests.class_id` and `students.class_id` fields to reference `classes.id`.
- Teacher subject assignments must have `subjects.teacher_id` equal to the teacher's profile UUID.

## Run locally
Use a local web server (camera access does not reliably work from `file://`):
```bash
python -m http.server 8000
```
Then open `http://localhost:8000`.
