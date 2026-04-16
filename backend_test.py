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

    def test_checkin_substitute(self, instructor_id=None):
        """Test substitution check-in"""
        if instructor_id is None:
            instructor_id = self.test_instructor_id
        
        # First get available lessons
        scan_success, scan_response = self.run_test(
            f"Get Lessons for Substitution {instructor_id}",
            "POST",
            "scan",
            200,
            data={"instructor_id": instructor_id}
        )
        
        if scan_success and scan_response.get('action') == 'checkin':
            lessons = scan_response.get('all_lessons', [])
            if lessons:
                # Find a lesson not assigned to this instructor
                lesson_uid = None
                for lesson in lessons:
                    if lesson.get('scheduled_instructor_id') != instructor_id:
                        lesson_uid = lesson['lesson_uid']
                        break
                
                if lesson_uid:
                    success, response = self.run_test(
                        f"Substitution Check-in {instructor_id} - {lesson_uid}",
                        "POST",
                        "checkin/substitute",
                        200,
                        data={"substitute_instructor_id": instructor_id, "original_lesson_uid": lesson_uid}
                    )
                    if success:
                        status = response.get('status')
                        session = response.get('session', {})
                        print(f"   Substitution status: {status}")
                        print(f"   Session ID: {session.get('session_id')}")
                        return status == 'checked_in'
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
    
    # Test sequence for new check-in/check-out system
    tests = [
        ("Login", tester.test_login),
        ("Get Current User", tester.test_auth_me),
        ("Get Instructors", tester.test_get_instructors),
        ("Get Instructor Detail", tester.test_get_instructor_detail),
        ("Get QR Code", tester.test_get_qr_code),
        ("Get Lessons", tester.test_get_lessons),
        ("Get Lesson Tabs", tester.test_get_lesson_tabs),
        ("Get Attendance Stats", tester.test_attendance_stats),
        ("Smart Scan (Check-in)", tester.test_smart_scan_checkin),
        ("Regular Check-in", tester.test_checkin_regular),
        ("Get Live Sessions", tester.test_get_live_sessions),
        ("Smart Scan (Check-out)", tester.test_smart_scan_checkout),
        ("Check-out", tester.test_checkout),
        ("Substitution Check-in", tester.test_checkin_substitute),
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