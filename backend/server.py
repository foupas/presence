from dotenv import load_dotenv
from pathlib import Path

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

from fastapi import FastAPI, APIRouter, HTTPException, Request, UploadFile, File, Depends
from fastapi.responses import StreamingResponse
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
from datetime import datetime, timezone, timedelta
from pydantic import BaseModel, Field, ConfigDict
from typing import List, Optional
from bson import ObjectId

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

app = FastAPI()
api_router = APIRouter(prefix="/api")

# Logging
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

JWT_ALGORITHM = "HS256"

def get_jwt_secret():
    return os.environ["JWT_SECRET"]

def hash_password(password: str) -> str:
    salt = bcrypt.gensalt()
    return bcrypt.hashpw(password.encode("utf-8"), salt).decode("utf-8")

def verify_password(plain_password: str, hashed_password: str) -> bool:
    return bcrypt.checkpw(plain_password.encode("utf-8"), hashed_password.encode("utf-8"))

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

class AttendanceScanRequest(BaseModel):
    instructor_id: str
    lesson_id: Optional[str] = None

class SubstitutionRequest(BaseModel):
    substitute_instructor_id: str
    original_lesson_id: str
    hours: float = 0

# --- Auth Endpoints ---
@api_router.post("/auth/login")
async def login(req: LoginRequest):
    from fastapi.responses import JSONResponse
    email = req.email.strip().lower()
    user = await db.users.find_one({"email": email})
    if not user or not verify_password(req.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    user_id = str(user["_id"])
    access_token = create_access_token(user_id, email)
    refresh_token = create_refresh_token(user_id)
    response = JSONResponse(content={
        "id": user_id,
        "email": user["email"],
        "name": user.get("name", ""),
        "role": user.get("role", "user"),
        "access_token": access_token
    })
    response.set_cookie(key="access_token", value=access_token, httponly=True, secure=False, samesite="lax", max_age=3600, path="/")
    response.set_cookie(key="refresh_token", value=refresh_token, httponly=True, secure=False, samesite="lax", max_age=604800, path="/")
    return response

@api_router.get("/auth/me")
async def get_me(user=Depends(get_current_user)):
    return user

@api_router.post("/auth/logout")
async def logout():
    from fastapi.responses import JSONResponse
    response = JSONResponse(content={"message": "Logged out"})
    response.delete_cookie("access_token", path="/")
    response.delete_cookie("refresh_token", path="/")
    return response

# --- Excel Upload ---
@api_router.post("/excel/upload")
async def upload_excel(file: UploadFile = File(...), user=Depends(get_current_user)):
    content = await file.read()
    wb = openpyxl.load_workbook(io.BytesIO(content), data_only=True)
    
    # Parse INSTRUCTORS
    instructors_added = 0
    if 'INSTRUCTORS' in wb.sheetnames:
        ws = wb['INSTRUCTORS']
        for row in ws.iter_rows(min_row=2, values_only=True):
            if row[0] and row[1]:
                instructor_id = str(row[0]).strip()
                display_name = str(row[1]).strip()
                active = str(row[2]).strip().upper() == 'TRUE' if row[2] else True
                await db.instructors.update_one(
                    {"instructor_id": instructor_id},
                    {"$set": {
                        "instructor_id": instructor_id,
                        "display_name": display_name,
                        "active": active,
                        "updated_at": datetime.now(timezone.utc).isoformat()
                    }},
                    upsert=True
                )
                instructors_added += 1

    # Parse LESSONS_MASTER
    lessons_added = 0
    if 'LESSONS_MASTER' in wb.sheetnames:
        ws = wb['LESSONS_MASTER']
        for row in ws.iter_rows(min_row=2, values_only=True):
            if row[0] and row[1]:
                tab_name = str(row[0]).strip()
                lesson_name = str(row[1]).strip()
                scheduled_name = str(row[2]).strip() if row[2] else ""
                scheduled_id = str(row[3]).strip() if row[3] else ""
                active = str(row[4]).strip().upper() == 'TRUE' if row[4] else True
                lesson_uid = f"{tab_name}_{lesson_name}_{scheduled_id}"
                await db.lessons.update_one(
                    {"lesson_uid": lesson_uid},
                    {"$set": {
                        "lesson_uid": lesson_uid,
                        "tab_name": tab_name,
                        "lesson_name": lesson_name,
                        "scheduled_display_name": scheduled_name,
                        "scheduled_instructor_id": scheduled_id,
                        "active": active,
                        "updated_at": datetime.now(timezone.utc).isoformat()
                    }},
                    upsert=True
                )
                lessons_added += 1

    # Parse ASSIGNMENTS
    assignments_added = 0
    if 'ASSIGNMENTS' in wb.sheetnames:
        ws = wb['ASSIGNMENTS']
        for row in ws.iter_rows(min_row=2, values_only=True):
            if row[0] and row[1] and row[2]:
                instructor_id = str(row[0]).strip()
                tab_name = str(row[1]).strip()
                lesson_name = str(row[2]).strip()
                assign_uid = f"{instructor_id}_{tab_name}_{lesson_name}"
                await db.assignments.update_one(
                    {"assign_uid": assign_uid},
                    {"$set": {
                        "assign_uid": assign_uid,
                        "instructor_id": instructor_id,
                        "tab_name": tab_name,
                        "lesson_name": lesson_name,
                        "updated_at": datetime.now(timezone.utc).isoformat()
                    }},
                    upsert=True
                )
                assignments_added += 1

    # Parse ΗΜΕΡΟΜΗΝΙΕΣ (weeks)
    weeks_added = 0
    if 'ΗΜΕΡΟΜΗΝΙΕΣ' in wb.sheetnames:
        ws = wb['ΗΜΕΡΟΜΗΝΙΕΣ']
        for row in ws.iter_rows(min_row=2, max_row=20, values_only=True):
            if row[0]:
                week_label = str(row[0]).strip()
                dates = {}
                days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday']
                for i, day in enumerate(days):
                    cell_val = row[i + 1] if i + 1 < len(row) else None
                    if cell_val and isinstance(cell_val, datetime):
                        dates[day] = cell_val.isoformat()
                if dates:
                    await db.weeks.update_one(
                        {"week_label": week_label},
                        {"$set": {
                            "week_label": week_label,
                            "dates": dates,
                            "updated_at": datetime.now(timezone.utc).isoformat()
                        }},
                        upsert=True
                    )
                    weeks_added += 1

    # Save file to disk
    with open(ROOT_DIR / 'uploaded_excel.xlsx', 'wb') as f:
        f.write(content)

    return {
        "message": "Excel imported successfully",
        "instructors_added": instructors_added,
        "lessons_added": lessons_added,
        "assignments_added": assignments_added,
        "weeks_added": weeks_added
    }

# --- Instructors ---
@api_router.get("/instructors")
async def get_instructors():
    instructors = await db.instructors.find({}, {"_id": 0}).to_list(500)
    return instructors

@api_router.get("/instructors/{instructor_id}")
async def get_instructor(instructor_id: str):
    instructor = await db.instructors.find_one({"instructor_id": instructor_id}, {"_id": 0})
    if not instructor:
        raise HTTPException(status_code=404, detail="Instructor not found")
    assignments = await db.assignments.find({"instructor_id": instructor_id}, {"_id": 0}).to_list(100)
    lessons = await db.lessons.find({"scheduled_instructor_id": instructor_id}, {"_id": 0}).to_list(100)
    attendance = await db.attendance.find({"instructor_id": instructor_id}, {"_id": 0}).sort("scanned_at", -1).to_list(100)
    return {**instructor, "assignments": assignments, "lessons": lessons, "attendance": attendance}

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
    img_base64 = base64.b64encode(buf.read()).decode('utf-8')
    return {"instructor_id": instructor_id, "display_name": instructor["display_name"], "qr_code": f"data:image/png;base64,{img_base64}"}

# --- Lessons ---
@api_router.get("/lessons")
async def get_lessons(tab_name: Optional[str] = None):
    query = {}
    if tab_name:
        query["tab_name"] = tab_name
    lessons = await db.lessons.find(query, {"_id": 0}).to_list(500)
    return lessons

@api_router.get("/lessons/tabs")
async def get_lesson_tabs():
    tabs = await db.lessons.distinct("tab_name")
    return tabs

# --- Attendance ---
@api_router.post("/attendance/scan")
async def scan_attendance(req: AttendanceScanRequest):
    instructor = await db.instructors.find_one({"instructor_id": req.instructor_id}, {"_id": 0})
    if not instructor:
        raise HTTPException(status_code=404, detail="Instructor not found")
    
    # Get instructor assignments
    assignments = await db.assignments.find({"instructor_id": req.instructor_id}, {"_id": 0}).to_list(100)
    lessons = await db.lessons.find({"scheduled_instructor_id": req.instructor_id}, {"_id": 0}).to_list(100)
    
    now = datetime.now(timezone.utc)
    today_str = now.strftime("%Y-%m-%d")
    
    if req.lesson_id:
        # Record attendance for specific lesson
        lesson = await db.lessons.find_one({"lesson_uid": req.lesson_id}, {"_id": 0})
        if not lesson:
            raise HTTPException(status_code=404, detail="Lesson not found")
        
        existing = await db.attendance.find_one({
            "instructor_id": req.instructor_id,
            "lesson_uid": req.lesson_id,
            "date": today_str
        })
        if existing:
            return {"message": "Already recorded", "status": "duplicate", "instructor": instructor}
        
        record_id = str(uuid.uuid4())
        await db.attendance.insert_one({
            "record_id": record_id,
            "instructor_id": req.instructor_id,
            "instructor_name": instructor["display_name"],
            "lesson_uid": req.lesson_id,
            "tab_name": lesson.get("tab_name", ""),
            "lesson_name": lesson.get("lesson_name", ""),
            "date": today_str,
            "scanned_at": now.isoformat(),
            "type": "regular",
            "status": "present"
        })
        return {"message": "Attendance recorded", "status": "success", "record_id": record_id, "instructor": instructor, "lesson": lesson}
    
    return {
        "instructor": instructor,
        "assignments": assignments,
        "lessons": lessons,
        "status": "select_lesson"
    }

@api_router.post("/attendance/substitute")
async def record_substitution(req: SubstitutionRequest):
    substitute = await db.instructors.find_one({"instructor_id": req.substitute_instructor_id}, {"_id": 0})
    if not substitute:
        raise HTTPException(status_code=404, detail="Substitute instructor not found")
    
    lesson = await db.lessons.find_one({"lesson_uid": req.original_lesson_id}, {"_id": 0})
    if not lesson:
        raise HTTPException(status_code=404, detail="Lesson not found")
    
    now = datetime.now(timezone.utc)
    today_str = now.strftime("%Y-%m-%d")
    record_id = str(uuid.uuid4())
    
    await db.attendance.insert_one({
        "record_id": record_id,
        "instructor_id": req.substitute_instructor_id,
        "instructor_name": substitute["display_name"],
        "lesson_uid": req.original_lesson_id,
        "tab_name": lesson.get("tab_name", ""),
        "lesson_name": lesson.get("lesson_name", ""),
        "original_instructor_id": lesson.get("scheduled_instructor_id", ""),
        "original_instructor_name": lesson.get("scheduled_display_name", ""),
        "date": today_str,
        "scanned_at": now.isoformat(),
        "hours": req.hours,
        "type": "substitution",
        "status": "present"
    })
    
    # Update lesson substitution hours
    await db.lessons.update_one(
        {"lesson_uid": req.original_lesson_id},
        {"$inc": {"substitution_hours": req.hours}}
    )
    
    return {"message": "Substitution recorded", "status": "success", "record_id": record_id}

@api_router.get("/attendance")
async def get_attendance(date: Optional[str] = None, instructor_id: Optional[str] = None, tab_name: Optional[str] = None):
    query = {}
    if date:
        query["date"] = date
    if instructor_id:
        query["instructor_id"] = instructor_id
    if tab_name:
        query["tab_name"] = tab_name
    records = await db.attendance.find(query, {"_id": 0}).sort("scanned_at", -1).to_list(1000)
    return records

@api_router.get("/attendance/stats")
async def get_attendance_stats():
    total_instructors = await db.instructors.count_documents({})
    total_lessons = await db.lessons.count_documents({})
    total_attendance = await db.attendance.count_documents({})
    today_str = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    today_attendance = await db.attendance.count_documents({"date": today_str})
    total_substitutions = await db.attendance.count_documents({"type": "substitution"})
    return {
        "total_instructors": total_instructors,
        "total_lessons": total_lessons,
        "total_attendance": total_attendance,
        "today_attendance": today_attendance,
        "total_substitutions": total_substitutions
    }

# --- Weeks ---
@api_router.get("/weeks")
async def get_weeks():
    weeks = await db.weeks.find({}, {"_id": 0}).to_list(20)
    return weeks

# --- Export ---
@api_router.get("/export/excel")
async def export_excel(user=Depends(get_current_user)):
    filepath = ROOT_DIR / 'uploaded_excel.xlsx'
    if not filepath.exists():
        raise HTTPException(status_code=404, detail="No Excel file uploaded yet")
    
    wb = openpyxl.load_workbook(filepath)
    
    # Get all attendance records
    records = await db.attendance.find({}, {"_id": 0}).to_list(10000)
    
    # Add ATTENDANCE_LOG sheet
    if 'ATTENDANCE_LOG' in wb.sheetnames:
        del wb['ATTENDANCE_LOG']
    ws = wb.create_sheet('ATTENDANCE_LOG')
    headers = ['Record ID', 'Date', 'Instructor ID', 'Instructor Name', 'Tab', 'Lesson', 'Type', 'Status', 'Original Instructor', 'Hours', 'Scanned At']
    ws.append(headers)
    
    for rec in records:
        ws.append([
            rec.get("record_id", ""),
            rec.get("date", ""),
            rec.get("instructor_id", ""),
            rec.get("instructor_name", ""),
            rec.get("tab_name", ""),
            rec.get("lesson_name", ""),
            rec.get("type", ""),
            rec.get("status", ""),
            rec.get("original_instructor_name", ""),
            rec.get("hours", ""),
            rec.get("scanned_at", "")
        ])
    
    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    
    return StreamingResponse(
        buf,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=attendance_export.xlsx"}
    )

# --- Auto-import on startup if file exists ---
async def auto_import_excel():
    filepath = ROOT_DIR / 'uploaded_excel.xlsx'
    if filepath.exists():
        count = await db.instructors.count_documents({})
        if count == 0:
            logger.info("Auto-importing Excel file...")
            with open(filepath, 'rb') as f:
                content = f.read()
            wb = openpyxl.load_workbook(io.BytesIO(content), data_only=True)
            
            if 'INSTRUCTORS' in wb.sheetnames:
                ws = wb['INSTRUCTORS']
                for row in ws.iter_rows(min_row=2, values_only=True):
                    if row[0] and row[1]:
                        await db.instructors.update_one(
                            {"instructor_id": str(row[0]).strip()},
                            {"$set": {
                                "instructor_id": str(row[0]).strip(),
                                "display_name": str(row[1]).strip(),
                                "active": str(row[2]).strip().upper() == 'TRUE' if row[2] else True,
                                "updated_at": datetime.now(timezone.utc).isoformat()
                            }},
                            upsert=True
                        )

            if 'LESSONS_MASTER' in wb.sheetnames:
                ws = wb['LESSONS_MASTER']
                for row in ws.iter_rows(min_row=2, values_only=True):
                    if row[0] and row[1]:
                        tab_name = str(row[0]).strip()
                        lesson_name = str(row[1]).strip()
                        scheduled_id = str(row[3]).strip() if row[3] else ""
                        lesson_uid = f"{tab_name}_{lesson_name}_{scheduled_id}"
                        await db.lessons.update_one(
                            {"lesson_uid": lesson_uid},
                            {"$set": {
                                "lesson_uid": lesson_uid,
                                "tab_name": tab_name,
                                "lesson_name": lesson_name,
                                "scheduled_display_name": str(row[2]).strip() if row[2] else "",
                                "scheduled_instructor_id": scheduled_id,
                                "active": str(row[4]).strip().upper() == 'TRUE' if row[4] else True,
                                "updated_at": datetime.now(timezone.utc).isoformat()
                            }},
                            upsert=True
                        )

            if 'ASSIGNMENTS' in wb.sheetnames:
                ws = wb['ASSIGNMENTS']
                for row in ws.iter_rows(min_row=2, values_only=True):
                    if row[0] and row[1] and row[2]:
                        instructor_id = str(row[0]).strip()
                        tab_name = str(row[1]).strip()
                        lesson_name = str(row[2]).strip()
                        assign_uid = f"{instructor_id}_{tab_name}_{lesson_name}"
                        await db.assignments.update_one(
                            {"assign_uid": assign_uid},
                            {"$set": {
                                "assign_uid": assign_uid,
                                "instructor_id": instructor_id,
                                "tab_name": tab_name,
                                "lesson_name": lesson_name,
                                "updated_at": datetime.now(timezone.utc).isoformat()
                            }},
                            upsert=True
                        )

            if 'ΗΜΕΡΟΜΗΝΙΕΣ' in wb.sheetnames:
                ws = wb['ΗΜΕΡΟΜΗΝΙΕΣ']
                for row in ws.iter_rows(min_row=2, max_row=20, values_only=True):
                    if row[0]:
                        week_label = str(row[0]).strip()
                        dates = {}
                        days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday']
                        for i, day in enumerate(days):
                            cell_val = row[i + 1] if i + 1 < len(row) else None
                            if cell_val and isinstance(cell_val, datetime):
                                dates[day] = cell_val.isoformat()
                        if dates:
                            await db.weeks.update_one(
                                {"week_label": week_label},
                                {"$set": {"week_label": week_label, "dates": dates, "updated_at": datetime.now(timezone.utc).isoformat()}},
                                upsert=True
                            )
            logger.info("Auto-import complete")

async def seed_admin():
    admin_email = os.environ.get("ADMIN_EMAIL", "admin@attendance.com")
    admin_password = os.environ.get("ADMIN_PASSWORD", "admin123")
    existing = await db.users.find_one({"email": admin_email})
    if existing is None:
        hashed = hash_password(admin_password)
        await db.users.insert_one({
            "email": admin_email,
            "password_hash": hashed,
            "name": "Admin",
            "role": "admin",
            "created_at": datetime.now(timezone.utc).isoformat()
        })
        logger.info(f"Admin user seeded: {admin_email}")
    elif not verify_password(admin_password, existing["password_hash"]):
        await db.users.update_one({"email": admin_email}, {"$set": {"password_hash": hash_password(admin_password)}})
        logger.info("Admin password updated")

@app.on_event("startup")
async def startup():
    await db.users.create_index("email", unique=True)
    await db.instructors.create_index("instructor_id", unique=True)
    await db.lessons.create_index("lesson_uid", unique=True)
    await db.assignments.create_index("assign_uid", unique=True)
    await db.attendance.create_index([("instructor_id", 1), ("date", 1)])
    await seed_admin()
    await auto_import_excel()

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
