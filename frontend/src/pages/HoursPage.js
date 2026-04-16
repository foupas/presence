import { useState, useEffect } from "react";
import api from "../lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { Progress } from "../components/ui/progress";
import { Clock, User, BookOpen, ArrowsClockwise } from "@phosphor-icons/react";

export default function HoursPage() {
  const [data, setData] = useState(null);
  const [selectedTab, setSelectedTab] = useState("all");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const { data: d } = await api.get("/hours/by-specialization");
        setData(d);
      } catch (err) {
        console.error("Failed to load hours", err);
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

  const tabs = data?.tabs || [];
  const allData = data?.data || {};
  const displayTabs = selectedTab === "all" ? tabs : [selectedTab];

  return (
    <div className="space-y-6" data-testid="hours-page">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <h1 className="text-3xl font-bold tracking-tight font-['Work_Sans'] text-[#09090B]">
          Hours Overview
        </h1>
        <Select value={selectedTab} onValueChange={setSelectedTab}>
          <SelectTrigger data-testid="hours-tab-select" className="w-64 rounded-sm border-zinc-300 h-10 text-sm">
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

      {displayTabs.map((tab) => {
        const spec = allData[tab];
        if (!spec) return null;
        const totalPlanned = spec.total_done + spec.total_remaining;
        const overallProgress = totalPlanned > 0 ? Math.round((spec.total_done / totalPlanned) * 100) : 0;

        return (
          <Card key={tab} className="bg-white border border-zinc-200 rounded-sm" data-testid={`hours-tab-${tab}`}>
            <CardHeader className="pb-3 border-b border-zinc-100">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base font-bold font-['Work_Sans'] text-[#09090B] flex items-center gap-2">
                  <div className="w-1.5 h-6 bg-[#002FA7] rounded-sm" />
                  {spec.title}
                </CardTitle>
                <div className="flex items-center gap-4 text-sm">
                  <div className="flex items-center gap-1">
                    <Clock size={14} weight="bold" className="text-[#00C566]" />
                    <span className="font-bold tabular-nums text-[#00C566]">{spec.total_done}h</span>
                    <span className="text-zinc-400">done</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Clock size={14} weight="bold" className="text-zinc-400" />
                    <span className="font-bold tabular-nums text-zinc-500">{spec.total_remaining}h</span>
                    <span className="text-zinc-400">left</span>
                  </div>
                  {spec.total_makeup > 0 && (
                    <div className="flex items-center gap-1">
                      <ArrowsClockwise size={14} weight="bold" className="text-[#FFD600]" />
                      <span className="font-bold tabular-nums text-yellow-700">{spec.total_makeup}h</span>
                      <span className="text-zinc-400">makeup</span>
                    </div>
                  )}
                  <div className="w-24">
                    <Progress value={overallProgress} className="h-2" />
                  </div>
                  <span className="text-xs font-bold tabular-nums text-[#002FA7]">{overallProgress}%</span>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-[#F4F4F5]">
                      <th className="text-left py-2.5 px-4 text-xs tracking-[0.12em] uppercase font-bold text-zinc-500 w-[35%]">Lesson</th>
                      <th className="text-left py-2.5 px-4 text-xs tracking-[0.12em] uppercase font-bold text-zinc-500 w-[5%]">Type</th>
                      <th className="text-left py-2.5 px-4 text-xs tracking-[0.12em] uppercase font-bold text-zinc-500 w-[18%]">Instructor</th>
                      <th className="text-center py-2.5 px-4 text-xs tracking-[0.12em] uppercase font-bold text-zinc-500 w-[7%]">Wk/h</th>
                      <th className="text-center py-2.5 px-4 text-xs tracking-[0.12em] uppercase font-bold text-zinc-500 w-[7%]">Done</th>
                      <th className="text-center py-2.5 px-4 text-xs tracking-[0.12em] uppercase font-bold text-zinc-500 w-[7%]">MKP</th>
                      <th className="text-center py-2.5 px-4 text-xs tracking-[0.12em] uppercase font-bold text-zinc-500 w-[7%]">Left</th>
                      <th className="text-left py-2.5 px-4 text-xs tracking-[0.12em] uppercase font-bold text-zinc-500 w-[14%]">Progress</th>
                    </tr>
                  </thead>
                  <tbody>
                    {spec.lessons.map((lesson, idx) => {
                      const planned = lesson.total_done + lesson.remaining;
                      const progress = planned > 0 ? Math.round((lesson.total_done / planned) * 100) : 0;
                      return (
                        <tr
                          key={idx}
                          data-testid={`hours-lesson-${tab}-${idx}`}
                          className="border-b border-zinc-100 last:border-0 hover:bg-zinc-50 transition-colors"
                        >
                          <td className="py-3 px-4 font-medium text-[#09090B] text-sm leading-tight">
                            {lesson.lesson_name}
                          </td>
                          <td className="py-3 px-4 text-xs text-zinc-500 text-center">{lesson.type}</td>
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-1.5">
                              <User size={12} weight="bold" className="text-zinc-400" />
                              <span className="text-sm text-zinc-700">{lesson.instructor_name}</span>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-center tabular-nums text-zinc-500 text-sm">
                            {lesson.weekly_hours}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span className="font-bold tabular-nums text-[#00C566]">{lesson.total_done}</span>
                          </td>
                          <td className="py-3 px-4 text-center">
                            {lesson.makeup_hours > 0 ? (
                              <span className="inline-block px-1.5 py-0.5 bg-yellow-100 text-yellow-800 text-xs font-bold rounded-sm tabular-nums">
                                {lesson.makeup_hours}
                              </span>
                            ) : (
                              <span className="text-zinc-300">-</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span className={`font-bold tabular-nums ${lesson.remaining > 0 ? "text-zinc-700" : "text-[#00C566]"}`}>
                              {lesson.remaining}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2">
                              <div className="flex-1">
                                <Progress value={progress} className="h-1.5" />
                              </div>
                              <span className="text-xs font-bold tabular-nums text-zinc-500 w-8 text-right">{progress}%</span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        );
      })}

      {displayTabs.length === 0 && (
        <div className="text-center py-16">
          <BookOpen size={48} weight="bold" className="mx-auto text-zinc-300 mb-4" />
          <p className="text-zinc-500">No data available. Import an Excel file first.</p>
        </div>
      )}
    </div>
  );
}
