from dotenv import load_dotenv
from pathlib import Path

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

from fastapi import FastAPI, APIRouter, HTTPException, Request, UploadFile, File, Depends
from fastapi.responses import StreamingResponse, JSONResponse
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
import uuid
import bcrypt
import jwt
import io
import base64
import qrcode
import openpyxl
import asyncio
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone, timedelta
from pydantic import BaseModel, Field
from typing import Optional
from bson import ObjectId

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

app = FastAPI()
api_router = APIRouter(prefix="/api")

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

JWT_ALGORITHM = "HS256"

def get_jwt_secret():
    return os.environ["JWT_SECRET"]

def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")

def verify_password(plain: str, hashed: str) -> bool:
    return bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))

def create_access_token(user_id: str, email: str) -> str:
    payload = {"sub": user_id, "email": email, "exp": datetime.now(timezone.utc) + timedelta(minutes=60), "type": "access"}
    return jwt.encode(payload, get_jwt_secret(), algorithm=JWT_ALGORITHM)

def create_refresh_token(user_id: str) -> str:
    payload = {"sub": user_id, "exp": datetime.now(timezone.utc) + timedelta(days=7), "type": "refresh"}
    return jwt.encode(payload, get_jwt_secret(), algorithm=JWT_ALGORITHM)

async def get_current_user(request: Request) -> dict:
    token = request.cookies.get("access_token")
    if not token:
        auth_header = request.headers.get("Authorization", "")
        if auth_header.startswith("Bearer "):
            token = auth_header[7:]
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        payload = jwt.decode(token, get_jwt_secret(), algorithms=[JWT_ALGORITHM])
        if payload.get("type") != "access":
            raise HTTPException(status_code=401, detail="Invalid token type")
        user = await db.users.find_one({"_id": ObjectId(payload["sub"])})
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        user["_id"] = str(user["_id"])
        user.pop("password_hash", None)
        return user
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")

# --- Models ---
class LoginRequest(BaseModel):
    email: str
    password: str

class CheckInRequest(BaseModel):
    instructor_id: str
    lesson_uid: str
    is_makeup: bool = False  # True = αναπλήρωση (make-up for missed lesson)

class CheckOutRequest(BaseModel):
    instructor_id: str
    session_id: str

class ScanRequest(BaseModel):
    instructor_id: str

# --- Auth ---
@api_router.post("/auth/login")
async def login(req: LoginRequest):
    email = req.email.strip().lower()
    user = await db.users.find_one({"email": email})
    if not user or not verify_password(req.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    user_id = str(user["_id"])
    access_token = create_access_token(user_id, email)
    refresh_token = create_refresh_token(user_id)
    response = JSONResponse(content={
        "id": user_id, "email": user["email"], "name": user.get("name", ""),
        "role": user.get("role", "user"), "access_token": access_token
    })
    response.set_cookie(key="access_token", value=access_token, httponly=True, secure=False, samesite="lax", max_age=3600, path="/")
    response.set_cookie(key="refresh_token", value=refresh_token, httponly=True, secure=False, samesite="lax", max_age=604800, path="/")
    return response

@api_router.get("/auth/me")
async def get_me(user=Depends(get_current_user)):
    return user

@api_router.post("/auth/logout")
async def logout():
    response = JSONResponse(content={"message": "Logged out"})
    response.delete_cookie("access_token", path="/")
    response.delete_cookie("refresh_token", path="/")
    return response

# --- Excel Upload ---
@api_router.post("/excel/upload")
async def upload_excel(file: UploadFile = File(...), user=Depends(get_current_user)):
    content = await file.read()
    wb = openpyxl.load_workbook(io.BytesIO(content), data_only=True)
    
    counts = {"instructors": 0, "lessons": 0, "assignments": 0, "weeks": 0}

    if 'INSTRUCTORS' in wb.sheetnames:
        ws = wb['INSTRUCTORS']
        for row in ws.iter_rows(min_row=2, values_only=True):
            if row[0] and row[1]:
                await db.instructors.update_one(
                    {"instructor_id": str(row[0]).strip()},
                    {"$set": {"instructor_id": str(row[0]).strip(), "display_name": str(row[1]).strip(),
                              "active": str(row[2]).strip().upper() == 'TRUE' if row[2] else True,
                              "updated_at": datetime.now(timezone.utc).isoformat()}},
                    upsert=True)
                counts["instructors"] += 1

    if 'LESSONS_MASTER' in wb.sheetnames:
        ws = wb['LESSONS_MASTER']
        for row in ws.iter_rows(min_row=2, values_only=True):
            if row[0] and row[1]:
                tab = str(row[0]).strip()
                name = str(row[1]).strip()
                sid = str(row[3]).strip() if row[3] else ""
                uid = f"{tab}_{name}_{sid}"
                await db.lessons.update_one(
                    {"lesson_uid": uid},
                    {"$set": {"lesson_uid": uid, "tab_name": tab, "lesson_name": name,
                              "scheduled_display_name": str(row[2]).strip() if row[2] else "",
                              "scheduled_instructor_id": sid,
                              "active": str(row[4]).strip().upper() == 'TRUE' if row[4] else True,
                              "updated_at": datetime.now(timezone.utc).isoformat()}},
                    upsert=True)
                counts["lessons"] += 1

    if 'ASSIGNMENTS' in wb.sheetnames:
        ws = wb['ASSIGNMENTS']
        for row in ws.iter_rows(min_row=2, values_only=True):
            if row[0] and row[1] and row[2]:
                iid = str(row[0]).strip()
                tab = str(row[1]).strip()
                name = str(row[2]).strip()
                auid = f"{iid}_{tab}_{name}"
                await db.assignments.update_one(
                    {"assign_uid": auid},
                    {"$set": {"assign_uid": auid, "instructor_id": iid, "tab_name": tab,
                              "lesson_name": name, "updated_at": datetime.now(timezone.utc).isoformat()}},
                    upsert=True)
                counts["assignments"] += 1

    if 'ΗΜΕΡΟΜΗΝΙΕΣ' in wb.sheetnames:
        ws = wb['ΗΜΕΡΟΜΗΝΙΕΣ']
        for row in ws.iter_rows(min_row=2, max_row=20, values_only=True):
            if row[0]:
                wl = str(row[0]).strip()
                dates = {}
                for i, day in enumerate(['monday', 'tuesday', 'wednesday', 'thursday', 'friday']):
                    v = row[i + 1] if i + 1 < len(row) else None
                    if v and isinstance(v, datetime):
                        dates[day] = v.isoformat()
                if dates:
                    await db.weeks.update_one(
                        {"week_label": wl},
                        {"$set": {"week_label": wl, "dates": dates, "updated_at": datetime.now(timezone.utc).isoformat()}},
                        upsert=True)
                    counts["weeks"] += 1

    # Build lesson-to-row mapping for Excel updates
    await build_excel_mapping(wb)

    # Save file to disk
    with open(ROOT_DIR / 'uploaded_excel.xlsx', 'wb') as f:
        f.write(content)

    # Rebuild all cached data
    await cache_excel_hours()
    
    # Clear old sessions if this is a fresh import
    old_sessions = await db.sessions.count_documents({})
    
    return {
        "message": "Excel imported successfully! All data refreshed.",
        "previous_sessions": old_sessions,
        **{f"{k}_added": v for k, v in counts.items()}
    }


async def build_excel_mapping(wb):
    """Build a mapping of lesson_uid -> {sheet, row, col_total, col_remaining, col_sub_hours}"""
    await db.excel_mapping.delete_many({})
    
    # Each specialization sheet has same structure:
    # Row 5 = headers, Row 7+ = lessons
    # Col A = lesson name, Col B = type, Col C = instructor, Col D = weekly hours
    # Col E = substitution hours (ΩΡΕΣ ΑΝΑΠΛ), Col F = total done (ΣΥΝΟΛΟ), Col H = remaining (ΥΠΟΛΟΙΠΟ)
    
    skip_sheets = {'ΗΜΕΡΟΜΗΝΙΕΣ', 'Φύλλο1', 'Application Url', 'ΚΕΝΟ', 'RAW_LINES', 
                   'INSTRUCTORS', 'ASSIGNMENTS', 'LESSONS_MASTER', 'SESSIONS', 'AUTO_HELP', 'ATTENDANCE_LOG'}
    
    for sheet_name in wb.sheetnames:
        if sheet_name in skip_sheets:
            continue
        ws = wb[sheet_name]
        for row_idx in range(7, min(ws.max_row + 1, 50)):
            lesson_name = ws.cell(row=row_idx, column=1).value
            instructor_name = ws.cell(row=row_idx, column=3).value
            if not lesson_name or not instructor_name:
                continue
            
            lesson_name = str(lesson_name).strip()
            instructor_name = str(instructor_name).strip()
            
            # Find the instructor_id from display_name
            instructor = await db.instructors.find_one({"display_name": instructor_name}, {"_id": 0})
            instructor_id = instructor["instructor_id"] if instructor else ""
            
            lesson_uid_candidate = f"{sheet_name}_{lesson_name}_{instructor_id}"
            
            # Check if this lesson_uid exists
            lesson = await db.lessons.find_one({"lesson_uid": lesson_uid_candidate}, {"_id": 0})
            if not lesson:
                # Try matching by tab_name and lesson_name alone
                lesson = await db.lessons.find_one({
                    "tab_name": sheet_name,
                    "lesson_name": lesson_name,
                    "scheduled_display_name": instructor_name
                }, {"_id": 0})
            
            uid = lesson["lesson_uid"] if lesson else lesson_uid_candidate
            
            await db.excel_mapping.update_one(
                {"lesson_uid": uid},
                {"$set": {
                    "lesson_uid": uid,
                    "sheet_name": sheet_name,
                    "row": row_idx,
                    "col_total": 6,       # F = ΣΥΝΟΛΟ
                    "col_remaining": 8,   # H = ΥΠΟΛΟΙΠΟ
                    "col_sub_hours": 5,   # E = ΩΡΕΣ ΑΝΑΠΛ
                    "col_weekly_hours": 4, # D = ΩΡΕΣ ΕΒΔ
                    "instructor_name": instructor_name,
                    "lesson_name": lesson_name
                }},
                upsert=True
            )


def update_excel_file(session_data):
    """Update the Excel file with attendance data after checkout.
    
    Each sheet has weekly sections (24 rows each):
    - Week N header at row: 25 + (N-1)*24
    - Date row: 27 + (N-1)*24
    - Day name row: 28 + (N-1)*24
    - Hour headers row: 29 + (N-1)*24
    - Data rows: 30 + (N-1)*24 to 48 + (N-1)*24
    
    Day column offsets (9 cols each: 8 hours + signature):
    - ΔΕΥΤΕΡΑ: cols 6-14  (Mon)
    - ΤΡΙΤΗ: cols 15-23    (Tue)
    - ΤΕΤΑΡΤΗ: cols 24-32  (Wed)
    - ΠΕΜΠΤΗ: cols 33-41   (Thu)
    - ΠΑΡΑΣΚΕΥΗ: cols 42-50 (Fri)
    """
    filepath = ROOT_DIR / 'uploaded_excel.xlsx'
    if not filepath.exists():
        logger.warning("No Excel file to update")
        return False
    
    try:
        wb = openpyxl.load_workbook(filepath)
        
        sheet_name = session_data.get("sheet_name")
        summary_row = session_data.get("excel_row")  # Row 7-21 in the summary section
        hours = session_data.get("hours", 0)
        is_makeup = session_data.get("is_substitution", False)
        check_in_time = session_data.get("check_in_time", "")
        check_out_time = session_data.get("check_out_time", "")
        lesson_name = session_data.get("lesson_name", "")
        instructor_name = session_data.get("instructor_name", "")
        
        if sheet_name and summary_row and sheet_name in wb.sheetnames:
            ws = wb[sheet_name]
            
            # 1. Update summary row: ΣΥΝΟΛΟ (F) and ΥΠΟΛΟΙΠΟ (H)
            current_total = ws.cell(row=summary_row, column=6).value or 0
            try: current_total = float(current_total)
            except: current_total = 0
            ws.cell(row=summary_row, column=6).value = current_total + hours
            
            current_remaining = ws.cell(row=summary_row, column=8).value or 0
            try: current_remaining = float(current_remaining)
            except: current_remaining = 0
            ws.cell(row=summary_row, column=8).value = max(0, current_remaining - hours)
            
            if is_makeup:
                current_sub = ws.cell(row=summary_row, column=5).value or 0
                try: current_sub = float(current_sub)
                except: current_sub = 0
                ws.cell(row=summary_row, column=5).value = current_sub + hours
            
            # 2. Find the correct week and day to fill in the hour grid
            if check_in_time:
                try:
                    ci_dt = datetime.fromisoformat(check_in_time)
                    ci_date_str = ci_dt.strftime("%Y-%m-%d")
                    ci_weekday = ci_dt.weekday()
                    
                    day_col_starts = {0: 6, 1: 15, 2: 24, 3: 33, 4: 42}
                    day_col_start = day_col_starts.get(ci_weekday)
                    
                    if day_col_start is not None:
                        # Use cached weeks from MongoDB instead of slow Excel read
                        from pymongo import MongoClient
                        sync_client = MongoClient(mongo_url)
                        sync_db = sync_client[os.environ['DB_NAME']]
                        weeks = list(sync_db.weeks.find({}, {"_id": 0}))
                        sync_client.close()
                        
                        week_num = None
                        for w in weeks:
                            dates = w.get("dates", {})
                            for day_key, date_val in dates.items():
                                if date_val and date_val[:10] == ci_date_str:
                                    # Extract week number from week_label (e.g., "1η" -> 1)
                                    try:
                                        week_num = int(''.join(c for c in w["week_label"] if c.isdigit()))
                                    except:
                                        pass
                                    break
                            if week_num:
                                break
                        
                        if week_num:
                            # Week section data start row = 30 + (week_num-1)*24
                            week_data_start = 30 + (week_num - 1) * 24
                            
                            # Find the lesson row within this week section
                            # The lesson order matches summary rows 7-21
                            # lesson_offset = summary_row - 7 (first lesson is row 7 in summary)
                            lesson_offset = summary_row - 7
                            week_lesson_row = week_data_start + lesson_offset
                            
                            # Calculate which hour slots to fill
                            # Hours are 1-8 (typical school hours)
                            ci_hour = ci_dt.hour
                            co_dt = datetime.fromisoformat(check_out_time) if check_out_time else ci_dt
                            co_hour = co_dt.hour
                            
                            # Map to teaching hour slots (assume 1-8 maps to actual hours)
                            # The cell values should be the hour number
                            # Fill each hour slot the instructor was present
                            num_hours = max(1, round(hours))
                            for h in range(num_hours):
                                hour_slot = h + 1  # Hour slots 1, 2, 3, etc.
                                col = day_col_start + (hour_slot - 1)
                                if col < day_col_start + 8:  # Max 8 hours per day
                                    ws.cell(row=week_lesson_row, column=col).value = hour_slot
                            
                            logger.info(f"Excel grid updated: {sheet_name} week {week_num}, row {week_lesson_row}, day col {day_col_start}, {num_hours} hours")
                        else:
                            logger.warning(f"Could not find week for date {ci_date_str}")
                except Exception as e:
                    logger.error(f"Failed to update weekly grid: {e}")
            
            logger.info(f"Updated Excel summary: {sheet_name} row {summary_row}, +{hours}h (total: {current_total + hours})")
        
        # Write to SESSIONS sheet
        if 'SESSIONS' not in wb.sheetnames:
            ws_sessions = wb.create_sheet('SESSIONS')
            ws_sessions.append(['SessionID', 'InstructorID', 'DisplayName', 'TabName', 'LessonName',
                              'Date', 'DayOfWeek', 'WeekNo', 'Hours', 'StartTS', 'EndTS',
                              'Status', 'TargetRow', 'IsMakeup'])
        else:
            ws_sessions = wb['SESSIONS']
        
        now = datetime.now(timezone.utc)
        day_names = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
        day_of_week = day_names[now.weekday()] if now.weekday() < 7 else ''
        
        ws_sessions.append([
            session_data.get("session_id", ""),
            session_data.get("instructor_id", ""),
            session_data.get("instructor_name", ""),
            session_data.get("tab_name", ""),
            session_data.get("lesson_name", ""),
            now.strftime("%Y-%m-%d"),
            day_of_week,
            "",
            hours,
            session_data.get("check_in_time", ""),
            session_data.get("check_out_time", ""),
            "completed",
            summary_row or "",
            "TRUE" if is_makeup else "FALSE"
        ])
        
        wb.save(filepath)
        logger.info(f"Excel file saved successfully")
        return True
    except Exception as e:
        logger.error(f"Failed to update Excel: {e}")
        return False


# --- Smart Scan (check-in / check-out) ---
@api_router.post("/scan")
async def smart_scan(req: ScanRequest):
    """Smart scan: if instructor has active session → return checkout info, else → return checkin info"""
    instructor = await db.instructors.find_one({"instructor_id": req.instructor_id}, {"_id": 0})
    if not instructor:
        raise HTTPException(status_code=404, detail="Instructor not found")
    
    # Check for active session
    active_session = await db.sessions.find_one(
        {"instructor_id": req.instructor_id, "status": "active"},
        {"_id": 0}
    )
    
    if active_session:
        # Return checkout info
        return {
            "action": "checkout",
            "instructor": instructor,
            "active_session": active_session
        }
    else:
        # Return instructor's own lessons for checkin (regular or makeup)
        lessons = await db.lessons.find({"scheduled_instructor_id": req.instructor_id}, {"_id": 0}).to_list(100)
        return {
            "action": "checkin",
            "instructor": instructor,
            "my_lessons": lessons
        }


@api_router.post("/checkin")
async def check_in(req: CheckInRequest):
    """Start a session for an instructor (regular or αναπλήρωση/makeup)"""
    instructor = await db.instructors.find_one({"instructor_id": req.instructor_id}, {"_id": 0})
    if not instructor:
        raise HTTPException(status_code=404, detail="Instructor not found")
    
    lesson = await db.lessons.find_one({"lesson_uid": req.lesson_uid}, {"_id": 0})
    if not lesson:
        raise HTTPException(status_code=404, detail="Lesson not found")
    
    # Check if already has active session
    active = await db.sessions.find_one({"instructor_id": req.instructor_id, "status": "active"})
    if active:
        raise HTTPException(status_code=400, detail="Already checked in. Please check out first.")
    
    # Get excel mapping for scheduled hours
    mapping = await db.excel_mapping.find_one({"lesson_uid": req.lesson_uid}, {"_id": 0})
    
    # Get scheduled weekly hours from excel_hours cache
    scheduled_hours = 0
    if mapping:
        hours_doc = await db.excel_hours.find_one(
            {"sheet_name": mapping.get("sheet_name"), "row": mapping.get("row")}, {"_id": 0}
        )
        if hours_doc:
            scheduled_hours = int(hours_doc.get("weekly_hours", 0))
    
    now = datetime.now(timezone.utc)
    session_id = str(uuid.uuid4())
    
    session_doc = {
        "session_id": session_id,
        "instructor_id": req.instructor_id,
        "instructor_name": instructor["display_name"],
        "lesson_uid": req.lesson_uid,
        "tab_name": lesson.get("tab_name", ""),
        "lesson_name": lesson.get("lesson_name", ""),
        "check_in_time": now.isoformat(),
        "check_out_time": None,
        "hours": 0,
        "scheduled_hours": scheduled_hours,  # The expected whole hours for this lesson
        "status": "active",
        "date": now.strftime("%Y-%m-%d"),
        "is_makeup": req.is_makeup,
        "sheet_name": mapping.get("sheet_name") if mapping else "",
        "excel_row": mapping.get("row") if mapping else None
    }
    
    await db.sessions.insert_one(session_doc)
    session_doc.pop("_id", None)
    
    label = "Αναπλήρωση" if req.is_makeup else "Κανονικό"
    return {
        "message": f"Check-in! {instructor['display_name']} - {lesson['lesson_name']} [{label}] ({scheduled_hours}h)",
        "status": "checked_in",
        "session": session_doc
    }


@api_router.post("/checkout")
async def check_out(req: CheckOutRequest):
    """End a session, record scheduled hours (whole number), update Excel"""
    session = await db.sessions.find_one(
        {"session_id": req.session_id, "instructor_id": req.instructor_id, "status": "active"}
    )
    if not session:
        raise HTTPException(status_code=404, detail="No active session found")
    
    now = datetime.now(timezone.utc)
    
    # Use scheduled hours (whole integer), not elapsed decimal time
    scheduled = session.get("scheduled_hours", 0)
    if scheduled <= 0:
        # Fallback: round elapsed to nearest whole hour (minimum 1)
        check_in_time = datetime.fromisoformat(session["check_in_time"])
        elapsed = (now - check_in_time).total_seconds() / 3600
        scheduled = max(1, round(elapsed))
    hours = int(scheduled)
    
    # Update session
    await db.sessions.update_one(
        {"session_id": req.session_id},
        {"$set": {
            "check_out_time": now.isoformat(),
            "hours": hours,
            "status": "completed"
        }}
    )
    
    # Update Excel file
    session_data = {
        "session_id": req.session_id,
        "instructor_id": session["instructor_id"],
        "instructor_name": session["instructor_name"],
        "tab_name": session.get("tab_name", ""),
        "lesson_name": session.get("lesson_name", ""),
        "check_in_time": session["check_in_time"],
        "check_out_time": now.isoformat(),
        "hours": hours,
        "is_substitution": session.get("is_makeup", False),  # αναπλήρωση updates ΩΡΕΣ ΑΝΑΠΛ column
        "original_instructor_id": "",
        "original_instructor_name": "",
        "sheet_name": session.get("sheet_name", ""),
        "excel_row": session.get("excel_row")
    }
    
    # Run Excel update in background thread (don't block response)
    _executor = ThreadPoolExecutor(max_workers=1)
    loop = asyncio.get_event_loop()
    loop.run_in_executor(_executor, update_excel_file, session_data)
    
    # Update cached hours in DB (fast, instant)
    if session.get("sheet_name") and session.get("excel_row"):
        await db.excel_hours.update_one(
            {"sheet_name": session["sheet_name"], "row": session["excel_row"]},
            {"$inc": {"total_done": hours, **({"makeup_hours": hours} if session.get("is_makeup") else {})}}
        )
        await db.excel_hours.update_one(
            {"sheet_name": session["sheet_name"], "row": session["excel_row"], "remaining": {"$gt": 0}},
            {"$inc": {"remaining": -hours}}
        )
    
    return {
        "message": f"Check-out! {session['instructor_name']} - {hours} hours recorded",
        "status": "checked_out",
        "hours": hours,
        "excel_updated": True,
        "session_id": req.session_id,
        "instructor_name": session["instructor_name"],
        "lesson_name": session.get("lesson_name", ""),
        "is_makeup": session.get("is_makeup", False),
        "check_in_time": session["check_in_time"],
        "check_out_time": now.isoformat()
    }


# --- Live Dashboard ---
@api_router.get("/live")
async def get_live_sessions():
    """Get all currently active (checked-in) sessions"""
    active = await db.sessions.find({"status": "active"}, {"_id": 0}).to_list(500)
    now = datetime.now(timezone.utc)
    for s in active:
        check_in = datetime.fromisoformat(s["check_in_time"])
        s["elapsed_hours"] = round((now - check_in).total_seconds() / 3600, 2)
        s["elapsed_minutes"] = round((now - check_in).total_seconds() / 60, 0)
    return active


# --- Instructors ---
@api_router.get("/instructors")
async def get_instructors():
    return await db.instructors.find({}, {"_id": 0}).to_list(500)

@api_router.get("/instructors/qrcodes/bulk")
async def get_bulk_qr_codes():
    """Generate QR codes for all active instructors"""
    instructors = await db.instructors.find({"active": True}, {"_id": 0}).sort("display_name", 1).to_list(500)
    results = []
    for inst in instructors:
        qr = qrcode.QRCode(version=1, box_size=8, border=3)
        qr.add_data(inst["instructor_id"])
        qr.make(fit=True)
        img = qr.make_image(fill_color="black", back_color="white")
        buf = io.BytesIO()
        img.save(buf, format='PNG')
        buf.seek(0)
        results.append({
            "instructor_id": inst["instructor_id"],
            "display_name": inst["display_name"],
            "qr_code": f"data:image/png;base64,{base64.b64encode(buf.read()).decode('utf-8')}"
        })
    return results


@api_router.get("/schedule/weekly")
async def get_weekly_schedule(week: Optional[str] = None):
    """Get weekly schedule - lessons grouped by tab with hours and instructor info"""
    # Determine current week
    weeks = await db.weeks.find({}, {"_id": 0}).to_list(20)
    now = datetime.now(timezone.utc)
    today_str = now.strftime("%Y-%m-%d")
    
    current_week = None
    if week:
        current_week = next((w for w in weeks if w["week_label"] == week), None)
    
    if not current_week:
        # Find current week based on today's date
        for w in weeks:
            dates = w.get("dates", {})
            date_values = [d[:10] for d in dates.values() if d]
            if date_values:
                week_start = min(date_values)
                week_end = max(date_values)
                if week_start <= today_str <= week_end:
                    current_week = w
                    break
    
    if not current_week and weeks:
        # Default to closest future week or last week
        for w in weeks:
            dates = w.get("dates", {})
            date_values = [d[:10] for d in dates.values() if d]
            if date_values and max(date_values) >= today_str:
                current_week = w
                break
        if not current_week:
            current_week = weeks[-1]
    
    # Get all lessons with their excel mapping data (weekly hours)
    tabs = await db.lessons.distinct("tab_name")
    schedule = {}
    
    for tab in sorted(tabs):
        lessons = await db.lessons.find({"tab_name": tab, "active": True}, {"_id": 0}).to_list(100)
        enriched = []
        for lesson in lessons:
            mapping = await db.excel_mapping.find_one({"lesson_uid": lesson["lesson_uid"]}, {"_id": 0})
            weekly_hours = 0
            if mapping:
                weekly_hours = mapping.get("col_weekly_hours", 0)
                # Read actual weekly hours from the stored value
                # We need to get it from the excel file
            
            # Check if there's an active session today for this lesson
            active = await db.sessions.find_one({
                "lesson_uid": lesson["lesson_uid"],
                "date": today_str,
                "status": "active"
            }, {"_id": 0})
            
            completed_today = await db.sessions.find_one({
                "lesson_uid": lesson["lesson_uid"],
                "date": today_str,
                "status": "completed"
            }, {"_id": 0})
            
            enriched.append({
                "lesson_uid": lesson["lesson_uid"],
                "lesson_name": lesson["lesson_name"],
                "instructor_name": lesson.get("scheduled_display_name", ""),
                "instructor_id": lesson.get("scheduled_instructor_id", ""),
                "active_session": active is not None,
                "completed_today": completed_today is not None,
                "status": "active" if active else ("completed" if completed_today else "pending")
            })
        
        if enriched:
            schedule[tab] = enriched
    
    return {
        "current_week": current_week,
        "all_weeks": weeks,
        "schedule": schedule,
        "today": today_str
    }


@api_router.get("/instructors/{instructor_id}")
async def get_instructor(instructor_id: str):
    instructor = await db.instructors.find_one({"instructor_id": instructor_id}, {"_id": 0})
    if not instructor:
        raise HTTPException(status_code=404, detail="Instructor not found")
    lessons = await db.lessons.find({"scheduled_instructor_id": instructor_id}, {"_id": 0}).to_list(100)
    sessions = await db.sessions.find({"instructor_id": instructor_id}, {"_id": 0}).sort("check_in_time", -1).to_list(100)
    active_session = await db.sessions.find_one({"instructor_id": instructor_id, "status": "active"}, {"_id": 0})
    return {**instructor, "lessons": lessons, "sessions": sessions, "active_session": active_session}

@api_router.get("/instructors/{instructor_id}/qrcode")
async def get_qr_code(instructor_id: str):
    instructor = await db.instructors.find_one({"instructor_id": instructor_id}, {"_id": 0})
    if not instructor:
        raise HTTPException(status_code=404, detail="Instructor not found")
    qr = qrcode.QRCode(version=1, box_size=10, border=4)
    qr.add_data(instructor_id)
    qr.make(fit=True)
    img = qr.make_image(fill_color="black", back_color="white")
    buf = io.BytesIO()
    img.save(buf, format='PNG')
    buf.seek(0)
    return {"instructor_id": instructor_id, "display_name": instructor["display_name"],
            "qr_code": f"data:image/png;base64,{base64.b64encode(buf.read()).decode('utf-8')}"}

# --- Lessons ---
@api_router.get("/lessons")
async def get_lessons(tab_name: Optional[str] = None):
    query = {"tab_name": tab_name} if tab_name else {}
    return await db.lessons.find(query, {"_id": 0}).to_list(500)

@api_router.get("/lessons/tabs")
async def get_lesson_tabs():
    return await db.lessons.distinct("tab_name")

# --- Sessions/Attendance ---
@api_router.get("/sessions")
async def get_sessions(date: Optional[str] = None, instructor_id: Optional[str] = None, 
                       tab_name: Optional[str] = None, status: Optional[str] = None):
    query = {}
    if date:
        query["date"] = date
    if instructor_id:
        query["instructor_id"] = instructor_id
    if tab_name:
        query["tab_name"] = tab_name
    if status:
        query["status"] = status
    return await db.sessions.find(query, {"_id": 0}).sort("check_in_time", -1).to_list(1000)

@api_router.get("/attendance/stats")
async def get_stats():
    total_instructors = await db.instructors.count_documents({})
    total_lessons = await db.lessons.count_documents({})
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    active_now = await db.sessions.count_documents({"status": "active"})
    today_sessions = await db.sessions.count_documents({"date": today})
    total_completed = await db.sessions.count_documents({"status": "completed"})
    total_substitutions = await db.sessions.count_documents({"is_makeup": True})
    
    # Calculate total hours
    pipeline = [{"$match": {"status": "completed"}}, {"$group": {"_id": None, "total": {"$sum": "$hours"}}}]
    result = await db.sessions.aggregate(pipeline).to_list(1)
    total_hours = round(result[0]["total"]) if result else 0
    
    return {
        "total_instructors": total_instructors,
        "total_lessons": total_lessons,
        "active_now": active_now,
        "today_sessions": today_sessions,
        "total_completed": total_completed,
        "total_substitutions": total_substitutions,
        "total_hours": total_hours
    }

# --- Per-Week Summary ---
@api_router.get("/summary/weekly")
async def get_weekly_summary(week_label: Optional[str] = None):
    """Get per-instructor hours summary for a given week"""
    weeks = await db.weeks.find({}, {"_id": 0}).to_list(20)
    now = datetime.now(timezone.utc)
    today_str = now.strftime("%Y-%m-%d")
    
    # Find the target week
    target_week = None
    if week_label:
        target_week = next((w for w in weeks if w["week_label"] == week_label), None)
    if not target_week:
        for w in weeks:
            dates = w.get("dates", {})
            dvals = [d[:10] for d in dates.values() if d]
            if dvals and min(dvals) <= today_str <= max(dvals):
                target_week = w
                break
    if not target_week:
        # Find closest upcoming or most recent week
        for w in weeks:
            dates = w.get("dates", {})
            dvals = [d[:10] for d in dates.values() if d]
            if dvals and min(dvals) >= today_str:
                target_week = w
                break
        if not target_week:
            # Use most recent past week
            for w in reversed(weeks):
                dates = w.get("dates", {})
                dvals = [d[:10] for d in dates.values() if d]
                if dvals and max(dvals) <= today_str:
                    target_week = w
                    break
    if not target_week and weeks:
        target_week = weeks[0]
    
    if not target_week:
        return {"week": None, "all_weeks": weeks, "instructors": [], "totals": {}}
    
    # Get date range for the week
    dates = target_week.get("dates", {})
    date_values = sorted([d[:10] for d in dates.values() if d])
    
    if not date_values:
        return {"week": target_week, "all_weeks": weeks, "instructors": [], "totals": {}}
    
    week_start = date_values[0]
    week_end = date_values[-1]
    
    # Get all completed sessions in this date range
    sessions = await db.sessions.find({
        "status": "completed",
        "date": {"$gte": week_start, "$lte": week_end}
    }, {"_id": 0}).to_list(5000)
    
    # Aggregate per instructor
    instructor_map = {}
    for s in sessions:
        iid = s["instructor_id"]
        if iid not in instructor_map:
            instructor_map[iid] = {
                "instructor_id": iid,
                "instructor_name": s.get("instructor_name", ""),
                "total_hours": 0,
                "regular_hours": 0,
                "makeup_hours": 0,
                "session_count": 0,
                "lessons": {}
            }
        entry = instructor_map[iid]
        hrs = s.get("hours", 0)
        entry["total_hours"] = round(entry["total_hours"] + hrs, 2)
        entry["session_count"] += 1
        if s.get("is_makeup"):
            entry["makeup_hours"] = round(entry["makeup_hours"] + hrs, 2)
        else:
            entry["regular_hours"] = round(entry["regular_hours"] + hrs, 2)
        
        lname = s.get("lesson_name", "Unknown")
        if lname not in entry["lessons"]:
            entry["lessons"][lname] = {"hours": 0, "sessions": 0, "tab": s.get("tab_name", "")}
        entry["lessons"][lname]["hours"] = round(entry["lessons"][lname]["hours"] + hrs, 2)
        entry["lessons"][lname]["sessions"] += 1
    
    # Convert lessons dict to list
    instructors = sorted(instructor_map.values(), key=lambda x: x["total_hours"], reverse=True)
    for i in instructors:
        i["lessons"] = [{"name": k, **v} for k, v in i["lessons"].items()]
    
    total_hours = round(sum(i["total_hours"] for i in instructors), 2)
    total_sessions = sum(i["session_count"] for i in instructors)
    total_makeup = round(sum(i["makeup_hours"] for i in instructors), 2)
    
    return {
        "week": target_week,
        "all_weeks": weeks,
        "week_range": f"{week_start} - {week_end}",
        "instructors": instructors,
        "totals": {
            "total_hours": total_hours,
            "total_sessions": total_sessions,
            "total_makeup_hours": total_makeup,
            "unique_instructors": len(instructors)
        }
    }


# --- Notifications ---
@api_router.get("/notifications")
async def get_notifications():
    """Get admin notifications (long sessions, alerts)"""
    notifications = []
    now = datetime.now(timezone.utc)
    
    # Check for sessions active > 6 hours
    active_sessions = await db.sessions.find({"status": "active"}, {"_id": 0}).to_list(500)
    for s in active_sessions:
        check_in = datetime.fromisoformat(s["check_in_time"])
        elapsed_hours = (now - check_in).total_seconds() / 3600
        if elapsed_hours > 6:
            notifications.append({
                "type": "warning",
                "title": f"{s['instructor_name']} - No checkout!",
                "message": f"Checked in {elapsed_hours:.1f} hours ago for {s['lesson_name']}. Forgot to check out?",
                "instructor_id": s["instructor_id"],
                "session_id": s["session_id"],
                "created_at": now.isoformat(),
                "elapsed_hours": round(elapsed_hours, 1)
            })
        elif elapsed_hours > 3:
            notifications.append({
                "type": "info",
                "title": f"{s['instructor_name']} - Long session",
                "message": f"Active for {elapsed_hours:.1f} hours on {s['lesson_name']}",
                "instructor_id": s["instructor_id"],
                "session_id": s["session_id"],
                "created_at": now.isoformat(),
                "elapsed_hours": round(elapsed_hours, 1)
            })
    
    # Sort: warnings first
    notifications.sort(key=lambda x: (0 if x["type"] == "warning" else 1, -x.get("elapsed_hours", 0)))
    return notifications


@api_router.post("/notifications/force-checkout")
async def force_checkout(session_id: str, user=Depends(get_current_user)):
    """Admin force-checkout for forgotten sessions"""
    session = await db.sessions.find_one({"session_id": session_id, "status": "active"})
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    
    now = datetime.now(timezone.utc)
    # Use scheduled hours (whole integer)
    scheduled = session.get("scheduled_hours", 0)
    if scheduled <= 0:
        check_in_time = datetime.fromisoformat(session["check_in_time"])
        scheduled = max(1, round((now - check_in_time).total_seconds() / 3600))
    hours = int(scheduled)
    
    await db.sessions.update_one(
        {"session_id": session_id},
        {"$set": {"check_out_time": now.isoformat(), "hours": hours, "status": "completed", "forced_checkout": True}}
    )
    
    session_data = {
        "session_id": session_id,
        "instructor_id": session["instructor_id"],
        "instructor_name": session["instructor_name"],
        "tab_name": session.get("tab_name", ""),
        "lesson_name": session.get("lesson_name", ""),
        "check_in_time": session["check_in_time"],
        "check_out_time": now.isoformat(),
        "hours": hours,
        "is_substitution": session.get("is_makeup", False),
        "sheet_name": session.get("sheet_name", ""),
        "excel_row": session.get("excel_row")
    }
    _executor = ThreadPoolExecutor(max_workers=1)
    loop = asyncio.get_event_loop()
    loop.run_in_executor(_executor, update_excel_file, session_data)
    
    return {"message": f"Force checkout: {session['instructor_name']} - {hours:.1f}h", "hours": hours}


# --- Hours per Specialization ---
@api_router.get("/hours/by-specialization")
async def get_hours_by_specialization(tab_name: Optional[str] = None):
    """Get hours from cached excel_hours collection (fast, DB-only)"""
    query = {"sheet_name": tab_name} if tab_name else {}
    docs = await db.excel_hours.find(query, {"_id": 0}).to_list(500)
    
    if not docs:
        return {"tabs": [], "data": {}}
    
    result = {}
    tabs_set = set()
    
    for d in docs:
        sheet = d["sheet_name"]
        tabs_set.add(sheet)
        if sheet not in result:
            result[sheet] = {"title": d.get("title", sheet), "lessons": [], "total_done": 0, "total_remaining": 0, "total_makeup": 0}
        result[sheet]["lessons"].append({
            "lesson_name": d["lesson_name"],
            "type": d.get("type", ""),
            "instructor_name": d["instructor_name"],
            "weekly_hours": d.get("weekly_hours", 0),
            "makeup_hours": d.get("makeup_hours", 0),
            "total_done": d.get("total_done", 0),
            "remaining": d.get("remaining", 0),
        })
        result[sheet]["total_done"] = round(result[sheet]["total_done"] + d.get("total_done", 0), 1)
        result[sheet]["total_remaining"] = round(result[sheet]["total_remaining"] + d.get("remaining", 0), 1)
        result[sheet]["total_makeup"] = round(result[sheet]["total_makeup"] + d.get("makeup_hours", 0), 1)
    
    return {"tabs": sorted(tabs_set), "data": result}


async def cache_excel_hours():
    """Cache Excel hours data in MongoDB for fast access"""
    filepath = ROOT_DIR / 'uploaded_excel.xlsx'
    if not filepath.exists():
        return
    
    try:
        wb = openpyxl.load_workbook(filepath, data_only=True)
        skip = {'ΗΜΕΡΟΜΗΝΙΕΣ', 'Φύλλο1', 'Application Url', 'ΚΕΝΟ', 'RAW_LINES',
                'INSTRUCTORS', 'ASSIGNMENTS', 'LESSONS_MASTER', 'SESSIONS', 'AUTO_HELP', 'ATTENDANCE_LOG'}
        
        await db.excel_hours.delete_many({})
        docs = []
        
        for sn in wb.sheetnames:
            if sn in skip:
                continue
            ws = wb[sn]
            title = str(ws.cell(row=3, column=1).value or sn).strip()
            
            for row_idx in range(7, min(ws.max_row + 1, 50)):
                ln = ws.cell(row=row_idx, column=1).value
                instr = ws.cell(row=row_idx, column=3).value
                if not ln or not instr:
                    continue
                ln = str(ln).strip()
                instr = str(instr).strip()
                if ln == "ΜΑΘΗΜΑ" or instr == "ΕΚΠΑΙΔΕΥΤΗΣ":
                    continue
                
                def sf(v):
                    try: return float(v) if v else 0.0
                    except: return 0.0
                
                docs.append({
                    "sheet_name": sn,
                    "title": title,
                    "row": row_idx,
                    "lesson_name": ln,
                    "type": str(ws.cell(row=row_idx, column=2).value or "").strip(),
                    "instructor_name": instr,
                    "weekly_hours": sf(ws.cell(row=row_idx, column=4).value),
                    "makeup_hours": sf(ws.cell(row=row_idx, column=5).value),
                    "total_done": sf(ws.cell(row=row_idx, column=6).value),
                    "remaining": sf(ws.cell(row=row_idx, column=8).value),
                })
        
        if docs:
            await db.excel_hours.insert_many(docs)
        logger.info(f"Cached {len(docs)} lesson hours in DB")
    except Exception as e:
        logger.error(f"Failed to cache hours: {e}")


# --- Weeks ---
@api_router.get("/weeks")
async def get_weeks():
    return await db.weeks.find({}, {"_id": 0}).to_list(20)

# --- Export ---
@api_router.get("/export/excel")
async def export_excel(user=Depends(get_current_user)):
    filepath = ROOT_DIR / 'uploaded_excel.xlsx'
    if not filepath.exists():
        raise HTTPException(status_code=404, detail="No Excel file uploaded yet")
    
    buf = io.BytesIO()
    with open(filepath, 'rb') as f:
        buf.write(f.read())
    buf.seek(0)
    
    return StreamingResponse(
        buf, media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=attendance_export.xlsx"}
    )

# --- Auto-import ---
async def auto_import_excel():
    filepath = ROOT_DIR / 'uploaded_excel.xlsx'
    if not filepath.exists():
        return
    count = await db.instructors.count_documents({})
    if count > 0:
        # Still build mapping even if data exists
        wb = openpyxl.load_workbook(filepath, data_only=True)
        await build_excel_mapping(wb)
        return
    
    logger.info("Auto-importing Excel file...")
    wb = openpyxl.load_workbook(filepath, data_only=True)
    
    if 'INSTRUCTORS' in wb.sheetnames:
        for row in wb['INSTRUCTORS'].iter_rows(min_row=2, values_only=True):
            if row[0] and row[1]:
                await db.instructors.update_one(
                    {"instructor_id": str(row[0]).strip()},
                    {"$set": {"instructor_id": str(row[0]).strip(), "display_name": str(row[1]).strip(),
                              "active": str(row[2]).strip().upper() == 'TRUE' if row[2] else True,
                              "updated_at": datetime.now(timezone.utc).isoformat()}},
                    upsert=True)

    if 'LESSONS_MASTER' in wb.sheetnames:
        for row in wb['LESSONS_MASTER'].iter_rows(min_row=2, values_only=True):
            if row[0] and row[1]:
                tab = str(row[0]).strip(); name = str(row[1]).strip()
                sid = str(row[3]).strip() if row[3] else ""
                uid = f"{tab}_{name}_{sid}"
                await db.lessons.update_one(
                    {"lesson_uid": uid},
                    {"$set": {"lesson_uid": uid, "tab_name": tab, "lesson_name": name,
                              "scheduled_display_name": str(row[2]).strip() if row[2] else "",
                              "scheduled_instructor_id": sid, 
                              "active": str(row[4]).strip().upper() == 'TRUE' if row[4] else True,
                              "updated_at": datetime.now(timezone.utc).isoformat()}},
                    upsert=True)

    if 'ASSIGNMENTS' in wb.sheetnames:
        for row in wb['ASSIGNMENTS'].iter_rows(min_row=2, values_only=True):
            if row[0] and row[1] and row[2]:
                iid = str(row[0]).strip(); tab = str(row[1]).strip(); name = str(row[2]).strip()
                auid = f"{iid}_{tab}_{name}"
                await db.assignments.update_one(
                    {"assign_uid": auid},
                    {"$set": {"assign_uid": auid, "instructor_id": iid, "tab_name": tab,
                              "lesson_name": name, "updated_at": datetime.now(timezone.utc).isoformat()}},
                    upsert=True)

    if 'ΗΜΕΡΟΜΗΝΙΕΣ' in wb.sheetnames:
        for row in wb['ΗΜΕΡΟΜΗΝΙΕΣ'].iter_rows(min_row=2, max_row=20, values_only=True):
            if row[0]:
                wl = str(row[0]).strip()
                dates = {}
                for i, day in enumerate(['monday', 'tuesday', 'wednesday', 'thursday', 'friday']):
                    v = row[i + 1] if i + 1 < len(row) else None
                    if v and isinstance(v, datetime):
                        dates[day] = v.isoformat()
                if dates:
                    await db.weeks.update_one(
                        {"week_label": wl},
                        {"$set": {"week_label": wl, "dates": dates}},
                        upsert=True)

    await build_excel_mapping(wb)
    logger.info("Auto-import complete")


async def seed_admin():
    admin_email = os.environ.get("ADMIN_EMAIL", "admin@attendance.com")
    admin_password = os.environ.get("ADMIN_PASSWORD", "admin123")
    existing = await db.users.find_one({"email": admin_email})
    if existing is None:
        await db.users.insert_one({
            "email": admin_email, "password_hash": hash_password(admin_password),
            "name": "Admin", "role": "admin", "created_at": datetime.now(timezone.utc).isoformat()
        })
        logger.info(f"Admin seeded: {admin_email}")
    elif not verify_password(admin_password, existing["password_hash"]):
        await db.users.update_one({"email": admin_email}, {"$set": {"password_hash": hash_password(admin_password)}})


@app.on_event("startup")
async def startup():
    await db.users.create_index("email", unique=True)
    await db.instructors.create_index("instructor_id", unique=True)
    await db.lessons.create_index("lesson_uid", unique=True)
    await db.assignments.create_index("assign_uid", unique=True)
    await db.sessions.create_index([("instructor_id", 1), ("status", 1)])
    await db.sessions.create_index([("date", 1)])
    await db.excel_mapping.create_index("lesson_uid", unique=True)
    await seed_admin()
    await auto_import_excel()
    await cache_excel_hours()


app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[os.environ.get("FRONTEND_URL", "http://localhost:3000")],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
