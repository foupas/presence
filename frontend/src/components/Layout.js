import { Outlet, NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { House, Users, QrCode, CalendarCheck, FileArrowUp, SignOut, Broadcast, CalendarBlank, ChartBar, FileArrowDown, UploadSimple } from "@phosphor-icons/react";

const navItems = [
  { to: "/", label: "Dashboard", icon: House, end: true },
  { to: "/instructors", label: "Instructors", icon: Users },
  { to: "/schedule", label: "Schedule", icon: CalendarBlank },
  { to: "/attendance", label: "Sessions", icon: CalendarCheck },
  { to: "/summary", label: "Summary", icon: ChartBar },
  { to: "/hours", label: "Hours", icon: ChartBar },
  { to: "/import", label: "Import", icon: UploadSimple },
  { to: "/live", label: "Live", icon: Broadcast, external: true },
];

export default function Layout() {
  const { logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  const handleExportExcel = async () => {
    try {
      const response = await fetch(`${process.env.REACT_APP_BACKEND_URL}/api/export/excel`, {
        credentials: 'include',
        headers: { Authorization: `Bearer ${localStorage.getItem('access_token')}` }
      });
      if (!response.ok) throw new Error('Export failed');
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'attendance_export.xlsx';
      link.click();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Export failed', err);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F4F5]" data-testid="app-layout">
      {/* Header */}
      <header className="bg-white border-b border-zinc-200 sticky top-0 z-50">
        <div className="max-w-[1400px] mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-[#002FA7] rounded-sm flex items-center justify-center">
              <QrCode size={18} weight="bold" className="text-white" />
            </div>
            <span className="font-semibold text-lg tracking-tight font-['Work_Sans']" data-testid="app-title">
              Attendance
            </span>
          </div>
          <nav className="flex items-center gap-1">
            {navItems.map((item) => 
              item.external ? (
                <a
                  key={item.to}
                  href={item.to}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid={`nav-${item.label.toLowerCase()}`}
                  className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-zinc-600 hover:text-[#09090B] hover:bg-zinc-100 transition-colors duration-200"
                >
                  <item.icon size={18} weight="bold" />
                  <span className="hidden sm:inline">{item.label}</span>
                </a>
              ) : (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                data-testid={`nav-${item.label.toLowerCase()}`}
                className={({ isActive }) =>
                  `flex items-center gap-2 px-4 py-2 text-sm font-medium transition-colors duration-200 ${
                    isActive
                      ? "text-[#002FA7] bg-blue-50 border-b-2 border-[#002FA7]"
                      : "text-zinc-600 hover:text-[#09090B] hover:bg-zinc-100"
                  }`
                }
              >
                <item.icon size={18} weight="bold" />
                <span className="hidden sm:inline">{item.label}</span>
              </NavLink>
              )
            )}
            <button
              onClick={handleExportExcel}
              data-testid="export-excel-btn"
              className="flex items-center gap-2 px-3 py-2 text-sm font-medium text-[#002FA7] hover:bg-blue-50 transition-colors duration-200 ml-1 rounded-sm border border-[#002FA7]"
            >
              <FileArrowDown size={16} weight="bold" />
              <span className="hidden md:inline">Excel</span>
            </button>
            <button
              onClick={handleLogout}
              data-testid="logout-btn"
              className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-zinc-600 hover:text-red-600 hover:bg-red-50 transition-colors duration-200 ml-2"
            >
              <SignOut size={18} weight="bold" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-[1400px] mx-auto px-6 py-8">
        <Outlet />
      </main>
    </div>
  );
}
