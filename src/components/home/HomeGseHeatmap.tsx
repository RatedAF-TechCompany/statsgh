"use client";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { HeatmapCanvas, IndexBadge, MarketStatus, Legend, useGseHeatmap } from "@/components/markets/GseHeatmap";
import { fmtGmt } from "@/lib/gseHeatmapTypes";

// Compact live GSE market map for the homepage; links to the full interactive page.
export const HomeGseHeatmap = () => {
  const { data } = useGseHeatmap();
  const [mobile, setMobile] = useState(false);
  useEffect(() => { const f = () => setMobile(window.innerWidth < 640); f(); window.addEventListener("resize", f); return () => window.removeEventListener("resize", f); }, []);

  return (
    <section className="border-b border-[#D9D9D9] py-5 md:py-6" aria-labelledby="gse-map-title">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2 border-t-4 border-[#E3120B] pt-2">
        <h2 id="gse-map-title">
          <Link to="/markets/gse-heatmap" className="font-ui text-[18px] font-bold text-[#0D0D0D] hover:text-[#E3120B]">Ghana Stock Exchange live market map</Link>
        </h2>
        <Link to="/markets/gse-heatmap" className="font-ui text-[12px] font-semibold text-[#E3120B] hover:underline">Open full heat map →</Link>
      </div>
      {data ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 bg-[#1b1d23] px-3 py-2">
            <IndexBadge data={data} dark />
            <span className="flex items-center gap-3">
              <MarketStatus data={data} dark />
              <span className="font-ui text-[11px] text-[#9aa0ad]">Updated {fmtGmt(data.generatedAt)}</span>
            </span>
          </div>
          <HeatmapCanvas stocks={data.stocks} period="d1" height={mobile ? 340 : 320} compact linkTo="/markets/gse-heatmap" />
          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#1b1d23] px-3 py-1.5">
            <Legend period="d1" />
            <span className="font-ui text-[10px] text-[#9aa0ad]">1-day change · tile size = market cap · data may be delayed</span>
          </div>
        </>
      ) : (
        <Link to="/markets/gse-heatmap" className="flex h-[320px] items-center justify-center bg-[#262931] font-ui text-sm text-[#c9ccd4]">Loading market map…</Link>
      )}
    </section>
  );
};
