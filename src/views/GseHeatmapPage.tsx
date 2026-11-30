"use client";
import { Link } from "react-router-dom";
import { Header } from "@/components/Header";
import Footer from "@/components/Footer";
import GseHeatmap from "@/components/markets/GseHeatmap";
import type { HeatPayload } from "@/lib/gseHeatmapTypes";

const GseHeatmapPage = ({ initial }: { initial?: HeatPayload | null }) => (
  <div className="min-h-screen bg-white">
    <Header />
    <main className="mx-auto max-w-[1280px] px-3 py-6 md:px-6">
      <div className="mb-3 border-b border-[#E3120B] pb-3">
        <p className="text-xs uppercase tracking-wide text-[#5B5B5B]">
          <Link to="/markets-data" className="hover:underline">Markets &amp; Data</Link> · <Link to="/markets/gse" className="hover:underline">GSE</Link>
        </p>
        <h1 className="section-label text-base">GSE heat map</h1>
      </div>
      <p className="mb-4 max-w-[860px] font-serif text-[17px] leading-[1.55] text-[#5B5B5B]">
        Every stock on the Ghana Stock Exchange, grouped by sector, sized by market value and coloured by how far its price has moved.
        Hover or tap a tile for details, switch the period, or pick a sector. During trading hours (Monday to Friday, 10:00 to 15:00 GMT) the map refreshes every minute.
      </p>
      <nav className="mb-3 flex gap-4 font-ui text-[12px]">
        <Link to="/markets/gse" className="text-[#E3120B] underline">All GSE prices</Link>
        <Link to="/markets/forex" className="text-[#E3120B] underline">Forex</Link>
        <Link to="/markets/rates" className="text-[#E3120B] underline">Interest rates</Link>
      </nav>
      <GseHeatmap initial={initial} />
    </main>
    <Footer />
  </div>
);

export default GseHeatmapPage;
