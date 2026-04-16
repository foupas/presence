#!/usr/bin/env python3

import requests
import sys
import json
from datetime import datetime

class FocusedAttendanceAPITester:
    def __init__(self, base_url="https://excel-to-slides-2.preview.emergentagent.com"):
        self.base_url = base_url
        self.token = None
        self.tests_run = 0
        self.tests_passed = 0
        self.failed_tests = []
        self.session_id = None

    def run_test(self, name, method, endpoint, expected_status, data=None):
        """Run a single API test"""
        url = f"{self.base_url}/api/{endpoint}"
        headers = {'Content-Type': 'application/json'}
        if self.token:
            headers['Authorization'] = f'Bearer {self.token}'

        self.tests_run += 1
        print(f"\n🔍 Testing {name}...")
        
        try:
            if method == 'GET':
                response = requests.get(url, headers=headers)
            elif method == 'POST':
                response = requests.post(url, json=data, headers=headers)

            success = response.status_code == expected_status
            if success:
                self.tests_passed += 1
                print(f"✅ Passed - Status: {response.status_code}")
                try:
                    return True, response.json() if response.content else {}
                except:
                    return True, {}
            else:
                print(f"❌ Failed - Expected {expected_status}, got {response.status_code}")
                try:
                    error_detail = response.json()
                    print(f"   Error: {error_detail}")
                except:
                    print(f"   Error: {response.text}")
                self.failed_tests.append({
                    "test": name,
                    "expected": expected_status,
                    "actual": response.status_code,
                    "endpoint": endpoint
                })
                return False, {}

        except Exception as e:
            print(f"❌ Failed - Error: {str(e)}")
            self.failed_tests.append({
                "test": name,
                "error": str(e),
                "endpoint": endpoint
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
            print(f"   ✅ Token obtained successfully")
            return True
        return False

    def test_old_substitute_endpoint_removed(self):
        """CRITICAL: Test that old /api/checkin/substitute endpoint is REMOVED"""
        success, response = self.run_test(
            "OLD Substitute Endpoint (should be 404/405)",
            "POST",
            "checkin/substitute",
            404,  # Should be 404 or 405 since endpoint is removed
            data={"instructor_id": "TRK020", "lesson_uid": "test"}
        )
        if success:
            print("   ✅ OLD substitute endpoint correctly removed")
        return success

    def test_checkin_with_is_makeup_field(self):
        """CRITICAL: Test that POST /api/checkin accepts is_makeup boolean field"""
        # First get a lesson for TRK020
        success, scan_response = self.run_test(
            "Scan TRK020 for lessons",
            "POST",
            "scan",
            200,
            data={"instructor_id": "TRK020"}
        )
        
        if not success:
            return False
            
        if scan_response.get('action') == 'checkout':
            # Need to checkout first
            active_session = scan_response.get('active_session', {})
            session_id = active_session.get('session_id')
            if session_id:
                self.run_test(
                    "Checkout existing session",
                    "POST",
                    "checkout",
                    200,
                    data={"instructor_id": "TRK020", "session_id": session_id}
                )
                # Scan again
                success, scan_response = self.run_test(
                    "Scan TRK020 again",
                    "POST",
                    "scan",
                    200,
                    data={"instructor_id": "TRK020"}
                )
        
        if scan_response.get('action') != 'checkin':
            print("   ❌ Cannot test checkin - unexpected scan response")
            return False
            
        lessons = scan_response.get('my_lessons', [])
        if not lessons:
            print("   ❌ No lessons available for TRK020")
            return False
            
        lesson_uid = lessons[0]['lesson_uid']
        
        # Test regular check-in (is_makeup=false)
        success, response = self.run_test(
            "Check-in with is_makeup=false",
            "POST",
            "checkin",
            200,
            data={
                "instructor_id": "TRK020",
                "lesson_uid": lesson_uid,
                "is_makeup": False
            }
        )
        
        if success:
            session = response.get('session', {})
            self.session_id = session.get('session_id')
            is_makeup = session.get('is_makeup')
            print(f"   ✅ Regular check-in successful, is_makeup={is_makeup}")
            
            # Checkout to test makeup
            if self.session_id:
                self.run_test(
                    "Checkout regular session",
                    "POST",
                    "checkout",
                    200,
                    data={"instructor_id": "TRK020", "session_id": self.session_id}
                )
                
                # Test makeup check-in (is_makeup=true)
                success2, response2 = self.run_test(
                    "Check-in with is_makeup=true",
                    "POST",
                    "checkin",
                    200,
                    data={
                        "instructor_id": "TRK020",
                        "lesson_uid": lesson_uid,
                        "is_makeup": True
                    }
                )
                
                if success2:
                    session2 = response2.get('session', {})
                    is_makeup2 = session2.get('is_makeup')
                    print(f"   ✅ Makeup check-in successful, is_makeup={is_makeup2}")
                    self.session_id = session2.get('session_id')
                    return is_makeup2 == True
                    
        return success

    def test_weekly_summary_endpoint(self):
        """NEW: Test GET /api/summary/weekly endpoint"""
        success, response = self.run_test(
            "Weekly Summary",
            "GET",
            "summary/weekly",
            200
        )
        
        if success:
            week = response.get('week')
            instructors = response.get('instructors', [])
            totals = response.get('totals', {})
            
            print(f"   ✅ Week: {week.get('week_label') if week else 'None'}")
            print(f"   ✅ Instructors: {len(instructors)}")
            print(f"   ✅ Total hours: {totals.get('total_hours', 0)}")
            print(f"   ✅ Makeup hours: {totals.get('total_makeup_hours', 0)}")
            
            # Check if instructors have makeup_hours field
            if instructors:
                sample_instructor = instructors[0]
                has_makeup_hours = 'makeup_hours' in sample_instructor
                print(f"   ✅ Instructors have makeup_hours field: {has_makeup_hours}")
                return has_makeup_hours
            return True
        return False

    def test_notifications_endpoint(self):
        """NEW: Test GET /api/notifications endpoint"""
        success, response = self.run_test(
            "Get Notifications",
            "GET",
            "notifications",
            200
        )
        
        if success:
            notifications = response if isinstance(response, list) else []
            print(f"   ✅ Found {len(notifications)} notifications")
            
            # Check notification structure
            if notifications:
                sample = notifications[0]
                required_fields = ['type', 'title', 'message', 'session_id']
                has_required = all(field in sample for field in required_fields)
                print(f"   ✅ Notifications have required fields: {has_required}")
                return has_required
            return True
        return False

    def test_force_checkout_endpoint(self):
        """NEW: Test POST /api/notifications/force-checkout endpoint"""
        if not self.session_id:
            print("   ⚠️ No active session to test force checkout")
            return True
            
        success, response = self.run_test(
            "Force Checkout",
            "POST",
            f"notifications/force-checkout?session_id={self.session_id}",
            200
        )
        
        if success:
            hours = response.get('hours', 0)
            print(f"   ✅ Force checkout successful, hours: {hours}")
            return True
        return False

    def test_sessions_have_makeup_field(self):
        """Verify sessions have is_makeup field instead of is_substitution"""
        success, response = self.run_test(
            "Get Sessions",
            "GET",
            "sessions",
            200
        )
        
        if success:
            sessions = response if isinstance(response, list) else []
            print(f"   ✅ Found {len(sessions)} sessions")
            
            if sessions:
                # Check if sessions have is_makeup field
                makeup_sessions = [s for s in sessions if 'is_makeup' in s]
                substitution_sessions = [s for s in sessions if 'is_substitution' in s]
                
                print(f"   ✅ Sessions with is_makeup field: {len(makeup_sessions)}")
                print(f"   ✅ Sessions with old is_substitution field: {len(substitution_sessions)}")
                
                # Should have is_makeup, not is_substitution
                return len(makeup_sessions) > 0 and len(substitution_sessions) == 0
            return True
        return False

def main():
    print("🎯 FOCUSED ATTENDANCE SYSTEM API TESTS")
    print("Testing key changes: is_makeup field, removed substitute endpoint, new summary/notifications")
    print("=" * 80)
    
    tester = FocusedAttendanceAPITester()
    
    # Test sequence focusing on the key changes
    tests = [
        ("Admin Login", tester.test_login),
        ("OLD Substitute Endpoint Removed", tester.test_old_substitute_endpoint_removed),
        ("Check-in with is_makeup Field", tester.test_checkin_with_is_makeup_field),
        ("Weekly Summary Endpoint", tester.test_weekly_summary_endpoint),
        ("Notifications Endpoint", tester.test_notifications_endpoint),
        ("Force Checkout Endpoint", tester.test_force_checkout_endpoint),
        ("Sessions have is_makeup Field", tester.test_sessions_have_makeup_field),
    ]
    
    passed_tests = []
    failed_tests = []
    
    for test_name, test_func in tests:
        try:
            if test_func():
                passed_tests.append(test_name)
            else:
                failed_tests.append(test_name)
        except Exception as e:
            print(f"❌ {test_name} - Exception: {str(e)}")
            failed_tests.append(test_name)
    
    # Print results
    print("\n" + "=" * 80)
    print("📊 FOCUSED TEST RESULTS")
    print("=" * 80)
    print(f"✅ Passed: {len(passed_tests)}/{len(tests)}")
    print(f"❌ Failed: {len(failed_tests)}/{len(tests)}")
    
    if passed_tests:
        print(f"\n✅ PASSED TESTS:")
        for test in passed_tests:
            print(f"   • {test}")
    
    if failed_tests:
        print(f"\n❌ FAILED TESTS:")
        for test in failed_tests:
            print(f"   • {test}")
    
    if tester.failed_tests:
        print(f"\n🔍 DETAILED FAILURES:")
        for failure in tester.failed_tests:
            print(f"   • {failure}")
    
    success_rate = (len(passed_tests) / len(tests)) * 100
    print(f"\n📈 Success Rate: {success_rate:.1f}%")
    
    return 0 if len(failed_tests) == 0 else 1

if __name__ == "__main__":
    sys.exit(main())