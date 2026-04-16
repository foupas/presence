import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import api from "../lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Users, CalendarCheck, ArrowsClockwise, BookOpen, QrCode, Clock, Broadcast } from "@phosphor-icons/react";

export default function DashboardPage() {
  const [stats, setStats] = useState(null);
  const [recentSessions, setRecentSessions] = useState([]);
  const [activeSessions, setActiveSessions] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [statsRes, sessionsRes, liveRes] = await Promise.all([
          api.get("/attendance/stats"),
          api.get("/sessions"),
          api.get("/live"),
        ]);
        setStats(statsRes.data);
        setRecentSessions(sessionsRes.data.slice(0, 8));
        setActiveSessions(liveRes.data);
      } catch (err) {
        console.error("Failed to load dashboard data", err);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
    const interval = setInterval(fetchData, 15000); // refresh every 15s
    return () => clearInterval(interval);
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
    { label: "ACTIVE NOW", value: stats?.active_now || 0, icon: Broadcast, color: "#00C566" },
    { label: "TODAY", value: stats?.today_sessions || 0, icon: CalendarCheck, color: "#09090B" },
    { label: "TOTAL HOURS", value: stats?.total_hours || 0, icon: Clock, color: "#002FA7" },
    { label: "SUBSTITUTIONS", value: stats?.total_substitutions || 0, icon: ArrowsClockwise, color: "#FFD600" },
    { label: "LESSONS", value: stats?.total_lessons || 0, icon: BookOpen, color: "#52525B" },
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
              Live check-in / check-out tracking
            </p>
          </div>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        {statCards.map((stat) => (
          <Card
            key={stat.label}
            data-testid={`stat-${stat.label.toLowerCase().replace(/\s/g, '-')}`}
            className="bg-white border border-zinc-200 rounded-sm hover:-translate-y-1 hover:shadow-lg hover:border-zinc-950 transition-all duration-200"
          >
            <CardContent className="p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] tracking-[0.2em] uppercase font-bold text-zinc-500">
                  {stat.label}
                </span>
                <stat.icon size={16} weight="bold" style={{ color: stat.color }} />
              </div>
              <p className="text-2xl font-bold tabular-nums text-[#09090B] font-['Work_Sans']">
                {stat.value}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Active Sessions + Quick Actions + Recent */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Currently Active */}
        <Card className="lg:col-span-2 bg-white border border-zinc-200 rounded-sm">
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-lg font-semibold font-['Work_Sans'] text-[#09090B]">
              <div className="w-2.5 h-2.5 bg-[#00C566] rounded-full animate-pulse" />
              Currently Checked In
            </CardTitle>
            <Link
              to="/live"
              target="_blank"
              data-testid="open-live-link"
              className="text-xs text-[#002FA7] hover:underline font-bold uppercase tracking-wider"
            >
              Open Live View
            </Link>
          </CardHeader>
          <CardContent>
            {activeSessions.length === 0 ? (
              <p className="text-zinc-500 text-sm py-6 text-center">No active sessions</p>
            ) : (
              <div className="space-y-2 max-h-[300px] overflow-y-auto">
                {activeSessions.map((s) => (
                  <div
                    key={s.session_id}
                    data-testid={`active-session-${s.instructor_id}`}
                    className={`flex items-center justify-between py-3 px-4 rounded-sm border ${
                      s.is_substitution ? "border-[#FFD600] bg-yellow-50" : "border-[#00C566] bg-green-50"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-8 h-8 rounded-sm flex items-center justify-center text-xs font-bold ${
                          s.is_substitution ? "bg-[#FFD600] text-[#09090B]" : "bg-[#00C566] text-white"
                        }`}
                      >
                        {s.instructor_name?.[0]}
                      </div>
                      <div>
                        <p className="text-sm font-medium text-[#09090B]">{s.instructor_name}</p>
                        <p className="text-xs text-zinc-500 truncate max-w-[200px]">{s.lesson_name}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold tabular-nums text-[#002FA7]">
                        {Math.floor(s.elapsed_minutes || 0)}m
                      </p>
                      <p className="text-xs text-zinc-400 tabular-nums">
                        {new Date(s.check_in_time).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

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
              <QrCode size={22} weight="bold" />
              <div>
                <p className="font-semibold text-sm">QR Scanner</p>
                <p className="text-xs text-white/70">Check-in / Check-out</p>
              </div>
            </Link>
            <Link
              to="/live"
              target="_blank"
              data-testid="quick-live-link"
              className="flex items-center gap-3 p-4 bg-[#09090B] text-white rounded-sm hover:bg-zinc-800 transition-colors duration-200"
            >
              <Broadcast size={22} weight="bold" />
              <div>
                <p className="font-semibold text-sm">Live Dashboard</p>
                <p className="text-xs text-white/60">Full-screen live view</p>
              </div>
            </Link>
            <Link
              to="/instructors"
              data-testid="quick-instructors-link"
              className="flex items-center gap-3 p-4 border border-zinc-200 rounded-sm hover:border-zinc-950 hover:shadow-md transition-all duration-200"
            >
              <Users size={22} weight="bold" className="text-[#002FA7]" />
              <div>
                <p className="font-semibold text-sm text-[#09090B]">Instructors</p>
                <p className="text-xs text-zinc-500">QR codes & profiles</p>
              </div>
            </Link>
          </CardContent>
        </Card>

        {/* Recent Sessions */}
        <Card className="bg-white border border-zinc-200 rounded-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg font-semibold font-['Work_Sans'] text-[#09090B]">
              Recent Sessions
            </CardTitle>
          </CardHeader>
          <CardContent>
            {recentSessions.length === 0 ? (
              <p className="text-zinc-500 text-sm py-6 text-center">No sessions yet</p>
            ) : (
              <div className="space-y-2 max-h-[300px] overflow-y-auto">
                {recentSessions.filter(s => s.status === "completed").slice(0, 6).map((s, idx) => (
                  <div
                    key={s.session_id || idx}
                    data-testid={`recent-session-${idx}`}
                    className="py-2 px-3 border-b border-zinc-100 last:border-0"
                  >
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-medium text-[#09090B]">{s.instructor_name}</p>
                      <span className="text-xs font-bold tabular-nums text-[#002FA7]">
                        {s.hours?.toFixed(1)}h
                      </span>
                    </div>
                    <p className="text-xs text-zinc-500 truncate">{s.lesson_name}</p>
                    <div className="flex items-center gap-2 mt-1">
                      <span
                        className={`inline-block px-1.5 py-0.5 text-[10px] font-bold rounded-sm ${
                          s.is_substitution
                            ? "bg-yellow-100 text-yellow-800"
                            : "bg-green-100 text-green-800"
                        }`}
                      >
                        {s.is_substitution ? "SUB" : "OK"}
                      </span>
                      <span className="text-xs text-zinc-400 tabular-nums">{s.date}</span>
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
