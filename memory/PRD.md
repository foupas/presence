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
- Full backend with 19+ API endpoints
- Admin auth with JWT tokens
- Auto-import of Excel on startup (88 instructors, 143 lessons)
- QR code generation per instructor
- **CHECK-IN / CHECK-OUT SYSTEM**: Smart scan detects if instructor is checking in or out
- Live tracking of currently checked-in instructors
- Auto-calculation of hours on checkout
- **Auto-update of Excel file** on checkout (ΣΥΝΟΛΟ, ΥΠΟΛΟΙΠΟ, ΩΡΕΣ ΑΝΑΠΛ columns + SESSIONS sheet)
- Substitution support (substitute checks in for another instructor's lesson)
- Live Dashboard page (/live) - full-screen real-time view
- QR Scanner page (/scan) - public access
- Dashboard with live stats and active sessions
- Attendance records page with filters (date, specialization, type, status)
- Import/Export page
- Swiss & High-Contrast design theme

## Testing Results
- Backend: 100% (19/19 API tests)
- Frontend: 85% (core functionality working)

## Prioritized Backlog
### P0 (Critical) - Done
- [x] Admin login
- [x] Excel import
- [x] QR code generation
- [x] Attendance recording
- [x] Substitution recording

### P1 (Important)
- [x] Bulk QR code download/print (88 QR codes grid with Print All)
- [x] Weekly schedule view (week selector, dates bar, lessons per specialization, status)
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
