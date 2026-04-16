import { useState, useEffect } from "react";
import api from "../lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { CalendarCheck, MagnifyingGlass, Funnel, Clock, SignIn, SignOut } from "@phosphor-icons/react";

export default function AttendancePage() {
  const [sessions, setSessions] = useState([]);
  const [tabs, setTabs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dateFilter, setDateFilter] = useState("");
  const [tabFilter, setTabFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [searchFilter, setSearchFilter] = useState("");

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [sessionsRes, tabsRes] = await Promise.all([
          api.get("/sessions"),
          api.get("/lessons/tabs"),
        ]);
        setSessions(sessionsRes.data);
        setTabs(tabsRes.data);
      } catch (err) {
        console.error("Failed to load sessions", err);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  const filtered = sessions.filter((s) => {
    if (dateFilter && s.date !== dateFilter) return false;
    if (tabFilter !== "all" && s.tab_name !== tabFilter) return false;
    if (typeFilter === "regular" && s.is_substitution) return false;
    if (typeFilter === "substitution" && !s.is_substitution) return false;
    if (statusFilter !== "all" && s.status !== statusFilter) return false;
    if (searchFilter) {
      const q = searchFilter.toLowerCase();
      return (
        s.instructor_name?.toLowerCase().includes(q) ||
        s.lesson_name?.toLowerCase().includes(q) ||
        s.instructor_id?.toLowerCase().includes(q)
      );
    }
    return true;
  });

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="w-8 h-8 border-2 border-[#002FA7] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="attendance-page">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold tracking-tight font-['Work_Sans'] text-[#09090B]">
          Attendance Sessions
        </h1>
        <span className="text-sm text-zinc-500 tabular-nums">{filtered.length} records</span>
      </div>

      {/* Filters */}
      <Card className="bg-white border border-zinc-200 rounded-sm">
        <CardContent className="p-4">
          <div className="flex items-center gap-2 mb-3">
            <Funnel size={16} weight="bold" className="text-zinc-400" />
            <span className="text-xs tracking-[0.15em] uppercase font-bold text-zinc-500">Filters</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="relative">
              <MagnifyingGlass size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
              <Input
                placeholder="Search..."
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                data-testid="attendance-search"
                className="pl-9 rounded-sm border-zinc-300 h-10 text-sm"
              />
            </div>
            <Input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              data-testid="attendance-date-filter"
              className="rounded-sm border-zinc-300 h-10 text-sm"
            />
            <Select value={tabFilter} onValueChange={setTabFilter}>
              <SelectTrigger data-testid="attendance-tab-filter" className="rounded-sm border-zinc-300 h-10 text-sm">
                <SelectValue placeholder="All Specializations" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Specializations</SelectItem>
                {tabs.map((tab) => (
                  <SelectItem key={tab} value={tab}>{tab}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={typeFilter} onValueChange={setTypeFilter}>
              <SelectTrigger data-testid="attendance-type-filter" className="rounded-sm border-zinc-300 h-10 text-sm">
                <SelectValue placeholder="All Types" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Types</SelectItem>
                <SelectItem value="regular">Regular</SelectItem>
                <SelectItem value="substitution">Substitution</SelectItem>
              </SelectContent>
            </Select>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger data-testid="attendance-status-filter" className="rounded-sm border-zinc-300 h-10 text-sm">
                <SelectValue placeholder="All Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="active">Active (Checked In)</SelectItem>
                <SelectItem value="completed">Completed</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Table */}
      <Card className="bg-white border border-zinc-200 rounded-sm">
        <CardContent className="p-0">
          {filtered.length === 0 ? (
            <div className="py-16 text-center">
              <CalendarCheck size={48} weight="bold" className="mx-auto text-zinc-300 mb-4" />
              <p className="text-zinc-500">No sessions found</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm" data-testid="attendance-table">
                <thead>
                  <tr className="border-b border-zinc-200 bg-[#F4F4F5]">
                    <th className="text-left py-3 px-4 text-xs tracking-[0.15em] uppercase font-bold text-zinc-500">Status</th>
                    <th className="text-left py-3 px-4 text-xs tracking-[0.15em] uppercase font-bold text-zinc-500">Date</th>
                    <th className="text-left py-3 px-4 text-xs tracking-[0.15em] uppercase font-bold text-zinc-500">Instructor</th>
                    <th className="text-left py-3 px-4 text-xs tracking-[0.15em] uppercase font-bold text-zinc-500">Specialization</th>
                    <th className="text-left py-3 px-4 text-xs tracking-[0.15em] uppercase font-bold text-zinc-500">Lesson</th>
                    <th className="text-left py-3 px-4 text-xs tracking-[0.15em] uppercase font-bold text-zinc-500">Type</th>
                    <th className="text-left py-3 px-4 text-xs tracking-[0.15em] uppercase font-bold text-zinc-500">Check In</th>
                    <th className="text-left py-3 px-4 text-xs tracking-[0.15em] uppercase font-bold text-zinc-500">Check Out</th>
                    <th className="text-left py-3 px-4 text-xs tracking-[0.15em] uppercase font-bold text-zinc-500">Hours</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((session, idx) => (
                    <tr
                      key={session.session_id || idx}
                      data-testid={`session-row-${idx}`}
                      className={`border-b border-zinc-100 last:border-0 hover:bg-zinc-50 transition-colors ${
                        session.status === "active" ? "bg-green-50/50" : ""
                      }`}
                    >
                      <td className="py-3 px-4">
                        {session.status === "active" ? (
                          <span className="inline-flex items-center gap-1 px-2 py-1 bg-green-100 text-green-800 text-xs font-bold rounded-sm">
                            <div className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse" />
                            ACTIVE
                          </span>
                        ) : (
                          <span className="inline-block px-2 py-1 bg-zinc-100 text-zinc-600 text-xs font-bold rounded-sm">
                            DONE
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 tabular-nums font-medium text-[#09090B]">{session.date}</td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-[#09090B]">{session.instructor_name}</p>
                        <p className="text-xs text-zinc-400 tabular-nums">{session.instructor_id}</p>
                      </td>
                      <td className="py-3 px-4 text-zinc-600 text-xs">{session.tab_name}</td>
                      <td className="py-3 px-4 text-zinc-700 max-w-[200px] truncate">{session.lesson_name}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-block px-2 py-0.5 text-xs font-bold rounded-sm ${
                            session.is_substitution
                              ? "bg-yellow-100 text-yellow-800"
                              : "bg-blue-100 text-blue-800"
                          }`}
                        >
                          {session.is_substitution ? "SUB" : "REG"}
                        </span>
                      </td>
                      <td className="py-3 px-4 tabular-nums text-xs text-zinc-600">
                        {session.check_in_time
                          ? new Date(session.check_in_time).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})
                          : "-"}
                      </td>
                      <td className="py-3 px-4 tabular-nums text-xs text-zinc-600">
                        {session.check_out_time
                          ? new Date(session.check_out_time).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})
                          : "-"}
                      </td>
                      <td className="py-3 px-4 font-bold tabular-nums text-[#002FA7]">
                        {session.status === "completed" ? `${(session.hours || 0).toFixed(1)}h` : "-"}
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
