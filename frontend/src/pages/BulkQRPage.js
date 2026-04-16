import { useState, useEffect } from "react";
import api from "../lib/api";
import { Button } from "../components/ui/button";
import { Card, CardContent } from "../components/ui/card";
import { Printer, QrCode, SpinnerGap } from "@phosphor-icons/react";

export default function BulkQRPage() {
  const [qrCodes, setQrCodes] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchQR = async () => {
      try {
        const { data } = await api.get("/instructors/qrcodes/bulk");
        setQrCodes(data);
      } catch (err) {
        console.error("Failed to load QR codes", err);
      } finally {
        setLoading(false);
      }
    };
    fetchQR();
  }, []);

  const handlePrint = () => {
    window.print();
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-4">
        <SpinnerGap size={40} weight="bold" className="text-[#002FA7] animate-spin" />
        <p className="text-zinc-500 text-sm">Generating {88} QR codes...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="bulk-qr-page">
      {/* Screen header (hidden in print) */}
      <div className="flex items-center justify-between print:hidden">
        <div>
          <h1 className="text-3xl font-bold tracking-tight font-['Work_Sans'] text-[#09090B]">
            Bulk QR Codes
          </h1>
          <p className="text-sm text-zinc-500 mt-1">{qrCodes.length} instructors</p>
        </div>
        <Button
          onClick={handlePrint}
          data-testid="print-all-btn"
          className="bg-[#002FA7] hover:bg-[#002277] text-white rounded-sm flex items-center gap-2"
        >
          <Printer size={18} weight="bold" />
          Print All
        </Button>
      </div>

      {/* QR Grid - optimized for print */}
      <div
        className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 print:grid-cols-4 print:gap-2"
        data-testid="qr-grid"
      >
        {qrCodes.map((item) => (
          <Card
            key={item.instructor_id}
            data-testid={`qr-card-${item.instructor_id}`}
            className="bg-white border border-zinc-200 rounded-sm print:border print:border-zinc-300 print:break-inside-avoid"
          >
            <CardContent className="p-3 flex flex-col items-center text-center">
              <img
                src={item.qr_code}
                alt={`QR ${item.display_name}`}
                className="w-28 h-28 print:w-24 print:h-24"
              />
              <p className="mt-2 text-xs font-bold text-[#09090B] leading-tight">
                {item.display_name}
              </p>
              <p className="text-[10px] text-zinc-400 tabular-nums">
                {item.instructor_id}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Print-only styles */}
      <style>{`
        @media print {
          body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          nav, header, .print\\:hidden { display: none !important; }
          main { padding: 0 !important; max-width: 100% !important; }
          @page { margin: 10mm; size: A4; }
        }
      `}</style>
    </div>
  );
}
