import { useState, useEffect } from "react";
import api from "../lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { ChartBar, Clock, User, ArrowsClockwise, CalendarBlank, Bell, WarningCircle } from "@phosphor-icons/react";
import { Button } from "../components/ui/button";

export default function SummaryPage() {
  const [data, setData] = useState(null);
  const [selectedWeek, setSelectedWeek] = useState("");
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchData = async (week) => {
    try {
      const url = week ? `/summary/weekly?week_label=${encodeURIComponent(week)}` : "/summary/weekly";
      const [summaryRes, notifRes] = await Promise.all([
        api.get(url),
        api.get("/notifications"),
      ]);
      setData(summaryRes.data);
      setNotifications(notifRes.data);
      if (!selectedWeek && summaryRes.data.week) {
        setSelectedWeek(summaryRes.data.week.week_label);
      }
    } catch (err) {
      console.error("Failed to load summary", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData(null);
  }, []);

  const handleWeekChange = (week) => {
    setSelectedWeek(week);
    setLoading(true);
    fetchData(week);
  };

  const handleForceCheckout = async (sessionId) => {
    try {
      await api.post(`/notifications/force-checkout?session_id=${sessionId}`);
      fetchData(selectedWeek);
    } catch (err) {
      console.error("Force checkout failed", err);
    }
  };

  if (loading && !data) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="w-8 h-8 border-2 border-[#002FA7] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const allWeeks = data?.all_weeks || [];
  const totals = data?.totals || {};
  const instructors = data?.instructors || [];

  return (
    <div className="space-y-6" data-testid="summary-page">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <h1 className="text-3xl font-bold tracking-tight font-['Work_Sans'] text-[#09090B]">
          Weekly Summary
        </h1>
        <Select value={selectedWeek} onValueChange={handleWeekChange}>
          <SelectTrigger data-testid="summary-week-select" className="w-48 rounded-sm border-zinc-300 h-10 text-sm">
            <SelectValue placeholder="Select week..." />
          </SelectTrigger>
          <SelectContent>
            {allWeeks.map((w) => (
              <SelectItem key={w.week_label} value={w.week_label}>
                {w.week_label} Week
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Notifications */}
      {notifications.length > 0 && (
        <Card className="bg-white border-2 border-[#FF3333] rounded-sm" data-testid="notifications-card">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base font-bold font-['Work_Sans'] text-[#FF3333]">
              <Bell size={18} weight="bold" />
              Alerts ({notifications.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {notifications.map((n, idx) => (
              <div
                key={idx}
                data-testid={`notification-${idx}`}
                className={`flex items-center justify-between py-3 px-4 rounded-sm border ${
                  n.type === "warning"
                    ? "bg-red-50 border-red-200"
                    : "bg-yellow-50 border-yellow-200"
                }`}
              >
                <div className="flex items-center gap-3">
                  <WarningCircle
                    size={20}
                    weight="bold"
                    className={n.type === "warning" ? "text-[#FF3333]" : "text-yellow-600"}
                  />
                  <div>
                    <p className="text-sm font-bold text-[#09090B]">{n.title}</p>
                    <p className="text-xs text-zinc-600">{n.message}</p>
                  </div>
                </div>
                <Button
                  onClick={() => handleForceCheckout(n.session_id)}
                  data-testid={`force-checkout-${idx}`}
                  className="bg-[#FF3333] hover:bg-red-600 text-white rounded-sm text-xs px-3 py-1 h-auto"
                >
                  Force Checkout
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Week info + totals */}
      {data?.week && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card className="bg-white border border-zinc-200 rounded-sm">
            <CardContent className="p-4">
              <p className="text-[10px] tracking-[0.2em] uppercase font-bold text-zinc-500 mb-1">Week</p>
              <p className="text-2xl font-bold font-['Work_Sans'] text-[#09090B]">{data.week.week_label}</p>
              <p className="text-xs text-zinc-400 tabular-nums mt-1">{data.week_range}</p>
            </CardContent>
          </Card>
          <Card className="bg-white border border-zinc-200 rounded-sm">
            <CardContent className="p-4">
              <div className="flex items-center justify-between mb-1">
                <p className="text-[10px] tracking-[0.2em] uppercase font-bold text-zinc-500">Total Hours</p>
                <Clock size={16} weight="bold" className="text-[#002FA7]" />
              </div>
              <p className="text-2xl font-bold font-['Work_Sans'] text-[#002FA7] tabular-nums">{totals.total_hours || 0}</p>
            </CardContent>
          </Card>
          <Card className="bg-white border border-zinc-200 rounded-sm">
            <CardContent className="p-4">
              <div className="flex items-center justify-between mb-1">
                <p className="text-[10px] tracking-[0.2em] uppercase font-bold text-zinc-500">Sessions</p>
                <ChartBar size={16} weight="bold" className="text-[#09090B]" />
              </div>
              <p className="text-2xl font-bold font-['Work_Sans'] text-[#09090B] tabular-nums">{totals.total_sessions || 0}</p>
            </CardContent>
          </Card>
          <Card className="bg-white border border-zinc-200 rounded-sm">
            <CardContent className="p-4">
              <div className="flex items-center justify-between mb-1">
                <p className="text-[10px] tracking-[0.2em] uppercase font-bold text-zinc-500">Makeup Hours</p>
                <ArrowsClockwise size={16} weight="bold" className="text-[#FFD600]" />
              </div>
              <p className="text-2xl font-bold font-['Work_Sans'] text-[#FFD600] tabular-nums">{totals.total_makeup_hours || 0}</p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Instructor summary table */}
      <Card className="bg-white border border-zinc-200 rounded-sm">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-lg font-semibold font-['Work_Sans'] text-[#09090B]">
            <User size={20} weight="bold" className="text-[#002FA7]" />
            Per-Instructor Hours
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {instructors.length === 0 ? (
            <div className="py-16 text-center">
              <CalendarBlank size={48} weight="bold" className="mx-auto text-zinc-300 mb-4" />
              <p className="text-zinc-500">No sessions recorded for this week</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm" data-testid="summary-table">
                <thead>
                  <tr className="border-b border-zinc-200 bg-[#F4F4F5]">
                    <th className="text-left py-3 px-4 text-xs tracking-[0.12em] uppercase font-bold text-zinc-500">Instructor</th>
                    <th className="text-center py-3 px-4 text-xs tracking-[0.12em] uppercase font-bold text-zinc-500">Sessions</th>
                    <th className="text-center py-3 px-4 text-xs tracking-[0.12em] uppercase font-bold text-zinc-500">Regular</th>
                    <th className="text-center py-3 px-4 text-xs tracking-[0.12em] uppercase font-bold text-zinc-500">Makeup</th>
                    <th className="text-center py-3 px-4 text-xs tracking-[0.12em] uppercase font-bold text-zinc-500">Total Hours</th>
                    <th className="text-left py-3 px-4 text-xs tracking-[0.12em] uppercase font-bold text-zinc-500">Lessons</th>
                  </tr>
                </thead>
                <tbody>
                  {instructors.map((inst, idx) => (
                    <tr
                      key={inst.instructor_id}
                      data-testid={`summary-row-${idx}`}
                      className="border-b border-zinc-100 last:border-0 hover:bg-zinc-50 transition-colors"
                    >
                      <td className="py-3 px-4">
                        <p className="font-semibold text-[#09090B]">{inst.instructor_name}</p>
                        <p className="text-xs text-zinc-400 tabular-nums">{inst.instructor_id}</p>
                      </td>
                      <td className="py-3 px-4 text-center tabular-nums font-medium">{inst.session_count}</td>
                      <td className="py-3 px-4 text-center tabular-nums font-medium text-[#002FA7]">{inst.regular_hours}h</td>
                      <td className="py-3 px-4 text-center">
                        {inst.makeup_hours > 0 ? (
                          <span className="inline-block px-2 py-0.5 bg-yellow-100 text-yellow-800 text-xs font-bold rounded-sm tabular-nums">
                            {inst.makeup_hours}h
                          </span>
                        ) : (
                          <span className="text-zinc-400">-</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className="text-lg font-bold tabular-nums text-[#09090B]">{inst.total_hours}h</span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="space-y-0.5">
                          {inst.lessons.map((l, li) => (
                            <div key={li} className="flex items-center gap-2">
                              <span className="text-xs text-zinc-600 truncate max-w-[200px]">{l.name}</span>
                              <span className="text-xs font-bold tabular-nums text-[#002FA7]">{l.hours}h</span>
                            </div>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
