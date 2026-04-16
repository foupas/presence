import { useState, useEffect, useRef, useCallback } from "react";
import api, { formatApiError } from "../lib/api";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { QrCode, Camera, CheckCircle, WarningCircle, ArrowsClockwise } from "@phosphor-icons/react";

export default function ScannerPage() {
  const [scanResult, setScanResult] = useState(null);
  const [instructor, setInstructor] = useState(null);
  const [lessons, setLessons] = useState([]);
  const [selectedLesson, setSelectedLesson] = useState("");
  const [mode, setMode] = useState("idle"); // idle, scanning, scanned, select_lesson, substitution, success, error
  const [message, setMessage] = useState("");
  const [isSubstitution, setIsSubstitution] = useState(false);
  const [allLessons, setAllLessons] = useState([]);
  const [hours, setHours] = useState(1);
  const scannerRef = useRef(null);
  const scannerInstanceRef = useRef(null);

  const stopScanner = useCallback(async () => {
    if (scannerInstanceRef.current) {
      try {
        await scannerInstanceRef.current.stop();
        scannerInstanceRef.current.clear();
      } catch {}
      scannerInstanceRef.current = null;
    }
  }, []);

  const startScanner = useCallback(async () => {
    await stopScanner();
    setMode("scanning");
    setScanResult(null);
    setInstructor(null);
    setLessons([]);
    setSelectedLesson("");
    setMessage("");
    setIsSubstitution(false);

    try {
      const { Html5Qrcode } = await import("html5-qrcode");
      const scanner = new Html5Qrcode("qr-reader");
      scannerInstanceRef.current = scanner;

      await scanner.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 250, height: 250 } },
        async (decodedText) => {
          await stopScanner();
          setScanResult(decodedText);
          handleScan(decodedText);
        },
        () => {}
      );
    } catch (err) {
      setMode("error");
      setMessage("Could not access camera. Please allow camera permissions.");
    }
  }, [stopScanner]);

  useEffect(() => {
    return () => {
      stopScanner();
    };
  }, [stopScanner]);

  const handleScan = async (instructorId) => {
    try {
      const { data } = await api.post("/attendance/scan", { instructor_id: instructorId });
      if (data.status === "select_lesson") {
        setInstructor(data.instructor);
        setLessons(data.lessons || []);
        setMode("select_lesson");
        // Also load all lessons for substitution
        const lessonsRes = await api.get("/lessons");
        setAllLessons(lessonsRes.data);
      } else if (data.status === "success") {
        setInstructor(data.instructor);
        setMode("success");
        setMessage("Attendance recorded successfully!");
      } else if (data.status === "duplicate") {
        setInstructor(data.instructor);
        setMode("error");
        setMessage("Attendance already recorded for today.");
      }
    } catch (err) {
      setMode("error");
      setMessage(formatApiError(err));
    }
  };

  const recordAttendance = async () => {
    if (!selectedLesson) return;
    try {
      const { data } = await api.post("/attendance/scan", {
        instructor_id: scanResult,
        lesson_id: selectedLesson,
      });
      if (data.status === "success") {
        setMode("success");
        setMessage("Attendance recorded successfully!");
      } else if (data.status === "duplicate") {
        setMode("error");
        setMessage("Attendance already recorded for this lesson today.");
      }
    } catch (err) {
      setMode("error");
      setMessage(formatApiError(err));
    }
  };

  const recordSubstitution = async () => {
    if (!selectedLesson) return;
    try {
      await api.post("/attendance/substitute", {
        substitute_instructor_id: scanResult,
        original_lesson_id: selectedLesson,
        hours: hours,
      });
      setMode("success");
      setMessage("Substitution recorded successfully!");
    } catch (err) {
      setMode("error");
      setMessage(formatApiError(err));
    }
  };

  // Manual ID input for testing
  const [manualId, setManualId] = useState("");
  const handleManualScan = () => {
    if (manualId.trim()) {
      setScanResult(manualId.trim());
      handleScan(manualId.trim());
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F4F5] p-4 md:p-8" data-testid="scanner-page">
      <div className="max-w-2xl mx-auto space-y-6">
        {/* Header */}
        <div className="text-center">
          <div className="inline-flex items-center gap-2 bg-[#002FA7] text-white px-5 py-2 rounded-sm mb-4">
            <QrCode size={24} weight="bold" />
            <span className="font-semibold font-['Work_Sans']">QR Scanner</span>
          </div>
          <h1 className="text-2xl font-bold font-['Work_Sans'] text-[#09090B]">
            Scan Attendance
          </h1>
          <p className="text-zinc-500 text-sm mt-1">
            Scan an instructor's QR code to record attendance
          </p>
        </div>

        {/* Scanner */}
        {(mode === "idle" || mode === "scanning") && (
          <Card className="bg-white border border-zinc-200 rounded-sm overflow-hidden">
            <CardContent className="p-0">
              <div
                id="qr-reader"
                ref={scannerRef}
                className="w-full"
                style={{ minHeight: mode === "scanning" ? "300px" : "0" }}
                data-testid="qr-reader"
              />
              {mode === "idle" && (
                <div className="p-8 text-center">
                  <Camera size={48} weight="bold" className="mx-auto text-zinc-300 mb-4" />
                  <Button
                    onClick={startScanner}
                    data-testid="start-scanner-btn"
                    className="bg-[#002FA7] hover:bg-[#002277] text-white rounded-sm"
                  >
                    Start Camera
                  </Button>

                  {/* Manual input */}
                  <div className="mt-6 pt-6 border-t border-zinc-100">
                    <p className="text-xs text-zinc-400 mb-3 uppercase tracking-wider font-bold">Or enter ID manually</p>
                    <div className="flex gap-2 max-w-xs mx-auto">
                      <input
                        type="text"
                        value={manualId}
                        onChange={(e) => setManualId(e.target.value)}
                        placeholder="e.g. TRK001"
                        data-testid="manual-id-input"
                        className="flex-1 px-3 py-2 border border-zinc-300 rounded-sm text-sm focus:ring-2 focus:ring-[#002FA7] focus:border-transparent outline-none"
                      />
                      <Button
                        onClick={handleManualScan}
                        data-testid="manual-scan-btn"
                        className="bg-[#09090B] hover:bg-zinc-800 text-white rounded-sm text-sm"
                      >
                        Scan
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Select Lesson */}
        {mode === "select_lesson" && instructor && (
          <Card className="bg-white border border-zinc-200 rounded-sm animate-fade-in">
            <CardHeader>
              <CardTitle className="flex items-center gap-3 font-['Work_Sans']">
                <div className="w-10 h-10 bg-[#002FA7] rounded-sm flex items-center justify-center text-white font-bold text-sm">
                  {instructor.display_name?.[0]}
                </div>
                <div>
                  <p className="text-lg font-semibold text-[#09090B]">{instructor.display_name}</p>
                  <p className="text-xs text-zinc-500 tabular-nums">{instructor.instructor_id}</p>
                </div>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex gap-2 mb-4">
                <Button
                  variant={!isSubstitution ? "default" : "outline"}
                  onClick={() => { setIsSubstitution(false); setSelectedLesson(""); }}
                  data-testid="regular-attendance-btn"
                  className={`rounded-sm text-sm ${!isSubstitution ? "bg-[#002FA7] text-white" : ""}`}
                >
                  Regular Attendance
                </Button>
                <Button
                  variant={isSubstitution ? "default" : "outline"}
                  onClick={() => { setIsSubstitution(true); setSelectedLesson(""); }}
                  data-testid="substitution-btn"
                  className={`rounded-sm text-sm ${isSubstitution ? "bg-[#FFD600] text-[#09090B] hover:bg-yellow-500" : ""}`}
                >
                  <ArrowsClockwise size={16} weight="bold" className="mr-1" />
                  Substitution
                </Button>
              </div>

              {!isSubstitution ? (
                <>
                  <p className="text-xs tracking-[0.15em] uppercase font-bold text-zinc-500">
                    Select your lesson
                  </p>
                  <Select value={selectedLesson} onValueChange={setSelectedLesson}>
                    <SelectTrigger data-testid="lesson-select" className="rounded-sm border-zinc-300">
                      <SelectValue placeholder="Choose a lesson..." />
                    </SelectTrigger>
                    <SelectContent>
                      {lessons.map((lesson) => (
                        <SelectItem key={lesson.lesson_uid} value={lesson.lesson_uid}>
                          {lesson.lesson_name} ({lesson.tab_name})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    onClick={recordAttendance}
                    disabled={!selectedLesson}
                    data-testid="record-attendance-btn"
                    className="w-full bg-[#00C566] hover:bg-green-600 text-white rounded-sm h-11 font-semibold"
                  >
                    Record Attendance
                  </Button>
                </>
              ) : (
                <>
                  <p className="text-xs tracking-[0.15em] uppercase font-bold text-zinc-500">
                    Select the lesson you are substituting
                  </p>
                  <Select value={selectedLesson} onValueChange={setSelectedLesson}>
                    <SelectTrigger data-testid="substitution-lesson-select" className="rounded-sm border-zinc-300">
                      <SelectValue placeholder="Choose a lesson to substitute..." />
                    </SelectTrigger>
                    <SelectContent>
                      {allLessons.map((lesson) => (
                        <SelectItem key={lesson.lesson_uid} value={lesson.lesson_uid}>
                          {lesson.lesson_name} - {lesson.scheduled_display_name} ({lesson.tab_name})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <div>
                    <p className="text-xs tracking-[0.15em] uppercase font-bold text-zinc-500 mb-2">Hours</p>
                    <input
                      type="number"
                      min="0.5"
                      step="0.5"
                      value={hours}
                      onChange={(e) => setHours(parseFloat(e.target.value) || 1)}
                      data-testid="hours-input"
                      className="w-24 px-3 py-2 border border-zinc-300 rounded-sm text-sm tabular-nums focus:ring-2 focus:ring-[#002FA7] focus:border-transparent outline-none"
                    />
                  </div>
                  <Button
                    onClick={recordSubstitution}
                    disabled={!selectedLesson}
                    data-testid="record-substitution-btn"
                    className="w-full bg-[#FFD600] hover:bg-yellow-500 text-[#09090B] rounded-sm h-11 font-semibold"
                  >
                    Record Substitution
                  </Button>
                </>
              )}
            </CardContent>
          </Card>
        )}

        {/* Success */}
        {mode === "success" && (
          <Card className="bg-white border-2 border-[#00C566] rounded-sm animate-fade-in">
            <CardContent className="p-8 text-center">
              <CheckCircle size={56} weight="bold" className="mx-auto text-[#00C566] mb-4" />
              <p className="text-lg font-semibold text-[#09090B] font-['Work_Sans']">{message}</p>
              {instructor && (
                <p className="text-sm text-zinc-500 mt-2">{instructor.display_name}</p>
              )}
              <Button
                onClick={() => { setMode("idle"); setScanResult(null); setManualId(""); }}
                data-testid="scan-again-btn"
                className="mt-6 bg-[#002FA7] hover:bg-[#002277] text-white rounded-sm"
              >
                Scan Another
              </Button>
            </CardContent>
          </Card>
        )}

        {/* Error */}
        {mode === "error" && (
          <Card className="bg-white border-2 border-[#FF3333] rounded-sm animate-fade-in">
            <CardContent className="p-8 text-center">
              <WarningCircle size={56} weight="bold" className="mx-auto text-[#FF3333] mb-4" />
              <p className="text-lg font-semibold text-[#09090B] font-['Work_Sans']">{message}</p>
              <Button
                onClick={() => { setMode("idle"); setScanResult(null); setManualId(""); }}
                data-testid="try-again-btn"
                className="mt-6 bg-[#002FA7] hover:bg-[#002277] text-white rounded-sm"
              >
                Try Again
              </Button>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
