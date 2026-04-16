import { useState, useEffect } from "react";
import api from "../lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { CalendarCheck, MagnifyingGlass, Funnel } from "@phosphor-icons/react";

export default function AttendancePage() {
  const [records, setRecords] = useState([]);
  const [tabs, setTabs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dateFilter, setDateFilter] = useState("");
  const [tabFilter, setTabFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [searchFilter, setSearchFilter] = useState("");

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [recordsRes, tabsRes] = await Promise.all([
          api.get("/attendance"),
          api.get("/lessons/tabs"),
        ]);
        setRecords(recordsRes.data);
        setTabs(tabsRes.data);
      } catch (err) {
        console.error("Failed to load attendance", err);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  const filtered = records.filter((r) => {
    if (dateFilter && r.date !== dateFilter) return false;
    if (tabFilter !== "all" && r.tab_name !== tabFilter) return false;
    if (typeFilter !== "all" && r.type !== typeFilter) return false;
    if (searchFilter) {
      const q = searchFilter.toLowerCase();
      return (
        r.instructor_name?.toLowerCase().includes(q) ||
        r.lesson_name?.toLowerCase().includes(q) ||
        r.instructor_id?.toLowerCase().includes(q)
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
          Attendance Records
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
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="relative">
              <MagnifyingGlass size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
              <Input
                placeholder="Search name or lesson..."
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
          </div>
        </CardContent>
      </Card>

      {/* Table */}
      <Card className="bg-white border border-zinc-200 rounded-sm">
        <CardContent className="p-0">
          {filtered.length === 0 ? (
            <div className="py-16 text-center">
              <CalendarCheck size={48} weight="bold" className="mx-auto text-zinc-300 mb-4" />
              <p className="text-zinc-500">No attendance records found</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm" data-testid="attendance-table">
                <thead>
                  <tr className="border-b border-zinc-200 bg-[#F4F4F5]">
                    <th className="text-left py-3 px-4 text-xs tracking-[0.15em] uppercase font-bold text-zinc-500">Date</th>
                    <th className="text-left py-3 px-4 text-xs tracking-[0.15em] uppercase font-bold text-zinc-500">Instructor</th>
                    <th className="text-left py-3 px-4 text-xs tracking-[0.15em] uppercase font-bold text-zinc-500">Specialization</th>
                    <th className="text-left py-3 px-4 text-xs tracking-[0.15em] uppercase font-bold text-zinc-500">Lesson</th>
                    <th className="text-left py-3 px-4 text-xs tracking-[0.15em] uppercase font-bold text-zinc-500">Type</th>
                    <th className="text-left py-3 px-4 text-xs tracking-[0.15em] uppercase font-bold text-zinc-500">Time</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((record, idx) => (
                    <tr
                      key={record.record_id || idx}
                      data-testid={`attendance-row-${idx}`}
                      className="border-b border-zinc-100 last:border-0 hover:bg-zinc-50 transition-colors"
                    >
                      <td className="py-3 px-4 tabular-nums font-medium text-[#09090B]">{record.date}</td>
                      <td className="py-3 px-4">
                        <div>
                          <p className="font-medium text-[#09090B]">{record.instructor_name}</p>
                          <p className="text-xs text-zinc-400 tabular-nums">{record.instructor_id}</p>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-zinc-600">{record.tab_name}</td>
                      <td className="py-3 px-4 text-zinc-700 max-w-[250px] truncate">{record.lesson_name}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-block px-2.5 py-1 text-xs font-bold rounded-sm ${
                            record.type === "substitution"
                              ? "bg-yellow-100 text-yellow-800"
                              : "bg-green-100 text-green-800"
                          }`}
                        >
                          {record.type === "substitution" ? "SUBSTITUTE" : "PRESENT"}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-zinc-500 tabular-nums text-xs">
                        {record.scanned_at
                          ? new Date(record.scanned_at).toLocaleTimeString()
                          : "-"}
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
