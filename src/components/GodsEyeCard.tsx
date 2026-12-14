"use client";

import { useEffect, useRef, useState } from "react";
import { Globe, MapPin, Radio, RefreshCw } from "lucide-react";

type QuakePoint = {
  id: string;
  place: string;
  mag: number;
  lat: number;
  lon: number;
};

const CITIES = [
  { name: "Lahore", lat: 31.5204, lon: 74.3587 },
  { name: "Dubai", lat: 25.2048, lon: 55.2708 },
  { name: "London", lat: 51.5072, lon: -0.1276 },
  { name: "Tokyo", lat: 35.6762, lon: 139.6503 },
  { name: "New York", lat: 40.7128, lon: -74.006 },
];

export function GodsEyeCard({ initialLocation = "Lahore" }: { initialLocation?: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [quakes, setQuakes] = useState<QuakePoint[]>([]);
  const [rotLon, setRotLon] = useState(74.35);
  const [selectedInfo, setSelectedInfo] = useState<string>(
    `Tracking global telemetry · Focus: ${initialLocation}`
  );
  const [loading, setLoading] = useState(false);

  const loadTelemetry = async () => {
    setLoading(true);
    try {
      const res = await fetch(
        "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson"
      );
      if (res.ok) {
        const data = (await res.json()) as {
          features?: Array<{
            id: string;
            properties?: { place?: string; mag?: number };
            geometry?: { coordinates?: [number, number, number] };
          }>;
        };
        const list = (data.features || []).slice(0, 24).map((f) => ({
          id: f.id,
          place: f.properties?.place || "Unknown",
          mag: Number(f.properties?.mag || 0),
          lon: Number(f.geometry?.coordinates?.[0] || 0),
          lat: Number(f.geometry?.coordinates?.[1] || 0),
        }));
        setQuakes(list);
      }
    } catch {
      // Ignore network errors
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadTelemetry();
    const matchCity = CITIES.find((c) =>
      c.name.toLowerCase().includes(initialLocation.toLowerCase())
    );
    if (matchCity) setRotLon(matchCity.lon);
  }, [initialLocation]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    let angle = (rotLon * Math.PI) / 180;
    const render = () => {
      angle += 0.004;
      const w = canvas.width;
      const h = canvas.height;
      const cx = w / 2;
      const cy = h / 2;
      const r = Math.min(w, h) * 0.39;

      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "#07090D";
      ctx.fillRect(0, 0, w, h);

      // Outer atmospheric glow
      const glow = ctx.createRadialGradient(cx, cy, r * 0.8, cx, cy, r * 1.25);
      glow.addColorStop(0, "rgba(56,189,248,0.16)");
      glow.addColorStop(1, "rgba(7,9,13,0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.25, 0, Math.PI * 2);
      ctx.fill();

      // Globe sphere
      const sphere = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r);
      sphere.addColorStop(0, "#15263B");
      sphere.addColorStop(1, "#08101C");
      ctx.fillStyle = sphere;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(56,189,248,0.35)";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Latitude / Longitude wireframe grid
      ctx.strokeStyle = "rgba(56,189,248,0.14)";
      ctx.lineWidth = 1;
      for (let lat = -60; lat <= 60; lat += 30) {
        const y = cy - Math.sin((lat * Math.PI) / 180) * r;
        const rr = Math.cos((lat * Math.PI) / 180) * r;
        ctx.beginPath();
        ctx.ellipse(cx, y, rr, rr * 0.25, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      for (let i = 0; i < 6; i++) {
        const lonA = angle + (i * Math.PI) / 6;
        ctx.beginPath();
        ctx.ellipse(cx, cy, Math.abs(Math.cos(lonA)) * r, r, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      const project = (latDeg: number, lonDeg: number) => {
        const lat = (latDeg * Math.PI) / 180;
        const lon = (lonDeg * Math.PI) / 180 - angle;
        const x = Math.cos(lat) * Math.sin(lon);
        const y = -Math.sin(lat);
        const z = Math.cos(lat) * Math.cos(lon);
        return { sx: cx + x * r, sy: cy + y * r, visible: z > 0 };
      };

      // Live USGS seismic markers
      for (const q of quakes) {
        const p = project(q.lat, q.lon);
        if (!p.visible) continue;
        ctx.fillStyle = q.mag >= 4.5 ? "#EF4444" : "#F59E0B";
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, Math.max(2.5, q.mag * 0.9), 0, Math.PI * 2);
        ctx.fill();
      }

      // City nodes
      ctx.font = "600 10px Inter, system-ui, sans-serif";
      for (const c of CITIES) {
        const p = project(c.lat, c.lon);
        if (!p.visible) continue;
        ctx.fillStyle = "#38BDF8";
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#E2E8F0";
        ctx.fillText(c.name, p.sx + 6, p.sy + 3);
      }

      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [quakes, rotLon]);

  return (
    <div className="my-2 rounded-2xl border border-[#2E3848] bg-[#0B0F17] p-4 font-sans text-xs text-[#F5F5F5]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
            <Globe className="h-4 w-4" />
          </div>
          <div>
            <div className="font-semibold">God&apos;s Eye 3D Spatial Intelligence</div>
            <div className="text-[11px] text-slate-400">{selectedInfo}</div>
          </div>
        </div>
        <button
          type="button"
          onClick={loadTelemetry}
          disabled={loading}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] text-sky-300 hover:bg-slate-800"
        >
          <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
          Live Feed ({quakes.length})
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
        <div className="flex items-center justify-center overflow-hidden rounded-xl border border-slate-800 bg-[#07090D] md:col-span-7">
          <canvas ref={canvasRef} width={380} height={260} className="max-w-full" />
        </div>
        <div className="space-y-2 md:col-span-5">
          <div className="flex flex-wrap gap-1.5">
            {CITIES.map((c) => (
              <button
                key={c.name}
                type="button"
                onClick={() => {
                  setRotLon(c.lon);
                  setSelectedInfo(`Locked onto ${c.name} (${c.lat.toFixed(2)}, ${c.lon.toFixed(2)})`);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/90 px-2 py-1 text-[10px] text-slate-200 hover:border-sky-500"
              >
                <MapPin className="h-2.5 w-2.5 text-sky-400" />
                {c.name}
              </button>
            ))}
          </div>
          <div className="max-h-40 space-y-1 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950/70 p-2">
            <div className="flex items-center gap-1 text-[10px] font-semibold uppercase text-amber-400">
              <Radio className="h-3 w-3" />
              Live Global Seismic Feed (USGS)
            </div>
            {quakes.slice(0, 6).map((q) => (
              <button
                key={q.id}
                type="button"
                onClick={() => {
                  setRotLon(q.lon);
                  setSelectedInfo(`M${q.mag.toFixed(1)} · ${q.place}`);
                }}
                className="flex w-full items-center justify-between rounded px-1.5 py-1 text-left text-[10px] text-slate-300 hover:bg-slate-800"
              >
                <span className="truncate">{q.place}</span>
                <span className="ml-2 shrink-0 font-semibold text-amber-400">
                  M{q.mag.toFixed(1)}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
