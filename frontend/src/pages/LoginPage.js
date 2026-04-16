import { useState } from "react";
import { useAuth } from "../contexts/AuthContext";
import { useNavigate } from "react-router-dom";
import { Input } from "../components/ui/input";
import { Button } from "../components/ui/button";
import { Label } from "../components/ui/label";
import { QrCode } from "@phosphor-icons/react";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    const result = await login(email, password);
    if (result.success) {
      navigate("/");
    } else {
      setError(result.error);
    }
    setLoading(false);
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2" data-testid="login-page">
      {/* Left side - Image */}
      <div
        className="hidden lg:block bg-cover bg-center relative"
        style={{
          backgroundImage: `url(https://static.prod-images.emergentagent.com/jobs/ed1be495-131b-45d7-8899-702c59084825/images/97c4a49ab5b9d3add2affde60a4e5030e4caf3c83175d37b4811f268ee473b66.png)`,
        }}
      >
        <div className="absolute inset-0 bg-[#002FA7]/20" />
        <div className="absolute bottom-12 left-12 right-12">
          <div className="bg-white/95 backdrop-blur-sm p-8 rounded-sm">
            <h2 className="text-2xl font-semibold tracking-tight font-['Work_Sans'] text-[#09090B]">
              Electronic Attendance Register
            </h2>
            <p className="text-zinc-600 mt-2 text-sm">
              QR-based attendance tracking for vocational training instructors.
            </p>
          </div>
        </div>
      </div>

      {/* Right side - Form */}
      <div className="flex items-center justify-center p-8 bg-white">
        <div className="w-full max-w-sm">
          <div className="flex items-center gap-3 mb-10">
            <div className="w-10 h-10 bg-[#002FA7] rounded-sm flex items-center justify-center">
              <QrCode size={22} weight="bold" className="text-white" />
            </div>
            <h1 className="text-3xl font-bold tracking-tight font-['Work_Sans'] text-[#09090B]">
              Sign In
            </h1>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="email" className="text-xs tracking-[0.15em] uppercase font-bold text-zinc-500">
                Email
              </Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@attendance.com"
                data-testid="login-email-input"
                className="rounded-sm border-zinc-300 focus:ring-2 focus:ring-[#002FA7] focus:border-transparent h-11"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password" className="text-xs tracking-[0.15em] uppercase font-bold text-zinc-500">
                Password
              </Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                data-testid="login-password-input"
                className="rounded-sm border-zinc-300 focus:ring-2 focus:ring-[#002FA7] focus:border-transparent h-11"
                required
              />
            </div>

            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 text-sm rounded-sm" data-testid="login-error">
                {error}
              </div>
            )}

            <Button
              type="submit"
              disabled={loading}
              data-testid="login-submit-btn"
              className="w-full bg-[#002FA7] hover:bg-[#002277] text-white rounded-sm h-11 font-semibold text-sm"
            >
              {loading ? "Signing in..." : "Sign In"}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
