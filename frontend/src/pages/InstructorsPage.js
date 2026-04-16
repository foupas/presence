import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import api from "../lib/api";
import { Input } from "../components/ui/input";
import { Card, CardContent } from "../components/ui/card";
import { MagnifyingGlass, User, QrCode } from "@phosphor-icons/react";

export default function InstructorsPage() {
  const [instructors, setInstructors] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchInstructors = async () => {
      try {
        const { data } = await api.get("/instructors");
        setInstructors(data);
      } catch (err) {
        console.error("Failed to load instructors", err);
      } finally {
        setLoading(false);
      }
    };
    fetchInstructors();
  }, []);

  const filtered = instructors.filter((i) =>
    i.display_name.toLowerCase().includes(search.toLowerCase()) ||
    i.instructor_id.toLowerCase().includes(search.toLowerCase())
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="w-8 h-8 border-2 border-[#002FA7] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="instructors-page">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold tracking-tight font-['Work_Sans'] text-[#09090B]">
          Instructors
        </h1>
        <div className="flex items-center gap-3">
          <Link
            to="/instructors/qrcodes"
            data-testid="bulk-qr-link"
            className="flex items-center gap-2 px-4 py-2 bg-[#09090B] text-white text-sm font-medium rounded-sm hover:bg-zinc-800 transition-colors"
          >
            <QrCode size={16} weight="bold" />
            Print All QR
          </Link>
          <span className="text-sm text-zinc-500 tabular-nums">{filtered.length} total</span>
        </div>
      </div>

      {/* Search */}
      <div className="relative max-w-md">
        <MagnifyingGlass size={18} weight="bold" className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
        <Input
          placeholder="Search by name or ID..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          data-testid="instructors-search"
          className="pl-10 rounded-sm border-zinc-300 focus:ring-2 focus:ring-[#002FA7] focus:border-transparent h-11"
        />
      </div>

      {/* Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {filtered.map((instructor) => (
          <Link
            key={instructor.instructor_id}
            to={`/instructors/${instructor.instructor_id}`}
            data-testid={`instructor-card-${instructor.instructor_id}`}
          >
            <Card className="bg-white border border-zinc-200 rounded-sm hover:-translate-y-1 hover:shadow-lg hover:border-zinc-950 transition-all duration-200 cursor-pointer">
              <CardContent className="p-5">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-[#F4F4F5] rounded-sm flex items-center justify-center">
                      <User size={20} weight="bold" className="text-zinc-500" />
                    </div>
                    <div>
                      <p className="font-semibold text-sm text-[#09090B]">{instructor.display_name}</p>
                      <p className="text-xs text-zinc-500 tabular-nums">{instructor.instructor_id}</p>
                    </div>
                  </div>
                  <QrCode size={20} weight="bold" className="text-[#002FA7]" />
                </div>
                <div className="mt-3 flex items-center gap-2">
                  <span
                    className={`inline-block w-2 h-2 rounded-full ${
                      instructor.active ? "bg-[#00C566]" : "bg-zinc-300"
                    }`}
                  />
                  <span className="text-xs text-zinc-500">
                    {instructor.active ? "Active" : "Inactive"}
                  </span>
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      {filtered.length === 0 && (
        <div className="text-center py-16">
          <User size={48} weight="bold" className="mx-auto text-zinc-300 mb-4" />
          <p className="text-zinc-500">No instructors found</p>
          <p className="text-sm text-zinc-400 mt-1">Import an Excel file to add instructors</p>
        </div>
      )}
    </div>
  );
}
