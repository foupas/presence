import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import api from "../lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Users, CalendarCheck, ArrowsClockwise, BookOpen, QrCode } from "@phosphor-icons/react";

export default function DashboardPage() {
  const [stats, setStats] = useState(null);
  const [recentAttendance, setRecentAttendance] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [statsRes, attendanceRes] = await Promise.all([
          api.get("/attendance/stats"),
          api.get("/attendance"),
        ]);
        setStats(statsRes.data);
        setRecentAttendance(attendanceRes.data.slice(0, 8));
      } catch (err) {
        console.error("Failed to load dashboard data", err);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="w-8 h-8 border-2 border-[#002FA7] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const statCards = [
    { label: "INSTRUCTORS", value: stats?.total_instructors || 0, icon: Users, color: "#002FA7" },
    { label: "LESSONS", value: stats?.total_lessons || 0, icon: BookOpen, color: "#09090B" },
    { label: "TODAY", value: stats?.today_attendance || 0, icon: CalendarCheck, color: "#00C566" },
    { label: "SUBSTITUTIONS", value: stats?.total_substitutions || 0, icon: ArrowsClockwise, color: "#FFD600" },
  ];

  return (
    <div className="space-y-8" data-testid="dashboard-page">
      {/* Banner */}
      <div
        className="relative h-40 rounded-sm overflow-hidden bg-cover bg-center"
        style={{
          backgroundImage: `url(https://static.prod-images.emergentagent.com/jobs/ed1be495-131b-45d7-8899-702c59084825/images/68ad0752195a3b5445ec1dc8bb6cb742fc3a696338c1acb859b192d78533b918.png)`,
        }}
      >
        <div className="absolute inset-0 bg-[#002FA7]/60 flex items-center px-8">
          <div>
            <h1 className="text-3xl font-bold text-white font-['Work_Sans'] tracking-tight">
              Attendance Dashboard
            </h1>
            <p className="text-white/80 text-sm mt-1">
              Monitor instructor attendance and substitutions
            </p>
          </div>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {statCards.map((stat) => (
          <Card
            key={stat.label}
            data-testid={`stat-${stat.label.toLowerCase()}`}
            className="bg-white border border-zinc-200 rounded-sm hover:-translate-y-1 hover:shadow-lg hover:border-zinc-950 transition-all duration-200"
          >
            <CardContent className="p-6">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs tracking-[0.2em] uppercase font-bold text-zinc-500">
                  {stat.label}
                </span>
                <stat.icon size={20} weight="bold" style={{ color: stat.color }} />
              </div>
              <p className="text-3xl font-bold tabular-nums text-[#09090B] font-['Work_Sans']">
                {stat.value}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Quick Actions + Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Quick Actions */}
        <Card className="bg-white border border-zinc-200 rounded-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg font-semibold font-['Work_Sans'] text-[#09090B]">
              Quick Actions
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Link
              to="/scan"
              target="_blank"
              data-testid="quick-scan-link"
              className="flex items-center gap-3 p-4 bg-[#002FA7] text-white rounded-sm hover:bg-[#002277] transition-colors duration-200"
            >
              <QrCode size={24} weight="bold" />
              <div>
                <p className="font-semibold text-sm">Open QR Scanner</p>
                <p className="text-xs text-white/70">Scan instructor QR codes</p>
              </div>
            </Link>
            <Link
              to="/instructors"
              data-testid="quick-instructors-link"
              className="flex items-center gap-3 p-4 border border-zinc-200 rounded-sm hover:border-zinc-950 hover:shadow-md transition-all duration-200"
            >
              <Users size={24} weight="bold" className="text-[#002FA7]" />
              <div>
                <p className="font-semibold text-sm text-[#09090B]">View Instructors</p>
                <p className="text-xs text-zinc-500">Manage QR codes & profiles</p>
              </div>
            </Link>
            <Link
              to="/import"
              data-testid="quick-import-link"
              className="flex items-center gap-3 p-4 border border-zinc-200 rounded-sm hover:border-zinc-950 hover:shadow-md transition-all duration-200"
            >
              <BookOpen size={24} weight="bold" className="text-[#09090B]" />
              <div>
                <p className="font-semibold text-sm text-[#09090B]">Import / Export Excel</p>
                <p className="text-xs text-zinc-500">Upload or download data</p>
              </div>
            </Link>
          </CardContent>
        </Card>

        {/* Recent Attendance */}
        <Card className="lg:col-span-2 bg-white border border-zinc-200 rounded-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg font-semibold font-['Work_Sans'] text-[#09090B]">
              Recent Activity
            </CardTitle>
          </CardHeader>
          <CardContent>
            {recentAttendance.length === 0 ? (
              <p className="text-zinc-500 text-sm py-8 text-center">No attendance records yet</p>
            ) : (
              <div className="space-y-2">
                {recentAttendance.map((record, idx) => (
                  <div
                    key={record.record_id || idx}
                    data-testid={`recent-record-${idx}`}
                    className="flex items-center justify-between py-3 px-4 border-b border-zinc-100 last:border-0"
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-2.5 h-2.5 rounded-full ${
                          record.type === "substitution" ? "bg-[#FFD600]" : "bg-[#00C566]"
                        }`}
                      />
                      <div>
                        <p className="text-sm font-medium text-[#09090B]">
                          {record.instructor_name}
                        </p>
                        <p className="text-xs text-zinc-500 truncate max-w-[280px]">
                          {record.lesson_name}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <span
                        className={`inline-block px-2 py-0.5 text-xs font-bold rounded-sm ${
                          record.type === "substitution"
                            ? "bg-yellow-100 text-yellow-800"
                            : "bg-green-100 text-green-800"
                        }`}
                      >
                        {record.type === "substitution" ? "SUBSTITUTE" : "PRESENT"}
                      </span>
                      <p className="text-xs text-zinc-400 mt-1 tabular-nums">{record.date}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
