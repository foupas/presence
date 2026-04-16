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
            print(f"   Today Attendance: {stats.get('today_attendance', 0)}")
            return stats.get('total_instructors', 0) > 0 and stats.get('total_lessons', 0) > 0
        return False

    def test_scan_attendance(self, instructor_id="TRK001"):
        """Test scan attendance (should return lesson selection)"""
        success, response = self.run_test(
            f"Scan Attendance for {instructor_id}",
            "POST",
            "attendance/scan",
            200,
            data={"instructor_id": instructor_id}
        )
        if success:
            status = response.get('status')
            print(f"   Scan status: {status}")
            if status == 'select_lesson':
                lessons = response.get('lessons', [])
                print(f"   Available lessons: {len(lessons)}")
                return len(lessons) > 0
            return status in ['success', 'duplicate', 'select_lesson']
        return False

    def test_record_attendance_with_lesson(self, instructor_id="TRK001"):
        """Test recording attendance with a specific lesson"""
        # First get available lessons for the instructor
        scan_success, scan_response = self.run_test(
            f"Get Lessons for {instructor_id}",
            "POST",
            "attendance/scan",
            200,
            data={"instructor_id": instructor_id}
        )
        
        if scan_success and scan_response.get('status') == 'select_lesson':
            lessons = scan_response.get('lessons', [])
            if lessons:
                lesson_id = lessons[0]['lesson_uid']
                success, response = self.run_test(
                    f"Record Attendance for {instructor_id} - {lesson_id}",
                    "POST",
                    "attendance/scan",
                    200,
                    data={"instructor_id": instructor_id, "lesson_id": lesson_id}
                )
                if success:
                    status = response.get('status')
                    print(f"   Record status: {status}")
                    return status in ['success', 'duplicate']
        return False

    def test_get_attendance_records(self):
        """Test get attendance records"""
        success, response = self.run_test(
            "Get Attendance Records",
            "GET",
            "attendance",
            200
        )
        if success:
            print(f"   Found {len(response)} attendance records")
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
    print("🚀 Starting Attendance Register API Tests")
    print("=" * 50)
    
    tester = AttendanceAPITester()
    
    # Test sequence
    tests = [
        ("Login", tester.test_login),
        ("Get Current User", tester.test_auth_me),
        ("Get Instructors", tester.test_get_instructors),
        ("Get Instructor Detail", tester.test_get_instructor_detail),
        ("Get QR Code", tester.test_get_qr_code),
        ("Get Lessons", tester.test_get_lessons),
        ("Get Lesson Tabs", tester.test_get_lesson_tabs),
        ("Get Attendance Stats", tester.test_attendance_stats),
        ("Scan Attendance", tester.test_scan_attendance),
        ("Record Attendance", tester.test_record_attendance_with_lesson),
        ("Get Attendance Records", tester.test_get_attendance_records),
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
    print("\n" + "=" * 50)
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