import { useState, useRef } from "react";
import api, { formatApiError } from "../lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { toast } from "sonner";
import { FileArrowUp, FileArrowDown, CheckCircle, WarningCircle, SpinnerGap } from "@phosphor-icons/react";

export default function ImportPage() {
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);
  const fileRef = useRef(null);

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setResult(null);
    setError("");

    const formData = new FormData();
    formData.append("file", file);

    try {
      const { data } = await api.post("/excel/upload", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setResult(data);
      toast.success("Excel imported successfully!");
    } catch (err) {
      setError(formatApiError(err));
      toast.error("Import failed");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const response = await api.get("/export/excel", { responseType: "blob" });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement("a");
      link.href = url;
      link.download = "attendance_export.xlsx";
      link.click();
      window.URL.revokeObjectURL(url);
      toast.success("Excel exported successfully!");
    } catch (err) {
      toast.error("Export failed: " + formatApiError(err));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6" data-testid="import-page">
      <h1 className="text-3xl font-bold tracking-tight font-['Work_Sans'] text-[#09090B]">
        Import / Export
      </h1>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Import */}
        <Card className="bg-white border border-zinc-200 rounded-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg font-semibold font-['Work_Sans'] text-[#09090B]">
              <FileArrowUp size={22} weight="bold" className="text-[#002FA7]" />
              Import Excel
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-zinc-600">
              Upload the Excel file with instructor data, lessons, and assignments.
              The file should contain sheets: INSTRUCTORS, LESSONS_MASTER, ASSIGNMENTS.
            </p>
            <div className="border-2 border-dashed border-zinc-300 rounded-sm p-8 text-center hover:border-[#002FA7] transition-colors">
              <FileArrowUp size={40} weight="bold" className="mx-auto text-zinc-300 mb-3" />
              <p className="text-sm text-zinc-600 mb-3">Drop an Excel file or click to browse</p>
              <input
                ref={fileRef}
                type="file"
                accept=".xlsx,.xls"
                onChange={handleUpload}
                data-testid="excel-file-input"
                className="hidden"
                id="excel-upload"
              />
              <Button
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
                data-testid="upload-btn"
                className="bg-[#002FA7] hover:bg-[#002277] text-white rounded-sm"
              >
                {uploading ? (
                  <>
                    <SpinnerGap size={16} weight="bold" className="mr-2 animate-spin" />
                    Uploading...
                  </>
                ) : (
                  "Choose File"
                )}
              </Button>
            </div>

            {result && (
              <div className="bg-green-50 border border-green-200 rounded-sm p-4 animate-fade-in" data-testid="import-result">
                <div className="flex items-center gap-2 mb-3">
                  <CheckCircle size={20} weight="bold" className="text-[#00C566]" />
                  <span className="font-semibold text-sm text-green-800">{result.message}</span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div className="bg-white rounded-sm p-2 text-center">
                    <p className="text-2xl font-bold tabular-nums text-[#09090B]">{result.instructors_added}</p>
                    <p className="text-xs text-zinc-500">Instructors</p>
                  </div>
                  <div className="bg-white rounded-sm p-2 text-center">
                    <p className="text-2xl font-bold tabular-nums text-[#09090B]">{result.lessons_added}</p>
                    <p className="text-xs text-zinc-500">Lessons</p>
                  </div>
                  <div className="bg-white rounded-sm p-2 text-center">
                    <p className="text-2xl font-bold tabular-nums text-[#09090B]">{result.assignments_added}</p>
                    <p className="text-xs text-zinc-500">Assignments</p>
                  </div>
                  <div className="bg-white rounded-sm p-2 text-center">
                    <p className="text-2xl font-bold tabular-nums text-[#09090B]">{result.weeks_added}</p>
                    <p className="text-xs text-zinc-500">Weeks</p>
                  </div>
                </div>
              </div>
            )}

            {error && (
              <div className="bg-red-50 border border-red-200 rounded-sm p-4 flex items-start gap-2" data-testid="import-error">
                <WarningCircle size={20} weight="bold" className="text-[#FF3333] mt-0.5" />
                <span className="text-sm text-red-700">{error}</span>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Export */}
        <Card className="bg-white border border-zinc-200 rounded-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg font-semibold font-['Work_Sans'] text-[#09090B]">
              <FileArrowDown size={22} weight="bold" className="text-[#09090B]" />
              Export Excel
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-zinc-600">
              Download the updated Excel file with all attendance records added
              as a new ATTENDANCE_LOG sheet.
            </p>
            <div className="border-2 border-dashed border-zinc-300 rounded-sm p-8 text-center">
              <FileArrowDown size={40} weight="bold" className="mx-auto text-zinc-300 mb-3" />
              <p className="text-sm text-zinc-600 mb-3">Export with attendance data</p>
              <Button
                onClick={handleExport}
                disabled={exporting}
                data-testid="export-btn"
                className="bg-[#09090B] hover:bg-zinc-800 text-white rounded-sm"
              >
                {exporting ? (
                  <>
                    <SpinnerGap size={16} weight="bold" className="mr-2 animate-spin" />
                    Exporting...
                  </>
                ) : (
                  "Download Excel"
                )}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
