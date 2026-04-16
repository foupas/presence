import { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import api from "../lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { ArrowLeft, QrCode, BookOpen, CalendarCheck } from "@phosphor-icons/react";

export default function InstructorDetailPage() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [qrCode, setQrCode] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [instrRes, qrRes] = await Promise.all([
          api.get(`/instructors/${id}`),
          api.get(`/instructors/${id}/qrcode`),
        ]);
        setData(instrRes.data);
        setQrCode(qrRes.data);
      } catch (err) {
        console.error("Failed to load instructor", err);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [id]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="w-8 h-8 border-2 border-[#002FA7] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!data) {
    return <p className="text-center py-20 text-zinc-500">Instructor not found</p>;
  }

  const downloadQR = () => {
    if (!qrCode?.qr_code) return;
    const link = document.createElement("a");
    link.download = `QR_${data.instructor_id}_${data.display_name}.png`;
    link.href = qrCode.qr_code;
    link.click();
  };

  const printQR = () => {
    if (!qrCode?.qr_code) return;
    const win = window.open("", "_blank");
    win.document.write(`
      <html><body style="text-align:center;font-family:sans-serif;padding:40px">
        <h2>${data.display_name}</h2>
        <p style="color:#666">${data.instructor_id}</p>
        <img src="${qrCode.qr_code}" style="width:300px;height:300px" />
      </body></html>
    `);
    win.document.close();
    win.print();
  };

  return (
    <div className="space-y-6" data-testid="instructor-detail-page">
      <Link to="/instructors" className="inline-flex items-center gap-2 text-sm text-zinc-600 hover:text-[#002FA7] transition-colors" data-testid="back-to-instructors">
        <ArrowLeft size={16} weight="bold" />
        Back to Instructors
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Profile + QR */}
        <Card className="bg-white border border-zinc-200 rounded-sm">
          <CardContent className="p-6 text-center">
            <h2 className="text-2xl font-bold font-['Work_Sans'] text-[#09090B] mb-1">{data.display_name}</h2>
            <p className="text-sm text-zinc-500 tabular-nums mb-6">{data.instructor_id}</p>

            {qrCode?.qr_code && (
              <div className="inline-block p-4 bg-white border-2 border-zinc-200 rounded-sm mb-4">
                <img
                  src={qrCode.qr_code}
                  alt={`QR Code for ${data.display_name}`}
                  className="w-48 h-48"
                  data-testid="instructor-qr-code"
                />
              </div>
            )}

            <div className="flex gap-2 justify-center mt-4">
              <Button
                onClick={downloadQR}
                data-testid="download-qr-btn"
                className="bg-[#002FA7] hover:bg-[#002277] text-white rounded-sm text-sm"
              >
                Download
              </Button>
              <Button
                onClick={printQR}
                variant="outline"
                data-testid="print-qr-btn"
                className="rounded-sm text-sm border-zinc-300 hover:border-zinc-950"
              >
                Print
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Assignments */}
        <Card className="lg:col-span-2 bg-white border border-zinc-200 rounded-sm">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-lg font-semibold font-['Work_Sans'] text-[#09090B]">
              <BookOpen size={20} weight="bold" className="text-[#002FA7]" />
              Assigned Lessons
            </CardTitle>
          </CardHeader>
          <CardContent>
            {data.lessons && data.lessons.length > 0 ? (
              <div className="space-y-2">
                {data.lessons.map((lesson, idx) => (
                  <div
                    key={idx}
                    data-testid={`lesson-item-${idx}`}
                    className="flex items-center justify-between py-3 px-4 border border-zinc-100 rounded-sm hover:bg-zinc-50 transition-colors"
                  >
                    <div>
                      <p className="text-sm font-medium text-[#09090B]">{lesson.lesson_name}</p>
                      <p className="text-xs text-zinc-500">{lesson.tab_name}</p>
                    </div>
                    <span className={`inline-block px-2 py-0.5 text-xs font-bold rounded-sm ${lesson.active ? "bg-green-100 text-green-800" : "bg-zinc-100 text-zinc-600"}`}>
                      {lesson.active ? "ACTIVE" : "INACTIVE"}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-zinc-500 text-sm py-4 text-center">No lessons assigned</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Attendance History */}
      <Card className="bg-white border border-zinc-200 rounded-sm">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-lg font-semibold font-['Work_Sans'] text-[#09090B]">
            <CalendarCheck size={20} weight="bold" className="text-[#00C566]" />
            Attendance History
          </CardTitle>
        </CardHeader>
        <CardContent>
          {data.attendance && data.attendance.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm" data-testid="attendance-history-table">
                <thead>
                  <tr className="border-b border-zinc-200">
                    <th className="text-left py-3 px-4 text-xs tracking-[0.15em] uppercase font-bold text-zinc-500">Date</th>
                    <th className="text-left py-3 px-4 text-xs tracking-[0.15em] uppercase font-bold text-zinc-500">Lesson</th>
                    <th className="text-left py-3 px-4 text-xs tracking-[0.15em] uppercase font-bold text-zinc-500">Type</th>
                    <th className="text-left py-3 px-4 text-xs tracking-[0.15em] uppercase font-bold text-zinc-500">Time</th>
                  </tr>
                </thead>
                <tbody>
                  {data.attendance.map((rec, idx) => (
                    <tr key={idx} className="border-b border-zinc-100 last:border-0">
                      <td className="py-3 px-4 tabular-nums font-medium">{rec.date}</td>
                      <td className="py-3 px-4 text-zinc-700 truncate max-w-[300px]">{rec.lesson_name}</td>
                      <td className="py-3 px-4">
                        <span className={`inline-block px-2 py-0.5 text-xs font-bold rounded-sm ${rec.type === "substitution" ? "bg-yellow-100 text-yellow-800" : "bg-green-100 text-green-800"}`}>
                          {rec.type === "substitution" ? "SUBSTITUTE" : "PRESENT"}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-zinc-500 tabular-nums text-xs">
                        {rec.scanned_at ? new Date(rec.scanned_at).toLocaleTimeString() : "-"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-zinc-500 text-sm py-4 text-center">No attendance records yet</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
