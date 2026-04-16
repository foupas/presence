# Electronic Attendance Register - PRD

## Original Problem Statement
Δημιουργία εφαρμογής ηλεκτρονικού παρουσιολογίου που:
- Εισάγει δεδομένα από Excel αρχείο (εκπαιδευτές, μαθήματα, αναθέσεις)
- Κάθε εκπαιδευτής έχει μοναδικό QR code
- Σκανάρισμα QR code καταγράφει παρουσία
- Υποστήριξη αναπληρώσεων
- Εξαγωγή ενημερωμένου Excel

## Architecture
- **Backend**: FastAPI + MongoDB (Motor async driver)
- **Frontend**: React + Tailwind CSS + Shadcn UI
- **Auth**: JWT-based admin login with bcrypt password hashing
- **QR Generation**: Python qrcode library (server-side)
- **Excel Parsing**: openpyxl

## User Personas
- **Admin**: Manages the attendance system, imports Excel, views records, exports data
- **Instructor**: Scans their QR code to record attendance (public scanner page)

## Core Requirements
1. Excel import (INSTRUCTORS, LESSONS_MASTER, ASSIGNMENTS, ΗΜΕΡΟΜΗΝΙΕΣ sheets)
2. QR code generation per instructor
3. QR scanning attendance recording
4. Substitution recording with lesson selection
5. Attendance records with filtering
6. Excel export with ATTENDANCE_LOG sheet
7. Admin authentication

## What's Been Implemented (2026-04-16)
- Full backend with 14 API endpoints
- Admin auth with JWT tokens
- Auto-import of Excel on startup (88 instructors, 143 lessons)
- QR code generation per instructor
- QR scanner page with camera + manual input
- Attendance recording (regular + substitution)
- Dashboard with stats and recent activity
- Instructors list with search
- Instructor detail with QR code, lessons, attendance history
- Attendance records page with filters (date, specialization, type, search)
- Import/Export page
- Swiss & High-Contrast design theme

## Testing Results
- Backend: 100% pass rate
- Frontend: 95% pass rate (minor loading state timeout)

## Prioritized Backlog
### P0 (Critical) - Done
- [x] Admin login
- [x] Excel import
- [x] QR code generation
- [x] Attendance recording
- [x] Substitution recording

### P1 (Important)
- [ ] Bulk QR code download/print
- [ ] Weekly schedule view
- [ ] Per-week attendance summary
- [ ] Email notifications

### P2 (Nice to have)
- [ ] Multi-admin support
- [ ] Instructor self-service portal
- [ ] Real-time attendance dashboard
- [ ] Analytics and reports

## Next Tasks
1. Add bulk QR code print functionality
2. Add weekly schedule view based on ΗΜΕΡΟΜΗΝΙΕΣ sheet data
3. Add per-instructor hours tracking summary
4. Add data validation on Excel import
