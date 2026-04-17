import { useState, useEffect, useRef, useCallback } from "react";
import api, { formatApiError } from "../lib/api";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { QrCode, Camera, CheckCircle, WarningCircle, ArrowsClockwise, SignIn, SignOut, Clock } from "@phosphor-icons/react";

export default function ScannerPage() {
  const [mode, setMode] = useState("idle"); // idle, scanning, checkin_select, checkout_confirm, success, error
  const [instructor, setInstructor] = useState(null);
  const [myLessons, setMyLessons] = useState([]);
  const [activeSession, setActiveSession] = useState(null);
  const [selectedLesson, setSelectedLesson] = useState("");
  const [isMakeup, setIsMakeup] = useState(false);
  const [message, setMessage] = useState("");
  const [resultData, setResultData] = useState(null);
  const [scanResult, setScanResult] = useState("");
  const scannerInstanceRef = useRef(null);
  const currentInstructorId = useRef("");

  const [manualId, setManualId] = useState("");

  const stopScanner = useCallback(async () => {
    if (scannerInstanceRef.current) {
      try {
        await scannerInstanceRef.current.stop();
        scannerInstanceRef.current.clear();
      } catch {}
      scannerInstanceRef.current = null;
    }
  }, []);

  const handleScanResult = useCallback(async (instructorId) => {
    setScanResult(instructorId);
    currentInstructorId.current = instructorId;
    try {
      const { data } = await api.post("/scan", { instructor_id: instructorId });
      setInstructor(data.instructor);

      if (data.action === "checkout") {
        setActiveSession(data.active_session);
        setMode("checkout_confirm");
      } else {
        setMyLessons(data.my_lessons || []);
        setMode("checkin_select");
      }
    } catch (err) {
      setMode("error");
      setMessage(formatApiError(err));
    }
  }, []);

  const startScanner = useCallback(async () => {
    await stopScanner();
    setMode("scanning");
    resetState();

    try {
      const { Html5Qrcode } = await import("html5-qrcode");
      const scanner = new Html5Qrcode("qr-reader");
      scannerInstanceRef.current = scanner;

      await scanner.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 250, height: 250 } },
        async (decodedText) => {
          await stopScanner();
          handleScanResult(decodedText);
        },
        () => {}
      );
    } catch {
      setMode("error");
      setMessage("Cannot access camera. Please allow permissions or use manual input.");
    }
  }, [stopScanner, handleScanResult]);

  useEffect(() => {
    return () => { stopScanner(); };
  }, [stopScanner]);

  const resetState = () => {
    setInstructor(null);
    setMyLessons([]);
    setActiveSession(null);
    setSelectedLesson("");
    setIsMakeup(false);
    setMessage("");
    setResultData(null);
    setScanResult("");
    currentInstructorId.current = "";
  };

  const handleManualScan = () => {
    if (manualId.trim()) {
      handleScanResult(manualId.trim());
    }
  };

  const handleCheckIn = async () => {
    if (!selectedLesson) return;
    const iid = currentInstructorId.current || scanResult;
    try {
      const { data } = await api.post("/checkin", {
        instructor_id: iid,
        lesson_uid: selectedLesson,
        is_makeup: isMakeup,
      });
      setMode("success");
      setMessage(data.message);
      setResultData({ type: "checkin", ...data.session });
    } catch (err) {
      setMode("error");
      setMessage(formatApiError(err));
    }
  };

  const handleCheckOut = async () => {
    const session = activeSession;
    if (!session) {
      console.error("No active session for checkout");
      setMode("error");
      setMessage("No active session found. Please scan again.");
      return;
    }
    const iid = currentInstructorId.current || scanResult;
    if (!iid) {
      console.error("No instructor ID for checkout");
      setMode("error");
      setMessage("Missing instructor ID. Please scan again.");
      return;
    }
    try {
      const { data } = await api.post("/checkout", {
        instructor_id: iid,
        session_id: session.session_id,
      });
      setMode("success");
      setMessage(data.message);
      setResultData({
        type: "checkout",
        hours: data.hours,
        excel_updated: data.excel_updated,
        ...data,
      });
    } catch (err) {
      setMode("error");
      setMessage(formatApiError(err));
    }
  };

  const resetAll = () => {
    setMode("idle");
    resetState();
    setManualId("");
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
            Check-in / Check-out
          </h1>
          <p className="text-zinc-500 text-sm mt-1">
            Scan your QR code to check in when arriving and check out when leaving
          </p>
        </div>

        {/* Scanner - Idle/Scanning */}
        {(mode === "idle" || mode === "scanning") && (
          <Card className="bg-white border border-zinc-200 rounded-sm overflow-hidden">
            <CardContent className="p-0">
              <div
                id="qr-reader"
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

                  <div className="mt-6 pt-6 border-t border-zinc-100">
                    <p className="text-xs text-zinc-400 mb-3 uppercase tracking-wider font-bold">Or enter ID manually</p>
                    <div className="flex gap-2 max-w-xs mx-auto">
                      <input
                        type="text"
                        value={manualId}
                        onChange={(e) => setManualId(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && handleManualScan()}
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

        {/* Check-in: Select Lesson */}
        {mode === "checkin_select" && instructor && (
          <Card className="bg-white border-2 border-[#002FA7] rounded-sm animate-fade-in">
            <CardHeader>
              <CardTitle className="flex items-center gap-3 font-['Work_Sans']">
                <div className="w-12 h-12 bg-[#002FA7] rounded-sm flex items-center justify-center">
                  <SignIn size={24} weight="bold" className="text-white" />
                </div>
                <div>
                  <p className="text-xl font-bold text-[#09090B]">{instructor.display_name}</p>
                  <p className="text-xs text-zinc-500 tabular-nums">{instructor.instructor_id} - CHECK IN</p>
                </div>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Mode toggle */}
              <div className="flex gap-2">
                <Button
                  variant={!isMakeup ? "default" : "outline"}
                  onClick={() => { setIsMakeup(false); setSelectedLesson(""); }}
                  data-testid="regular-mode-btn"
                  className={`rounded-sm text-sm flex-1 ${!isMakeup ? "bg-[#002FA7] text-white" : ""}`}
                >
                  <SignIn size={16} weight="bold" className="mr-1" />
                  Regular
                </Button>
                <Button
                  variant={isMakeup ? "default" : "outline"}
                  onClick={() => { setIsMakeup(true); setSelectedLesson(""); }}
                  data-testid="makeup-mode-btn"
                  className={`rounded-sm text-sm flex-1 ${isMakeup ? "bg-[#FFD600] text-[#09090B] hover:bg-yellow-500" : ""}`}
                >
                  <ArrowsClockwise size={16} weight="bold" className="mr-1" />
                  Makeup
                </Button>
              </div>

              {/* Lesson selector - always shows instructor's OWN lessons */}
              <div>
                <p className="text-xs tracking-[0.15em] uppercase font-bold text-zinc-500 mb-2">
                  {isMakeup ? "Select your lesson to make up" : "Select your lesson"}
                </p>
                <Select value={selectedLesson} onValueChange={setSelectedLesson}>
                  <SelectTrigger data-testid="lesson-select" className="rounded-sm border-zinc-300 h-11">
                    <SelectValue placeholder="Choose a lesson..." />
                  </SelectTrigger>
                  <SelectContent>
                    {myLessons.map((lesson) => (
                      <SelectItem key={lesson.lesson_uid} value={lesson.lesson_uid}>
                        <span className="font-medium">{lesson.lesson_name}</span>
                        <span className="text-zinc-400 ml-2">({lesson.tab_name})</span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <Button
                onClick={handleCheckIn}
                disabled={!selectedLesson}
                data-testid="checkin-btn"
                className={`w-full rounded-sm h-12 font-bold text-base ${
                  isMakeup
                    ? "bg-[#FFD600] hover:bg-yellow-500 text-[#09090B]"
                    : "bg-[#00C566] hover:bg-green-600 text-white"
                }`}
              >
                <SignIn size={20} weight="bold" className="mr-2" />
                {isMakeup ? "Check In (Makeup)" : "Check In"}
              </Button>

              <Button variant="ghost" onClick={resetAll} className="w-full text-zinc-500 text-sm">
                Cancel
              </Button>
            </CardContent>
          </Card>
        )}

        {/* Check-out Confirm */}
        {mode === "checkout_confirm" && instructor && activeSession && (
          <Card className="bg-white border-2 border-[#FF3333] rounded-sm animate-fade-in">
            <CardHeader>
              <CardTitle className="flex items-center gap-3 font-['Work_Sans']">
                <div className="w-12 h-12 bg-[#FF3333] rounded-sm flex items-center justify-center">
                  <SignOut size={24} weight="bold" className="text-white" />
                </div>
                <div>
                  <p className="text-xl font-bold text-[#09090B]">{instructor.display_name}</p>
                  <p className="text-xs text-zinc-500 tabular-nums">{instructor.instructor_id} - CHECK OUT</p>
                </div>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="bg-zinc-50 border border-zinc-200 rounded-sm p-4 space-y-2">
                <div className="flex justify-between">
                  <span className="text-xs tracking-[0.15em] uppercase font-bold text-zinc-500">Lesson</span>
                  <span className="text-sm font-medium text-[#09090B]">{activeSession.lesson_name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-xs tracking-[0.15em] uppercase font-bold text-zinc-500">Specialization</span>
                  <span className="text-sm text-zinc-600">{activeSession.tab_name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-xs tracking-[0.15em] uppercase font-bold text-zinc-500">Scheduled Hours</span>
                  <span className="text-sm font-bold text-[#002FA7] tabular-nums">
                    {activeSession.scheduled_hours || "?"} {(activeSession.scheduled_hours || 0) === 1 ? "hour" : "hours"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-xs tracking-[0.15em] uppercase font-bold text-zinc-500">Check-in Time</span>
                  <span className="text-sm font-medium tabular-nums text-[#09090B]">
                    {new Date(activeSession.check_in_time).toLocaleTimeString()}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-xs tracking-[0.15em] uppercase font-bold text-zinc-500">Elapsed</span>
                  <span className="text-sm text-zinc-500 tabular-nums">
                    <ElapsedTime checkInTime={activeSession.check_in_time} />
                  </span>
                </div>
                {activeSession.is_makeup && (
                  <div className="flex justify-between">
                    <span className="text-xs tracking-[0.15em] uppercase font-bold text-yellow-600">Type</span>
                    <span className="text-sm font-medium text-yellow-700">Makeup Session</span>
                  </div>
                )}
              </div>

              <Button
                type="button"
                onClick={handleCheckOut}
                data-testid="checkout-btn"
                className="w-full bg-[#FF3333] hover:bg-red-600 text-white rounded-sm h-12 font-bold text-base"
              >
                <SignOut size={20} weight="bold" className="mr-2" />
                Check Out Now
              </Button>

              <Button variant="ghost" onClick={resetAll} className="w-full text-zinc-500 text-sm">
                Cancel
              </Button>
            </CardContent>
          </Card>
        )}

        {/* Success */}
        {mode === "success" && (
          <Card className="bg-white border-2 border-[#00C566] rounded-sm animate-fade-in">
            <CardContent className="p-8 text-center">
              <CheckCircle size={64} weight="bold" className="mx-auto text-[#00C566] mb-4" />
              <p className="text-xl font-bold text-[#09090B] font-['Work_Sans']">{message}</p>
              
              {resultData?.type === "checkout" && (
                <div className="mt-4 space-y-2">
                  <div className="inline-flex items-center gap-2 bg-zinc-100 px-4 py-2 rounded-sm">
                    <Clock size={18} weight="bold" className="text-[#002FA7]" />
                    <span className="text-lg font-bold tabular-nums text-[#09090B]">
                      {resultData.hours} {resultData.hours === 1 ? "hour" : "hours"}
                    </span>
                  </div>
                  {resultData.excel_updated && (
                    <p className="text-xs text-[#00C566] font-bold uppercase tracking-wider">
                      Excel file updated
                    </p>
                  )}
                </div>
              )}

              {resultData?.type === "checkin" && (
                <div className="mt-4">
                  <p className="text-sm text-zinc-600">
                    {resultData.lesson_name} - {resultData.tab_name}
                  </p>
                  {resultData.is_makeup && (
                    <span className="inline-block mt-2 px-3 py-1 bg-yellow-100 text-yellow-800 text-xs font-bold rounded-sm">
                      MAKEUP
                    </span>
                  )}
                </div>
              )}

              <Button
                onClick={resetAll}
                data-testid="scan-again-btn"
                className="mt-6 bg-[#002FA7] hover:bg-[#002277] text-white rounded-sm px-8"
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
                onClick={resetAll}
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

// Live elapsed time component
function ElapsedTime({ checkInTime }) {
  const [elapsed, setElapsed] = useState("");

  useEffect(() => {
    const update = () => {
      const start = new Date(checkInTime);
      const now = new Date();
      const diff = Math.floor((now - start) / 1000);
      const h = Math.floor(diff / 3600);
      const m = Math.floor((diff % 3600) / 60);
      const s = diff % 60;
      setElapsed(`${h}h ${m.toString().padStart(2, "0")}m ${s.toString().padStart(2, "0")}s`);
    };
    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, [checkInTime]);

  return <>{elapsed}</>;
}
