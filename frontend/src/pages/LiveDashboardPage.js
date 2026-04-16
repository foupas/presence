import { useState, useEffect } from "react";
import api from "../lib/api";
import { Card, CardContent } from "../components/ui/card";
import { QrCode, Clock, SignIn, ArrowsClockwise, User } from "@phosphor-icons/react";

export default function LiveDashboardPage() {
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [lastRefresh, setLastRefresh] = useState(new Date());

  useEffect(() => {
    const fetchLive = async () => {
      try {
        const { data } = await api.get("/live");
        setSessions(data);
        setLastRefresh(new Date());
      } catch (err) {
        console.error("Failed to load live data", err);
      } finally {
        setLoading(false);
      }
    };

    fetchLive();
    const interval = setInterval(fetchLive, 10000); // refresh every 10 seconds
    return () => clearInterval(interval);
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#09090B] flex flex-col items-center justify-center gap-4">
        <div className="w-10 h-10 border-2 border-[#002FA7] border-t-transparent rounded-full animate-spin" />
        <p className="text-zinc-500 text-sm">Loading live data...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#09090B] text-white p-6" data-testid="live-dashboard">
      {/* Header */}
      <div className="max-w-[1400px] mx-auto">
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-4">
            <div className="w-10 h-10 bg-[#002FA7] rounded-sm flex items-center justify-center">
              <QrCode size={22} weight="bold" className="text-white" />
            </div>
            <div>
              <h1 className="text-3xl font-bold font-['Work_Sans'] tracking-tight">
                Live Attendance
              </h1>
              <p className="text-zinc-500 text-sm">
                Currently checked-in instructors
              </p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 bg-zinc-900 border border-zinc-800 px-4 py-2 rounded-sm">
              <div className="w-2.5 h-2.5 bg-[#00C566] rounded-full animate-pulse" />
              <span className="text-2xl font-bold tabular-nums text-white font-['Work_Sans']">
                {sessions.length}
              </span>
              <span className="text-xs text-zinc-500 uppercase tracking-wider font-bold">Active</span>
            </div>
            <div className="text-xs text-zinc-600 tabular-nums" data-testid="last-refresh">
              Updated: {lastRefresh.toLocaleTimeString()}
            </div>
          </div>
        </div>

        {/* Grid of active sessions */}
        {sessions.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-32">
            <User size={64} weight="bold" className="text-zinc-800 mb-4" />
            <p className="text-zinc-600 text-lg font-['Work_Sans']">No one is currently checked in</p>
            <p className="text-zinc-700 text-sm mt-1">Sessions will appear here in real-time</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {sessions.map((session) => (
              <Card
                key={session.session_id}
                data-testid={`live-session-${session.instructor_id}`}
                className={`rounded-sm border-2 transition-all duration-200 ${
                  session.is_substitution
                    ? "bg-zinc-900 border-[#FFD600]"
                    : "bg-zinc-900 border-[#00C566]"
                }`}
              >
                <CardContent className="p-5">
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-10 h-10 rounded-sm flex items-center justify-center font-bold text-sm ${
                          session.is_substitution
                            ? "bg-[#FFD600] text-[#09090B]"
                            : "bg-[#00C566] text-white"
                        }`}
                      >
                        {session.instructor_name?.[0]}
                      </div>
                      <div>
                        <p className="font-bold text-white text-sm">{session.instructor_name}</p>
                        <p className="text-xs text-zinc-500 tabular-nums">{session.instructor_id}</p>
                      </div>
                    </div>
                    {session.is_substitution ? (
                      <ArrowsClockwise size={18} weight="bold" className="text-[#FFD600]" />
                    ) : (
                      <SignIn size={18} weight="bold" className="text-[#00C566]" />
                    )}
                  </div>

                  <div className="space-y-2 mb-3">
                    <p className="text-sm text-zinc-300 truncate">{session.lesson_name}</p>
                    <p className="text-xs text-zinc-600">{session.tab_name}</p>
                    {session.is_substitution && (
                      <div className="inline-block px-2 py-0.5 bg-yellow-900/30 text-[#FFD600] text-xs font-bold rounded-sm">
                        Substituting: {session.original_instructor_name}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 pt-3 border-t border-zinc-800">
                    <Clock size={14} weight="bold" className="text-zinc-500" />
                    <span className="text-xs text-zinc-400">
                      In since {new Date(session.check_in_time).toLocaleTimeString()}
                    </span>
                    <span className="ml-auto text-sm font-bold tabular-nums text-[#002FA7]">
                      {Math.floor(session.elapsed_minutes || 0)}m
                    </span>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
