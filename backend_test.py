#!/usr/bin/env python3

import requests
import sys
import json
from datetime import datetime

class AttendanceAPITester:
    def __init__(self, base_url="https://excel-to-slides-2.preview.emergentagent.com"):
        self.base_url = base_url
        self.token = None
        self.tests_run = 0
        self.tests_passed = 0
        self.failed_tests = []
        self.test_instructor_id = "TRK020"  # Test instructor ID
        self.active_session_id = None

    def run_test(self, name, method, endpoint, expected_status, data=None, headers=None):
        """Run a single API test"""
        url = f"{self.base_url}/api/{endpoint}"
        test_headers = {'Content-Type': 'application/json'}
        if self.token:
            test_headers['Authorization'] = f'Bearer {self.token}'
        if headers:
            test_headers.update(headers)

        self.tests_run += 1
        print(f"\n🔍 Testing {name}...")
        print(f"   URL: {url}")
        
        try:
            if method == 'GET':
                response = requests.get(url, headers=test_headers)
            elif method == 'POST':
                response = requests.post(url, json=data, headers=test_headers)
            elif method == 'PUT':
                response = requests.put(url, json=data, headers=test_headers)
            elif method == 'DELETE':
                response = requests.delete(url, headers=test_headers)

            success = response.status_code == expected_status
            if success:
                self.tests_passed += 1
                print(f"✅ Passed - Status: {response.status_code}")
                try:
                    response_data = response.json() if response.content else {}
                    return True, response_data
                except:
                    return True, {}
            else:
                print(f"❌ Failed - Expected {expected_status}, got {response.status_code}")
                print(f"   Response: {response.text[:200]}")
                self.failed_tests.append({
                    "test": name,
                    "endpoint": endpoint,
                    "expected": expected_status,
                    "actual": response.status_code,
                    "response": response.text[:200]
                })
                return False, {}

        except Exception as e:
            print(f"❌ Failed - Error: {str(e)}")
            self.failed_tests.append({
                "test": name,
                "endpoint": endpoint,
                "error": str(e)
            })
            return False, {}

    def test_login(self):
        """Test admin login"""
        success, response = self.run_test(
            "Admin Login",
            "POST",
            "auth/login",
            200,
            data={"email": "admin@attendance.com", "password": "admin123"}
        )
        if success and 'access_token' in response:
            self.token = response['access_token']
            print(f"   Token obtained: {self.token[:20]}...")
            return True
        return False

    def test_auth_me(self):
        """Test get current user"""
        success, response = self.run_test(
            "Get Current User",
            "GET",
            "auth/me",
            200
        )
        return success and response.get('email') == 'admin@attendance.com'

    def test_get_instructors(self):
        """Test get all instructors"""
        success, response = self.run_test(
            "Get All Instructors",
            "GET",
            "instructors",
            200
        )
        if success:
            print(f"   Found {len(response)} instructors")
            return len(response) > 0
        return False

    def test_get_instructor_detail(self, instructor_id="TRK001"):
        """Test get specific instructor"""
        success, response = self.run_test(
            f"Get Instructor {instructor_id}",
            "GET",
            f"instructors/{instructor_id}",
            200
        )
        if success:
            print(f"   Instructor: {response.get('display_name', 'Unknown')}")
            return response.get('instructor_id') == instructor_id
        return False

    def test_get_qr_code(self, instructor_id="TRK001"):
        """Test get QR code for instructor"""
        success, response = self.run_test(
            f"Get QR Code for {instructor_id}",
            "GET",
            f"instructors/{instructor_id}/qrcode",
            200
        )
        if success:
            has_qr = 'qr_code' in response and response['qr_code'].startswith('data:image/png;base64,')
            print(f"   QR Code present: {has_qr}")
            return has_qr
        return False

    def test_get_lessons(self):
        """Test get all lessons"""
        success, response = self.run_test(
            "Get All Lessons",
            "GET",
            "lessons",
            200
        )
        if success:
            print(f"   Found {len(response)} lessons")
            return len(response) > 0
        return False

    def test_get_lesson_tabs(self):
        """Test get lesson tabs"""
        success, response = self.run_test(
            "Get Lesson Tabs",
            "GET",
            "lessons/tabs",
            200
        )
        if success:
            print(f"   Found {len(response)} tabs: {response[:3]}")
            return len(response) > 0
        return False

    def test_attendance_stats(self):
        """Test get attendance stats"""
        success, response = self.run_test(
            "Get Attendance Stats",
            "GET",
            "attendance/stats",
            200
        )
        if success:
            stats = response
            print(f"   Instructors: {stats.get('total_instructors', 0)}")
            print(f"   Lessons: {stats.get('total_lessons', 0)}")
            print(f"   Active Now: {stats.get('active_now', 0)}")
            print(f"   Today Sessions: {stats.get('today_sessions', 0)}")
            print(f"   Total Hours: {stats.get('total_hours', 0)}")
            return stats.get('total_instructors', 0) > 0 and stats.get('total_lessons', 0) > 0
        return False

    def test_smart_scan_checkin(self, instructor_id=None):
        """Test smart scan for check-in (should return lesson selection)"""
        if instructor_id is None:
            instructor_id = self.test_instructor_id
        success, response = self.run_test(
            f"Smart Scan for {instructor_id} (Check-in)",
            "POST",
            "scan",
            200,
            data={"instructor_id": instructor_id}
        )
        if success:
            action = response.get('action')
            print(f"   Scan action: {action}")
            if action == 'checkin':
                my_lessons = response.get('my_lessons', [])
                all_lessons = response.get('all_lessons', [])
                print(f"   My lessons: {len(my_lessons)}")
                print(f"   All lessons: {len(all_lessons)}")
                return len(all_lessons) > 0
            elif action == 'checkout':
                print(f"   Already checked in - active session found")
                return True
            return False
        return False

    def test_checkin_regular(self, instructor_id=None):
        """Test regular check-in"""
        if instructor_id is None:
            instructor_id = self.test_instructor_id
        
        # First get available lessons
        scan_success, scan_response = self.run_test(
            f"Get Lessons for Check-in {instructor_id}",
            "POST",
            "scan",
            200,
            data={"instructor_id": instructor_id}
        )
        
        if scan_success and scan_response.get('action') == 'checkin':
            lessons = scan_response.get('my_lessons', []) or scan_response.get('all_lessons', [])
            if lessons:
                lesson_uid = lessons[0]['lesson_uid']
                success, response = self.run_test(
                    f"Check-in {instructor_id} - {lesson_uid}",
                    "POST",
                    "checkin",
                    200,
                    data={"instructor_id": instructor_id, "lesson_uid": lesson_uid}
                )
                if success:
                    status = response.get('status')
                    session = response.get('session', {})
                    self.active_session_id = session.get('session_id')
                    print(f"   Check-in status: {status}")
                    print(f"   Session ID: {self.active_session_id}")
                    return status == 'checked_in' and self.active_session_id
        return False

    def test_checkin_makeup(self, instructor_id=None):
        """Test makeup (αναπλήρωση) check-in"""
        if instructor_id is None:
            instructor_id = self.test_instructor_id
        
        # First get available lessons
        scan_success, scan_response = self.run_test(
            f"Get Lessons for Makeup {instructor_id}",
            "POST",
            "scan",
            200,
            data={"instructor_id": instructor_id}
        )
        
        if scan_success and scan_response.get('action') == 'checkin':
            lessons = scan_response.get('my_lessons', [])
            if lessons:
                lesson_uid = lessons[0]['lesson_uid']
                success, response = self.run_test(
                    f"Makeup Check-in {instructor_id} - {lesson_uid}",
                    "POST",
                    "checkin",
                    200,
                    data={"instructor_id": instructor_id, "lesson_uid": lesson_uid, "is_makeup": True}
                )
                if success:
                    status = response.get('status')
                    session = response.get('session', {})
                    is_makeup = session.get('is_makeup', False)
                    print(f"   Makeup status: {status}")
                    print(f"   Session ID: {session.get('session_id')}")
                    print(f"   Is makeup: {is_makeup}")
                    return status == 'checked_in' and is_makeup
        return False

    def test_get_live_sessions(self):
        """Test get live (active) sessions"""
        success, response = self.run_test(
            "Get Live Sessions",
            "GET",
            "live",
            200
        )
        if success:
            print(f"   Found {len(response)} active sessions")
            for session in response:
                print(f"     - {session.get('instructor_name')} ({session.get('elapsed_minutes', 0)}m)")
            return True  # Can be empty
        return False

    def test_smart_scan_checkout(self, instructor_id=None):
        """Test smart scan for check-out (should return checkout info)"""
        if instructor_id is None:
            instructor_id = self.test_instructor_id
        success, response = self.run_test(
            f"Smart Scan for {instructor_id} (Check-out)",
            "POST",
            "scan",
            200,
            data={"instructor_id": instructor_id}
        )
        if success:
            action = response.get('action')
            print(f"   Scan action: {action}")
            if action == 'checkout':
                active_session = response.get('active_session', {})
                print(f"   Active session: {active_session.get('lesson_name', 'Unknown')}")
                return active_session.get('session_id') is not None
            return action == 'checkin'  # If no active session, should return checkin
        return False

    def test_checkout(self, instructor_id=None):
        """Test check-out"""
        if instructor_id is None:
            instructor_id = self.test_instructor_id
        
        if not self.active_session_id:
            print("   No active session to check out")
            return False
            
        success, response = self.run_test(
            f"Check-out {instructor_id}",
            "POST",
            "checkout",
            200,
            data={"instructor_id": instructor_id, "session_id": self.active_session_id}
        )
        if success:
            status = response.get('status')
            hours = response.get('hours', 0)
            excel_updated = response.get('excel_updated', False)
            print(f"   Check-out status: {status}")
            print(f"   Hours recorded: {hours}")
            print(f"   Excel updated: {excel_updated}")
            return status == 'checked_out' and hours >= 0
        return False

    def test_get_sessions(self):
        """Test get all sessions"""
        success, response = self.run_test(
            "Get All Sessions",
            "GET",
            "sessions",
            200
        )
        if success:
            print(f"   Found {len(response)} total sessions")
            completed = [s for s in response if s.get('status') == 'completed']
            active = [s for s in response if s.get('status') == 'active']
            print(f"   Completed: {len(completed)}, Active: {len(active)}")
            return True  # Can be empty initially
        return False

    def test_bulk_qr_codes(self):
        """Test bulk QR codes API - NEW FEATURE"""
        success, response = self.run_test(
            "Get Bulk QR Codes",
            "GET",
            "instructors/qrcodes/bulk",
            200
        )
        if success:
            print(f"   Found {len(response)} QR codes")
            if len(response) > 0:
                first_qr = response[0]
                has_required_fields = all(field in first_qr for field in ['instructor_id', 'display_name', 'qr_code'])
                has_base64_qr = first_qr.get('qr_code', '').startswith('data:image/png;base64,')
                print(f"   Required fields present: {has_required_fields}")
                print(f"   QR code is base64 PNG: {has_base64_qr}")
                print(f"   Sample instructor: {first_qr.get('display_name', 'Unknown')}")
                return has_required_fields and has_base64_qr and len(response) >= 80  # Should have ~88 instructors
            return False
        return False

    def test_weekly_schedule(self):
        """Test weekly schedule API - NEW FEATURE"""
        success, response = self.run_test(
            "Get Weekly Schedule",
            "GET",
            "schedule/weekly",
            200
        )
        if success:
            current_week = response.get('current_week')
            all_weeks = response.get('all_weeks', [])
            schedule = response.get('schedule', {})
            today = response.get('today', '')
            
            print(f"   Current week: {current_week.get('week_label') if current_week else 'None'}")
            print(f"   Total weeks: {len(all_weeks)}")
            print(f"   Schedule tabs: {len(schedule)}")
            print(f"   Today: {today}")
            
            # Check if current week has proper structure
            if current_week:
                dates = current_week.get('dates', {})
                print(f"   Week dates: {list(dates.keys())}")
                
            # Check schedule structure
            if schedule:
                first_tab = list(schedule.keys())[0]
                lessons = schedule[first_tab]
                print(f"   Sample tab '{first_tab}': {len(lessons)} lessons")
                if lessons:
                    first_lesson = lessons[0]
                    required_fields = ['lesson_uid', 'lesson_name', 'instructor_name', 'status']
                    has_fields = all(field in first_lesson for field in required_fields)
                    print(f"   Lesson fields present: {has_fields}")
                    print(f"   Sample lesson status: {first_lesson.get('status', 'Unknown')}")
                    return has_fields and len(all_weeks) > 0
            
            return len(all_weeks) > 0  # At least should have weeks data
        return False

    def test_weekly_schedule_with_week_param(self):
        """Test weekly schedule API with specific week parameter"""
        # First get available weeks
        success, response = self.run_test(
            "Get Available Weeks",
            "GET",
            "schedule/weekly",
            200
        )
        if success and response.get('all_weeks'):
            # Test with specific week
            week_label = response['all_weeks'][0]['week_label']
            success2, response2 = self.run_test(
                f"Get Schedule for Week {week_label}",
                "GET",
                f"schedule/weekly?week={week_label}",
                200
            )
            if success2:
                current_week = response2.get('current_week')
                print(f"   Requested week: {week_label}")
                print(f"   Returned week: {current_week.get('week_label') if current_week else 'None'}")
                return current_week and current_week.get('week_label') == week_label
        return False

    def test_weekly_summary(self):
        """Test weekly summary API - FIXED FEATURE"""
        success, response = self.run_test(
            "Get Weekly Summary",
            "GET",
            "summary/weekly",
            200
        )
        if success:
            week = response.get('week')
            all_weeks = response.get('all_weeks', [])
            instructors = response.get('instructors', [])
            totals = response.get('totals', {})
            week_range = response.get('week_range', '')
            
            print(f"   Current week: {week.get('week_label') if week else 'None'}")
            print(f"   Week range: {week_range}")
            print(f"   Total weeks: {len(all_weeks)}")
            print(f"   Instructors with data: {len(instructors)}")
            print(f"   Total hours: {totals.get('total_hours', 0)}")
            print(f"   Total sessions: {totals.get('total_sessions', 0)}")
            print(f"   Total makeup hours: {totals.get('total_makeup_hours', 0)}")
            
            # Check structure
            if instructors:
                first_instructor = instructors[0]
                required_fields = ['instructor_id', 'instructor_name', 'total_hours', 'regular_hours', 'makeup_hours', 'session_count', 'lessons']
                has_fields = all(field in first_instructor for field in required_fields)
                print(f"   Instructor fields present: {has_fields}")
                return has_fields and len(all_weeks) > 0
            
            return len(all_weeks) > 0  # At least should have weeks data
        return False

    def test_weekly_summary_with_week_param(self):
        """Test weekly summary API with specific week parameter"""
        # First get available weeks
        success, response = self.run_test(
            "Get Available Weeks for Summary",
            "GET",
            "summary/weekly",
            200
        )
        if success and response.get('all_weeks'):
            # Test with specific week (8η week mentioned in review)
            week_label = "8η"
            success2, response2 = self.run_test(
                f"Get Summary for Week {week_label}",
                "GET",
                f"summary/weekly?week_label={week_label}",
                200
            )
            if success2:
                week = response2.get('week')
                instructors = response2.get('instructors', [])
                print(f"   Requested week: {week_label}")
                print(f"   Returned week: {week.get('week_label') if week else 'None'}")
                print(f"   Instructors in 8η week: {len(instructors)}")
                return week and week.get('week_label') == week_label
        return False

    def test_notifications(self):
        """Test notifications API - NEW FEATURE"""
        success, response = self.run_test(
            "Get Notifications",
            "GET",
            "notifications",
            200
        )
        if success:
            print(f"   Found {len(response)} notifications")
            if response:
                first_notif = response[0]
                required_fields = ['type', 'title', 'message', 'instructor_id', 'session_id']
                has_fields = all(field in first_notif for field in required_fields)
                print(f"   Notification fields present: {has_fields}")
                print(f"   Sample notification type: {first_notif.get('type', 'Unknown')}")
                print(f"   Sample notification title: {first_notif.get('title', 'Unknown')}")
                return has_fields
            else:
                print("   No notifications (expected if no long sessions)")
                return True  # Empty notifications is valid
        return False

    def test_export_excel(self):
        """Test export Excel functionality"""
        success, response = self.run_test(
            "Export Excel",
            "GET",
            "export/excel",
            200
        )
        return success

    def test_logout(self):
        """Test logout"""
        success, response = self.run_test(
            "Logout",
            "POST",
            "auth/logout",
            200
        )
        return success

def main():
    print("🚀 Starting Attendance Register API Tests (Check-in/Check-out System)")
    print("=" * 70)
    
    tester = AttendanceAPITester()
    
    # Test sequence focusing on FIXED FEATURES from review request
    tests = [
        ("Login", tester.test_login),
        ("Get Current User", tester.test_auth_me),
        ("Get Instructors", tester.test_get_instructors),
        ("Get Instructor Detail", tester.test_get_instructor_detail),
        ("Get QR Code", tester.test_get_qr_code),
        ("Bulk QR Codes", tester.test_bulk_qr_codes),
        ("Get Lessons", tester.test_get_lessons),
        ("Get Lesson Tabs", tester.test_get_lesson_tabs),
        ("Weekly Schedule", tester.test_weekly_schedule),
        ("Weekly Schedule with Week Param", tester.test_weekly_schedule_with_week_param),
        ("Weekly Summary (FIXED)", tester.test_weekly_summary),  # FIXED FEATURE
        ("Weekly Summary with Week Param (FIXED)", tester.test_weekly_summary_with_week_param),  # FIXED FEATURE
        ("Notifications (NEW)", tester.test_notifications),  # NEW FEATURE
        ("Get Attendance Stats", tester.test_attendance_stats),
        ("Smart Scan (Check-in)", tester.test_smart_scan_checkin),
        ("Regular Check-in", tester.test_checkin_regular),
        ("Makeup Check-in (FIXED)", tester.test_checkin_makeup),  # FIXED FEATURE - is_makeup field
        ("Get Live Sessions", tester.test_get_live_sessions),
        ("Smart Scan (Check-out)", tester.test_smart_scan_checkout),
        ("Check-out", tester.test_checkout),
        ("Get All Sessions", tester.test_get_sessions),
        ("Export Excel", tester.test_export_excel),
        ("Logout", tester.test_logout),
    ]
    
    for test_name, test_func in tests:
        try:
            result = test_func()
            if not result:
                print(f"⚠️  {test_name} test had issues but continued...")
        except Exception as e:
            print(f"💥 {test_name} test crashed: {str(e)}")
            tester.failed_tests.append({
                "test": test_name,
                "error": f"Test crashed: {str(e)}"
            })
    
    # Print summary
    print("\n" + "=" * 70)
    print(f"📊 Test Summary:")
    print(f"   Tests run: {tester.tests_run}")
    print(f"   Tests passed: {tester.tests_passed}")
    print(f"   Success rate: {(tester.tests_passed/tester.tests_run*100):.1f}%" if tester.tests_run > 0 else "0%")
    
    if tester.failed_tests:
        print(f"\n❌ Failed Tests ({len(tester.failed_tests)}):")
        for failure in tester.failed_tests:
            print(f"   - {failure.get('test', 'Unknown')}: {failure.get('error', failure.get('response', 'Unknown error'))}")
    
    return 0 if tester.tests_passed == tester.tests_run else 1

if __name__ == "__main__":
    sys.exit(main())