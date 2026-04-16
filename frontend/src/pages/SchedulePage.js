import { useState, useEffect } from "react";
import api from "../lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { CalendarBlank, Clock, User, CheckCircle, Circle, ArrowsClockwise } from "@phosphor-icons/react";

const DAY_LABELS = {
  monday: "Monday",
  tuesday: "Tuesday",
  wednesday: "Wednesday",
  thursday: "Thursday",
  friday: "Friday",
};

const DAY_LABELS_GR = {
  monday: "Δευτέρα",
  tuesday: "Τρίτη",
  wednesday: "Τετάρτη",
  thursday: "Πέμπτη",
  friday: "Παρασκευή",
};

export default function SchedulePage() {
  const [scheduleData, setScheduleData] = useState(null);
  const [selectedWeek, setSelectedWeek] = useState("");
  const [selectedTab, setSelectedTab] = useState("all");
  const [loading, setLoading] = useState(true);

  const fetchSchedule = async (week) => {
    try {
      const url = week ? `/schedule/weekly?week=${encodeURIComponent(week)}` : "/schedule/weekly";
      const { data } = await api.get(url);
      setScheduleData(data);
      if (!selectedWeek && data.current_week) {
        setSelectedWeek(data.current_week.week_label);
      }
    } catch (err) {
      console.error("Failed to load schedule", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSchedule(null);
  }, []);

  const handleWeekChange = (week) => {
    setSelectedWeek(week);
    setLoading(true);
    fetchSchedule(week);
  };

  if (loading && !scheduleData) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="w-8 h-8 border-2 border-[#002FA7] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const tabs = scheduleData?.schedule ? Object.keys(scheduleData.schedule).sort() : [];
  const currentWeek = scheduleData?.current_week;
  const allWeeks = scheduleData?.all_weeks || [];
  const today = scheduleData?.today || "";

  // Get days for current week
  const weekDays = currentWeek?.dates || {};
  const sortedDays = ["monday", "tuesday", "wednesday", "thursday", "friday"].filter(
    (d) => weekDays[d]
  );

  // Determine today's day
  const todayDate = today;
  const todayDay = sortedDays.find((d) => weekDays[d]?.slice(0, 10) === todayDate);

  const filteredTabs = selectedTab === "all" ? tabs : tabs.filter((t) => t === selectedTab);

  return (
    <div className="space-y-6" data-testid="schedule-page">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <h1 className="text-3xl font-bold tracking-tight font-['Work_Sans'] text-[#09090B]">
          Weekly Schedule
        </h1>
      </div>

      {/* Week + Tab selectors */}
      <div className="flex flex-wrap gap-3">
        <Select value={selectedWeek} onValueChange={handleWeekChange}>
          <SelectTrigger data-testid="week-select" className="w-48 rounded-sm border-zinc-300 h-10 text-sm">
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

        <Select value={selectedTab} onValueChange={setSelectedTab}>
          <SelectTrigger data-testid="tab-select" className="w-56 rounded-sm border-zinc-300 h-10 text-sm">
            <SelectValue placeholder="All Specializations" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Specializations</SelectItem>
            {tabs.map((tab) => (
              <SelectItem key={tab} value={tab}>{tab}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Week dates bar */}
      {currentWeek && (
        <Card className="bg-white border border-zinc-200 rounded-sm">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-3">
              <CalendarBlank size={18} weight="bold" className="text-[#002FA7]" />
              <span className="text-sm font-bold font-['Work_Sans'] text-[#09090B]">
                {currentWeek.week_label} Week
              </span>
            </div>
            <div className="grid grid-cols-5 gap-2">
              {["monday", "tuesday", "wednesday", "thursday", "friday"].map((day) => {
                const dateStr = weekDays[day];
                const isToday = day === todayDay;
                const dateFormatted = dateStr
                  ? new Date(dateStr).toLocaleDateString("el-GR", { day: "numeric", month: "short" })
                  : "-";
                return (
                  <div
                    key={day}
                    data-testid={`day-${day}`}
                    className={`text-center py-3 px-2 rounded-sm border transition-all ${
                      isToday
                        ? "bg-[#002FA7] text-white border-[#002FA7]"
                        : dateStr
                        ? "bg-zinc-50 border-zinc-200 text-[#09090B]"
                        : "bg-zinc-100 border-zinc-200 text-zinc-400"
                    }`}
                  >
                    <p className={`text-xs font-bold uppercase tracking-wider ${isToday ? "text-white/80" : "text-zinc-500"}`}>
                      {DAY_LABELS_GR[day]}
                    </p>
                    <p className="text-sm font-semibold tabular-nums mt-0.5">{dateFormatted}</p>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Schedule per specialization */}
      {filteredTabs.map((tab) => {
        const lessons = scheduleData?.schedule?.[tab] || [];
        return (
          <Card key={tab} className="bg-white border border-zinc-200 rounded-sm" data-testid={`schedule-tab-${tab}`}>
            <CardHeader className="pb-2 border-b border-zinc-100">
              <CardTitle className="text-base font-bold font-['Work_Sans'] text-[#09090B] flex items-center gap-2">
                <div className="w-1.5 h-6 bg-[#002FA7] rounded-sm" />
                {tab}
                <span className="ml-auto text-xs font-normal text-zinc-400">{lessons.length} lessons</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-[#F4F4F5]">
                      <th className="text-left py-2.5 px-4 text-xs tracking-[0.12em] uppercase font-bold text-zinc-500 w-[40%]">
                        Lesson
                      </th>
                      <th className="text-left py-2.5 px-4 text-xs tracking-[0.12em] uppercase font-bold text-zinc-500 w-[25%]">
                        Instructor
                      </th>
                      <th className="text-center py-2.5 px-4 text-xs tracking-[0.12em] uppercase font-bold text-zinc-500 w-[15%]">
                        Today
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {lessons.map((lesson, idx) => (
                      <tr
                        key={lesson.lesson_uid}
                        data-testid={`schedule-lesson-${idx}`}
                        className={`border-b border-zinc-100 last:border-0 hover:bg-zinc-50 transition-colors ${
                          lesson.status === "active" ? "bg-green-50/50" : ""
                        }`}
                      >
                        <td className="py-3 px-4">
                          <p className="font-medium text-[#09090B] text-sm leading-tight">{lesson.lesson_name}</p>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            <User size={14} weight="bold" className="text-zinc-400" />
                            <span className="text-sm text-zinc-700">{lesson.instructor_name}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-center">
                          {lesson.status === "active" ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-green-100 text-green-800 text-xs font-bold rounded-sm">
                              <div className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse" />
                              IN
                            </span>
                          ) : lesson.status === "completed" ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-100 text-blue-800 text-xs font-bold rounded-sm">
                              <CheckCircle size={12} weight="bold" />
                              DONE
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-zinc-100 text-zinc-500 text-xs font-bold rounded-sm">
                              <Circle size={12} weight="bold" />
                              -
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        );
      })}

      {filteredTabs.length === 0 && (
        <div className="text-center py-16">
          <CalendarBlank size={48} weight="bold" className="mx-auto text-zinc-300 mb-4" />
          <p className="text-zinc-500">No schedule data available</p>
        </div>
      )}
    </div>
  );
}
