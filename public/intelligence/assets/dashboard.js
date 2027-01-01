(function () {
  "use strict";

  const COLORS = {
    blue: "#0F5499",
    red: "#E3120B",
    emerald: "#1A7F37",
    amber: "#D97706",
    plum: "#6D28D9",
    teal: "#0891B2",
    slate: "#5B5B5B",
    softBlue: "#3B82F6",
    alertRed: "#C8332B",
    grid: "#ECECE8",
    axis: "#8A8A84",
  };

  const PALETTE = [COLORS.blue, COLORS.red, COLORS.emerald, COLORS.amber, COLORS.plum, COLORS.teal, COLORS.slate];

  function esc(s) {
    if (s === null || s === undefined) return "";
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function fmtNum(v, dec) {
    if (v === null || v === undefined || Number.isNaN(Number(v))) return "—";
    const d = dec === undefined ? 0 : dec;
    return Number(v).toLocaleString("en-GB", { minimumFractionDigits: d, maximumFractionDigits: d });
  }

  function fmtGhs(v, dec) {
    if (v === null || v === undefined || Number.isNaN(Number(v))) return "—";
    return "GHS " + fmtNum(v, dec === undefined ? 2 : dec);
  }

  function fmtPct(v, dec) {
    if (v === null || v === undefined || Number.isNaN(Number(v))) return "—";
    const d = dec === undefined ? 1 : dec;
    return fmtNum(v, d) + "%";
  }

  function watermarkGraphic() {
    return [
      {
        type: "text",
        right: 14,
        bottom: 6,
        z: 10,
        silent: true,
        style: {
          text: "StatsGH Intelligence",
          fill: "rgba(13, 13, 13, 0.22)",
          font: "700 11px 'StatsGH Sans', 'Libre Franklin', system-ui, sans-serif",
        },
      },
    ];
  }

  function baseGrid(extra) {
    return Object.assign({ left: 54, right: 20, top: 34, bottom: 42, containLabel: true }, extra || {});
  }

  function baseTooltip(formatter) {
    return {
      trigger: "axis",
      backgroundColor: "#11151C",
      borderColor: "#11151C",
      textStyle: { color: "#FFFFFF", fontSize: 12, fontFamily: "'StatsGH Sans', system-ui, sans-serif" },
      formatter: formatter,
    };
  }

  function showToast(msg) {
    let el = document.getElementById("sgh-toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "sgh-toast";
      el.className = "sgh-toast";
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove("show"), 2400);
  }

  function openGateModal() {
    const m = document.getElementById("sgh-gate-modal");
    if (m) m.classList.add("open");
  }

  function closeGateModal() {
    const m = document.getElementById("sgh-gate-modal");
    if (m) m.classList.remove("open");
  }

  class StatsGHDashboard {
    constructor(root) {
      this.root = root;
      this.baseUrl = root.getAttribute("data-base-url") || "./data";
      this.logoUrl = root.getAttribute("data-logo-url") || "./assets/statsgh-logo.png";
      this.standalone = root.getAttribute("data-standalone") === "true";
      this.cache = {};
      this.charts = new Map();
      this.activeTab = "markets";
      this.state = {
        cpiRange: "all",
        fxPair: "USDGHS",
        macroToggle: "gdp",
        procYear: "all",
        foodCommodity: "Maize",
        foodRegion: "All",
        mofaCommodity: "White Maize",
        pbciMetric: "index",
        pbciGroup: "All",
        pbciCompare: "Cement",
        healthTable: "top",
        housingBedMetric: "Rent",
        housingAreaMetric: "Rent",
        companySector: "All",
      };
      this._resizeHandler = () => {
        this.charts.forEach((c) => {
          try { c.resize(); } catch (_) {}
        });
      };
      window.addEventListener("resize", this._resizeHandler);
    }

    async fetchJson(file) {
      if (this.cache[file]) return this.cache[file];
      const res = await fetch(this.baseUrl + "/" + file);
      if (!res.ok) throw new Error("Failed to load " + file + " (" + res.status + ")");
      const data = await res.json();
      this.cache[file] = data;
      return data;
    }

    disposeCharts() {
      this.charts.forEach((c) => {
        try { c.dispose(); } catch (_) {}
      });
      this.charts.clear();
    }

    mountChart(domId, option) {
      const el = document.getElementById(domId);
      if (!el || typeof window.echarts === "undefined") return null;
      if (this.charts.has(domId)) {
        try { this.charts.get(domId).dispose(); } catch (_) {}
      }
      const chart = window.echarts.init(el, null, { renderer: "canvas" });
      const finalOpt = Object.assign({ animationDuration: 350, color: PALETTE }, option);
      finalOpt.graphic = (finalOpt.graphic || []).concat(watermarkGraphic());
      chart.setOption(finalOpt);
      this.charts.set(domId, chart);
      return chart;
    }

    downloadChartPng(domId, filename) {
      const chart = this.charts.get(domId);
      if (!chart) return;
      const url = chart.getDataURL({ type: "png", pixelRatio: 2, backgroundColor: "#FFFFFF" });
      const a = document.createElement("a");
      a.href = url;
      a.download = (filename || domId) + "-statsgh.png";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      showToast("Chart downloaded as PNG");
    }

    copyChartLink(anchorId) {
      const url = window.location.origin + window.location.pathname + "#" + this.activeTab + "/" + anchorId;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(() => showToast("Share link copied to clipboard")).catch(() => showToast("Link: #" + this.activeTab + "/" + anchorId));
      } else {
        showToast("Link: #" + this.activeTab + "/" + anchorId);
      }
    }

    cardHtml(cfg) {
      const tallClass = cfg.tall ? " sgh-chart-box-tall" : "";
      const sourceLink = cfg.sourceUrl
        ? '<a href="' + esc(cfg.sourceUrl) + '" target="_blank" rel="noopener noreferrer">' + esc(cfg.source) + "</a>"
        : esc(cfg.source);
      return (
        '<article class="sgh-card" id="' + esc(cfg.id) + '">' +
        '  <div class="sgh-card-head">' +
        '    <div>' +
        '      <h3 class="sgh-card-title">' + esc(cfg.title) + "</h3>" +
        '      <p class="sgh-card-sub">' + esc(cfg.subtitle) + "</p>" +
        "    </div>" +
        (cfg.controlsHtml ? '    <div class="sgh-controls">' + cfg.controlsHtml + "</div>" : "") +
        "  </div>" +
        '  <div class="sgh-insight"><strong>What this shows:</strong> ' + esc(cfg.insight) + "</div>" +
        '  <div class="sgh-chart-wrap"><div id="chart-' + esc(cfg.id) + '" class="sgh-chart-box' + tallClass + '"></div></div>' +
        '  <div class="sgh-card-foot">' +
        "    <div>Source: " + sourceLink + (cfg.licence ? " · " + esc(cfg.licence) : "") + " · Updated: " + esc(cfg.updated) + "</div>" +
        '    <div class="sgh-card-actions">' +
        '      <button type="button" class="sgh-action-btn" data-share="' + esc(cfg.id) + '">Share link</button>' +
        '      <button type="button" class="sgh-action-btn" data-png="chart-' + esc(cfg.id) + '" data-file="' + esc(cfg.id) + '">Download PNG</button>' +
        "    </div>" +
        "  </div>" +
        "</article>"
      );
    }

    bindCardActions(container) {
      container.querySelectorAll("[data-png]").forEach((btn) => {
        btn.addEventListener("click", () => {
          this.downloadChartPng(btn.getAttribute("data-png"), btn.getAttribute("data-file"));
        });
      });
      container.querySelectorAll("[data-share]").forEach((btn) => {
        btn.addEventListener("click", () => {
          this.copyChartLink(btn.getAttribute("data-share"));
        });
      });
      container.querySelectorAll("[data-open-gate]").forEach((btn) => {
        btn.addEventListener("click", openGateModal);
      });
    }

    renderSortableTable(containerId, columns, rows, opts) {
      const wrap = document.getElementById(containerId);
      if (!wrap) return;
      const options = opts || {};
      let sortCol = options.defaultSort || null;
      let sortDir = options.defaultDir || "desc";
      let query = "";
      let filterVal = "All";

      const draw = () => {
        let filtered = rows.filter((r) => {
          if (options.filterKey && filterVal !== "All" && String(r[options.filterKey]) !== filterVal) return false;
          if (!query) return true;
          const q = query.toLowerCase();
          return columns.some((c) => String(r[c.key] || "").toLowerCase().includes(q));
        });
        if (sortCol) {
          filtered = filtered.slice().sort((a, b) => {
            const av = a[sortCol];
            const bv = b[sortCol];
            if (av === null || av === undefined) return 1;
            if (bv === null || bv === undefined) return -1;
            if (typeof av === "number" && typeof bv === "number") {
              return sortDir === "asc" ? av - bv : bv - av;
            }
            return sortDir === "asc" ? String(av).localeCompare(String(bv)) : String(bv).localeCompare(String(av));
          });
        }
        const limit = options.limit || 50;
        const shown = filtered.slice(0, limit);
        const tbody = wrap.querySelector("tbody");
        const countEl = wrap.querySelector("[data-table-count]");
        if (countEl) countEl.textContent = "Showing " + shown.length + " of " + filtered.length + " records";
        tbody.innerHTML = shown
          .map((r) => {
            return (
              "<tr>" +
              columns
                .map((c) => {
                  const val = c.render ? c.render(r[c.key], r) : esc(r[c.key] === null || r[c.key] === undefined ? "—" : r[c.key]);
                  return '<td class="' + (c.num ? "num" : "") + '">' + val + "</td>";
                })
                .join("") +
              "</tr>"
            );
          })
          .join("");
      };

      const filterOptions = options.filterKey
        ? ["All"].concat(Array.from(new Set(rows.map((r) => String(r[options.filterKey] || "")).filter(Boolean))).sort())
        : [];

      wrap.innerHTML =
        '<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;padding:12px 20px 8px;">' +
        '  <div class="sgh-controls">' +
        '    <input type="search" class="sgh-input" placeholder="' + esc(options.searchPlaceholder || "Search table…") + '" data-table-search />' +
        (filterOptions.length
          ? '<select class="sgh-select" data-table-filter>' +
            filterOptions.map((o) => '<option value="' + esc(o) + '">' + esc(options.filterLabel ? options.filterLabel + ": " + o : o) + "</option>").join("") +
            "</select>"
          : "") +
        "  </div>" +
        '  <div style="font-size:12px;color:#6B7280;" data-table-count></div>' +
        "</div>" +
        '<div class="sgh-table-wrap"><table class="sgh-table"><thead><tr>' +
        columns
          .map(
            (c) =>
              '<th class="' +
              (c.num ? "num" : "") +
              '" data-sort="' +
              esc(c.key) +
              '">' +
              esc(c.label) +
              (sortCol === c.key ? (sortDir === "asc" ? " ▲" : " ▼") : "") +
              "</th>"
          )
          .join("") +
        "</tr></thead><tbody></tbody></table></div>";

      wrap.querySelector("[data-table-search]").addEventListener("input", (e) => {
        query = e.target.value.trim();
        draw();
      });
      const filt = wrap.querySelector("[data-table-filter]");
      if (filt) {
        filt.addEventListener("change", (e) => {
          filterVal = e.target.value;
          draw();
        });
      }
      wrap.querySelectorAll("th[data-sort]").forEach((th) => {
        th.addEventListener("click", () => {
          const k = th.getAttribute("data-sort");
          if (sortCol === k) sortDir = sortDir === "asc" ? "desc" : "asc";
          else {
            sortCol = k;
            sortDir = "desc";
          }
          wrap.querySelectorAll("th[data-sort]").forEach((h) => {
            const hk = h.getAttribute("data-sort");
            const colObj = columns.find((c) => c.key === hk);
            h.textContent = colObj.label + (sortCol === hk ? (sortDir === "asc" ? " ▲" : " ▼") : "");
          });
          draw();
        });
      });
      draw();
    }

    async init() {
      const meta = await this.fetchJson("meta.json");
      this.meta = meta;

      // Parse initial hash
      const hash = (window.location.hash || "").replace(/^#/, "");
      const parts = hash.split("/");
      const validTabs = meta.domains.map((d) => d.id);
      if (parts[0] && validTabs.includes(parts[0])) {
        this.activeTab = parts[0];
      }
      this.pendingAnchor = parts[1] || null;

      this.renderShell(meta);
      await this.switchTab(this.activeTab, false);

      window.addEventListener("hashchange", () => {
        const h = (window.location.hash || "").replace(/^#/, "").split("/");
        if (h[0] && validTabs.includes(h[0]) && h[0] !== this.activeTab) {
          this.switchTab(h[0], false);
        }
      });
    }

    renderShell(meta) {
      const masthead = this.standalone
        ? '<header class="sgh-masthead"><div class="sgh-masthead-inner">' +
          '  <a class="sgh-brand" href="https://www.statsgh.com" target="_blank" rel="noopener noreferrer">' +
          '    <img src="' + esc(this.logoUrl) + '" alt="StatsGH" />' +
          '    <span class="sgh-brand-badge">Intelligence</span>' +
          "  </a>" +
          '  <div class="sgh-masthead-right">' +
          '    <span class="sgh-masthead-updated">Updated ' + esc(meta.generated_at_london) + "</span>" +
          '    <button type="button" class="sgh-cta-btn" data-open-gate>Get the full data (coming soon)</button>' +
          "  </div>" +
          "</div></header>"
        : "";

      const kpisHtml = meta.hero_kpis
        .map(
          (k) =>
            '<button type="button" class="sgh-kpi-card" data-jump-tab="' + esc(k.tab) + '">' +
            '  <div class="sgh-kpi-label">' + esc(k.label) + "</div>" +
            '  <div class="sgh-kpi-val">' + esc(k.value) + "</div>" +
            '  <div class="sgh-kpi-sub">' + esc(k.sub) + "</div>" +
            "</button>"
        )
        .join("");

      const tabsHtml = meta.domains
        .map(
          (d) =>
            '<button type="button" class="sgh-tab-btn" role="tab" data-tab="' +
            esc(d.id) +
            '" aria-selected="' +
            (d.id === this.activeTab ? "true" : "false") +
            '">' +
            esc(d.label) +
            "</button>"
        )
        .join("");

      const footer = this.standalone
        ? '<footer class="sgh-footer"><div class="sgh-footer-inner">' +
          "  <div><strong>StatsGH Intelligence</strong> · Independent Ghana Economic &amp; Public Data Terminal · All figures in GHS unless stated.</div>" +
          "  <div>Times reported in Europe/London (GMT) / Africa/Accra (GMT) · Built from verified official and open datasets.</div>" +
          "</div></footer>"
        : "";

      this.root.innerHTML =
        masthead +
        '<section class="sgh-hero"><div class="sgh-hero-inner">' +
        '  <div class="sgh-hero-top">' +
        "    <div>" +
        '      <div class="sgh-rubric"><span class="sgh-rubric-bar"></span>StatsGH Intelligence · Ghana Data Terminal</div>' +
        "      <h1>Ghana&#8217;s economy, prices and public spending &#8212; in numbers.</h1>" +
        '      <p class="sgh-hero-sub">Seven verified Ghanaian datasets &#8212; spanning macro markets, GHANEPS public procurement, 44-market food prices, GSS building costs, NHIS tariffs, housing asking prices and listed company filings &#8212; brought together in one interactive workspace.</p>' +
        "    </div>" +
        '    <div class="sgh-hero-meta">' +
        "      <span>Last refreshed: " + esc(meta.generated_at_london) + "</span>" +
        '      <button type="button" class="sgh-cta-btn sgh-cta-btn-outline" data-open-gate>Get the full data: sign up (coming soon)</button>' +
        "    </div>" +
        "  </div>" +
        '  <div class="sgh-kpi-grid">' + kpisHtml + "</div>" +
        "</div></section>" +
        '<nav class="sgh-tabs-bar" aria-label="Dashboard topics"><div class="sgh-tabs-inner" role="tablist">' + tabsHtml + "</div></nav>" +
        '<main class="sgh-main" id="sgh-tab-content"></main>' +
        footer +
        '<div id="sgh-gate-modal" class="sgh-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="sgh-modal-title">' +
        '  <div class="sgh-modal">' +
        '    <div class="sgh-rubric"><span class="sgh-rubric-bar"></span>Full Dataset Access</div>' +
        '    <h3 id="sgh-modal-title">Get the full data: sign up (coming soon)</h3>' +
        "    <p>Headline figures and interactive charts on StatsGH Intelligence are free to explore and download as PNGs. Full underlying CSV and Excel workbooks &#8212; including the 8,959 GHANEPS awards, 44-market World Bank food estimates, 551 NHIS medicines and GSE company filings &#8212; will be available to registered readers via email sign-up shortly.</p>" +
        '    <p style="font-size:12px;color:#6B7280;">Email registration is currently being deployed on statsgh.com. Check back soon or follow @StatsGH for launch alerts.</p>' +
        '    <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:16px;">' +
        '      <button type="button" class="sgh-cta-btn" id="sgh-modal-close">Close</button>' +
        "    </div>" +
        "  </div>" +
        "</div>";

      this.root.querySelectorAll("[data-tab]").forEach((btn) => {
        btn.addEventListener("click", () => this.switchTab(btn.getAttribute("data-tab"), true));
      });
      this.root.querySelectorAll("[data-jump-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
          this.switchTab(btn.getAttribute("data-jump-tab"), true);
          const nav = this.root.querySelector(".sgh-tabs-bar");
          if (nav) nav.scrollIntoView({ behavior: "smooth", block: "start" });
        });
      });
      this.root.querySelectorAll("[data-open-gate]").forEach((btn) => {
        btn.addEventListener("click", openGateModal);
      });
      const closeBtn = document.getElementById("sgh-modal-close");
      const backdrop = document.getElementById("sgh-gate-modal");
      if (closeBtn) closeBtn.addEventListener("click", closeGateModal);
      if (backdrop) {
        backdrop.addEventListener("click", (e) => {
          if (e.target === backdrop) closeGateModal();
        });
      }
    }

    async switchTab(tabId, updateHash) {
      this.activeTab = tabId;
      this.disposeCharts();
      this.root.querySelectorAll("[data-tab]").forEach((btn) => {
        btn.setAttribute("aria-selected", btn.getAttribute("data-tab") === tabId ? "true" : "false");
      });
      if (updateHash) {
        try { history.replaceState(null, "", "#" + tabId); } catch (_) {}
      }
      const main = document.getElementById("sgh-tab-content");
      main.innerHTML = '<div style="padding:48px 0;text-align:center;color:#6B7280;">Loading dataset…</div>';

      try {
        if (tabId === "markets") await this.renderMarkets(main);
        else if (tabId === "procurement") await this.renderProcurement(main);
        else if (tabId === "food") await this.renderFood(main);
        else if (tabId === "construction") await this.renderConstruction(main);
        else if (tabId === "healthcare") await this.renderHealthcare(main);
        else if (tabId === "housing") await this.renderHousing(main);
        else if (tabId === "companies") await this.renderCompanies(main);
        else if (tabId === "methods") await this.renderMethods(main);

        if (tabId !== "methods") {
          main.insertAdjacentHTML(
            "beforeend",
            '<div class="sgh-gate-banner">' +
            "  <div>" +
            "    <h3>Need the underlying spreadsheets and granular records?</h3>" +
            "    <p>Charts on this dashboard use verified aggregated series. Full dataset downloads (CSV &amp; XLSX) with source documentation and QA flags are reserved for registered StatsGH Intelligence members.</p>" +
            "  </div>" +
            '  <button type="button" class="sgh-cta-btn sgh-cta-btn-outline" data-open-gate>Get the full data: sign up (coming soon)</button>' +
            "</div>"
          );
        }
        this.bindCardActions(main);
        if (this.pendingAnchor) {
          const target = document.getElementById(this.pendingAnchor);
          if (target) target.scrollIntoView({ behavior: "smooth" });
          this.pendingAnchor = null;
        }
      } catch (err) {
        main.innerHTML = '<div class="sgh-callout sgh-callout-red">Could not load this section: ' + esc(err.message) + "</div>";
      }
    }

    // =========================================================================
    // TAB 1: MARKETS, MONEY & MACRO
    // =========================================================================
    async renderMarkets(main) {
      const d = await this.fetchJson("markets_macro.json");
      const k = d.kpis;
      const commStrip = d.commodities_latest
        .map((c) => {
          const labelMap = { cocoa: "Cocoa", oil_brent: "Brent Crude", oil_wti: "WTI Crude", gold: "Gold" };
          const unitMap = { per_tonne: "USD / tonne", per_barrel: "USD / barrel", per_oz: "USD / oz" };
          return (
            '<div class="sgh-mini-kpi">' +
            '  <div class="sgh-mini-kpi-label">' + esc(labelMap[c.commodity] || c.commodity) + "</div>" +
            '  <div class="sgh-mini-kpi-val">USD ' + fmtNum(c.price, 2) + "</div>" +
            '  <div class="sgh-mini-kpi-note">' + esc(unitMap[c.unit] || c.unit) + " · " + esc((c.fetched_at || "").slice(0, 10)) + "</div>" +
            "</div>"
          );
        })
        .join("");

      main.innerHTML =
        '<div class="sgh-section-head"><div>' +
        '  <div class="sgh-rubric"><span class="sgh-rubric-bar"></span>Macroeconomy &amp; Financial Markets</div>' +
        '  <h2 class="sgh-section-title">Markets, Money &amp; Macroeconomy</h2>' +
        '  <p class="sgh-section-desc">Inflation, Bank of Ghana interest rates, interbank exchange rates, Ghana Stock Exchange indices and key export commodities.</p>' +
        "</div></div>" +
        '<div class="sgh-mini-kpis">' +
        '  <div class="sgh-mini-kpi"><div class="sgh-mini-kpi-label">Headline CPI</div><div class="sgh-mini-kpi-val">' + fmtPct(k.latest_cpi_pct, 1) + '</div><div class="sgh-mini-kpi-note">YoY · ' + esc(k.latest_cpi_month) + "</div></div>" +
        '  <div class="sgh-mini-kpi"><div class="sgh-mini-kpi-label">BoG Policy Rate</div><div class="sgh-mini-kpi-val">' + fmtPct(k.policy_rate_pct, 1) + '</div><div class="sgh-mini-kpi-note">Effective ' + esc(k.policy_rate_date) + "</div></div>" +
        '  <div class="sgh-mini-kpi"><div class="sgh-mini-kpi-label">91-Day T-Bill</div><div class="sgh-mini-kpi-val">' + fmtPct(k.tbill_91_pct, 2) + '</div><div class="sgh-mini-kpi-note">End-' + esc(k.tbill_month) + "</div></div>" +
        '  <div class="sgh-mini-kpi"><div class="sgh-mini-kpi-label">USD / GHS</div><div class="sgh-mini-kpi-val">' + fmtGhs(k.latest_usd_ghs, 2) + '</div><div class="sgh-mini-kpi-note">GBP ' + fmtNum(k.latest_gbp_ghs, 2) + " · EUR " + fmtNum(k.latest_eur_ghs, 2) + "</div></div>" +
        '  <div class="sgh-mini-kpi"><div class="sgh-mini-kpi-label">GSE Composite</div><div class="sgh-mini-kpi-val">' + fmtNum(k.gse_ci, 1) + '</div><div class="sgh-mini-kpi-note">As of ' + esc(k.gse_date) + "</div></div>" +
        "</div>" +
        '<div class="sgh-grid-2">' +
        this.cardHtml({
          id: "markets-cpi",
          title: "Ghana Headline Inflation (CPI)",
          subtitle: "Monthly year-on-year percentage change, 2015–Nov 2026",
          insight: "Consumer inflation has cooled dramatically from its late-2022 peak above 50% down to " + fmtPct(k.latest_cpi_pct, 1) + " in " + k.latest_cpi_month + ".",
          source: "Ghana Statistical Service & IMF",
          sourceUrl: "https://statsghana.gov.gh/",
          updated: "1 Jan 2027",
          controlsHtml:
            '<div class="sgh-pill-group" data-cpi-range>' +
            '  <button type="button" class="sgh-pill active" data-val="all">2015–26</button>' +
            '  <button type="button" class="sgh-pill" data-val="2020">2020–26</button>' +
            '  <button type="button" class="sgh-pill" data-val="2023">2023–26</button>' +
            "</div>",
        }) +
        this.cardHtml({
          id: "markets-rates",
          title: "Bank of Ghana Policy Rate vs Treasury Bill Yields",
          subtitle: "Monthly 91-day, 182-day & 364-day T-bill interest rates (%) and MPC policy rate, 2020–Dec 2026",
          insight: "Treasury bill yields fell sharply alongside disinflation, with the 91-day rate ending December 2026 at " + fmtPct(k.tbill_91_pct, 2) + " against a " + fmtPct(k.policy_rate_pct, 1) + " policy rate.",
          source: "Bank of Ghana",
          sourceUrl: "https://www.bog.gov.gh/",
          updated: "1 Jan 2027",
        }) +
        "</div>" +
        '<div class="sgh-grid-2">' +
        this.cardHtml({
          id: "markets-fx",
          title: "Cedi Daily Interbank Exchange Rate",
          subtitle: "Bank of Ghana daily mid-rate (GHS per foreign unit), Oct–Dec 2026",
          insight: "The cedi closed 2026 at GHS " + fmtNum(k.latest_usd_ghs, 2) + " per US dollar, GHS " + fmtNum(k.latest_gbp_ghs, 2) + " per pound sterling and GHS " + fmtNum(k.latest_eur_ghs, 2) + " per euro.",
          source: "Bank of Ghana Daily Interbank FX",
          sourceUrl: "https://www.bog.gov.gh/treasury-and-the-markets/daily-interbank-fx-rates/",
          updated: "1 Jan 2027",
          controlsHtml:
            '<div class="sgh-pill-group" data-fx-pair>' +
            '  <button type="button" class="sgh-pill active" data-val="USDGHS">USD/GHS</button>' +
            '  <button type="button" class="sgh-pill" data-val="GBPGHS">GBP/GHS</button>' +
            '  <button type="button" class="sgh-pill" data-val="EURGHS">EUR/GHS</button>' +
            "</div>",
        }) +
        this.cardHtml({
          id: "markets-gse",
          title: "Ghana Stock Exchange Indices",
          subtitle: "Month-end GSE Composite Index (GSE-CI) & Financial Stock Index (GSE-FSI), Jul 2023–Dec 2026",
          insight: "The GSE Composite Index has surged past 13,600 points, lifting total equity market capitalisation to GHS " + fmtNum(k.gse_mcap_m, 0) + " million.",
          source: "Ghana Stock Exchange",
          sourceUrl: "https://gse.com.gh/",
          updated: "1 Jan 2027",
        }) +
        "</div>" +
        '<div class="sgh-grid-1">' +
        this.cardHtml({
          id: "markets-gdp-debt",
          title: "Real GDP Growth & Public Debt Trajectory",
          subtitle: "Switch between quarterly GSS real GDP growth (%) and annual IMF public debt (% of GDP, includes projections)",
          insight: "Quarterly real GDP growth reached " + fmtPct(k.latest_gdp_q_pct, 1) + " in the latest GSS quarter (" + k.latest_gdp_q_period + "), while IMF debt projections track post-restructuring consolidation.",
          source: "Ghana Statistical Service & IMF World Economic Outlook",
          sourceUrl: "https://statsghana.gov.gh/",
          updated: "1 Jan 2027",
          controlsHtml:
            '<div class="sgh-pill-group" data-macro-toggle>' +
            '  <button type="button" class="sgh-pill active" data-val="gdp">Quarterly GDP Growth (%)</button>' +
            '  <button type="button" class="sgh-pill" data-val="debt">IMF Public Debt (% of GDP)</button>' +
            "</div>",
        }) +
        "</div>" +
        '<div class="sgh-mini-kpis">' + commStrip + "</div>" +
        '<article class="sgh-card" id="markets-gse-table">' +
        '  <div class="sgh-card-head"><div><h3 class="sgh-card-title">Ghana Stock Exchange — Latest Equities Snapshot</h3><p class="sgh-card-sub">39 listed equities as of ' + esc(k.gse_date) + " · Click any column header to sort</p></div></div>" +
        '  <div id="gse-stocks-table-mount"></div>' +
        '  <div class="sgh-card-foot"><div>Source: Ghana Stock Exchange via StatsGH database · Prices in GHS</div><div>Updated: 1 Jan 2027</div></div>' +
        "</article>";

      const drawCpi = (range) => {
        const filtered = d.cpi_monthly.filter((r) => range === "all" || r.month >= range + "-01");
        this.mountChart("chart-markets-cpi", {
          grid: baseGrid(),
          tooltip: baseTooltip((params) => {
            const p = params[0];
            return "<strong>" + p.axisValue + "</strong><br/>Headline CPI: <strong>" + fmtPct(p.value, 1) + "</strong>";
          }),
          xAxis: { type: "category", data: filtered.map((r) => r.month), axisLine: { lineStyle: { color: COLORS.axis } }, axisLabel: { fontSize: 11 } },
          yAxis: { type: "value", name: "% YoY", splitLine: { lineStyle: { color: COLORS.grid } }, axisLabel: { formatter: "{value}%" } },
          series: [
            {
              name: "Headline CPI",
              type: "line",
              data: filtered.map((r) => r.value),
              smooth: 0.15,
              showSymbol: false,
              lineStyle: { width: 2.5, color: COLORS.red },
              areaStyle: { color: "rgba(227, 18, 11, 0.08)" },
            },
          ],
        });
      };
      drawCpi("all");
      main.querySelectorAll("[data-cpi-range] button").forEach((b) => {
        b.addEventListener("click", () => {
          main.querySelectorAll("[data-cpi-range] button").forEach((x) => x.classList.remove("active"));
          b.classList.add("active");
          drawCpi(b.getAttribute("data-val"));
        });
      });

      // Rates chart (map policy rate onto tbill months as step line)
      const polSorted = d.policy_rates.slice().sort((a, b) => a.date.localeCompare(b.date));
      const polMapped = d.tbill_months.map((m) => {
        let cur = null;
        for (let i = 0; i < polSorted.length; i++) {
          if (polSorted[i].date.slice(0, 7) <= m) cur = polSorted[i].rate;
        }
        return cur;
      });
      this.mountChart("chart-markets-rates", {
        grid: baseGrid({ top: 44 }),
        legend: { top: 4, left: 0, textStyle: { fontSize: 11 } },
        tooltip: baseTooltip(),
        xAxis: { type: "category", data: d.tbill_months, axisLabel: { fontSize: 11 } },
        yAxis: { type: "value", name: "%", splitLine: { lineStyle: { color: COLORS.grid } }, axisLabel: { formatter: "{value}%" } },
        series: [
          { name: "BoG Policy Rate", type: "line", step: "end", data: polMapped, showSymbol: false, lineStyle: { width: 2.5, color: COLORS.red, type: "dashed" } },
          { name: "91-day T-bill", type: "line", data: d.tbill_monthly["91"], showSymbol: false, lineStyle: { width: 2, color: COLORS.blue } },
          { name: "182-day T-bill", type: "line", data: d.tbill_monthly["182"], showSymbol: false, lineStyle: { width: 1.8, color: COLORS.emerald } },
          { name: "364-day T-bill", type: "line", data: d.tbill_monthly["364"], showSymbol: false, lineStyle: { width: 1.8, color: COLORS.amber } },
        ],
      });

      const drawFx = (pair) => {
        const vals = d.fx_daily[pair] || [];
        const clean = vals.filter((v) => v !== null);
        const minV = Math.floor((Math.min.apply(null, clean) - 0.3) * 10) / 10;
        const maxV = Math.ceil((Math.max.apply(null, clean) + 0.3) * 10) / 10;
        this.mountChart("chart-markets-fx", {
          grid: baseGrid(),
          tooltip: baseTooltip((params) => {
            const p = params[0];
            return "<strong>" + p.axisValue + "</strong><br/>" + pair + ": <strong>GHS " + fmtNum(p.value, 4) + "</strong>";
          }),
          xAxis: { type: "category", data: d.fx_dates, axisLabel: { fontSize: 11 } },
          yAxis: { type: "value", min: minV, max: maxV, name: "GHS", splitLine: { lineStyle: { color: COLORS.grid } } },
          series: [
            {
              name: pair,
              type: "line",
              data: vals,
              showSymbol: false,
              lineStyle: { width: 2.5, color: COLORS.blue },
              areaStyle: { color: "rgba(15, 84, 153, 0.09)" },
            },
          ],
        });
      };
      drawFx("USDGHS");
      main.querySelectorAll("[data-fx-pair] button").forEach((b) => {
        b.addEventListener("click", () => {
          main.querySelectorAll("[data-fx-pair] button").forEach((x) => x.classList.remove("active"));
          b.classList.add("active");
          drawFx(b.getAttribute("data-val"));
        });
      });

      this.mountChart("chart-markets-gse", {
        grid: baseGrid({ top: 44 }),
        legend: { top: 4, left: 0, textStyle: { fontSize: 11 } },
        tooltip: baseTooltip(),
        xAxis: { type: "category", data: d.gse_index_monthly.map((r) => r.month), axisLabel: { fontSize: 11 } },
        yAxis: [
          { type: "value", name: "GSE-CI", splitLine: { lineStyle: { color: COLORS.grid } } },
          { type: "value", name: "GSE-FSI", splitLine: { show: false } },
        ],
        series: [
          { name: "GSE Composite (GSE-CI)", type: "line", yAxisIndex: 0, data: d.gse_index_monthly.map((r) => r.gse_ci), showSymbol: false, lineStyle: { width: 2.5, color: COLORS.emerald }, areaStyle: { color: "rgba(26, 127, 55, 0.08)" } },
          { name: "Financial Stock (GSE-FSI)", type: "line", yAxisIndex: 1, data: d.gse_index_monthly.map((r) => r.gse_fsi), showSymbol: false, lineStyle: { width: 2, color: COLORS.blue } },
        ],
      });

      const drawMacro = (mode) => {
        if (mode === "gdp") {
          this.mountChart("chart-markets-gdp-debt", {
            grid: baseGrid(),
            tooltip: baseTooltip((params) => {
              const p = params[0];
              return "<strong>" + p.axisValue + "</strong><br/>Quarterly Real GDP Growth: <strong>" + fmtPct(p.value, 1) + "</strong>";
            }),
            xAxis: { type: "category", data: d.gdp_quarterly.map((r) => r.period.slice(0, 7)), axisLabel: { fontSize: 11 } },
            yAxis: { type: "value", name: "% YoY", splitLine: { lineStyle: { color: COLORS.grid } }, axisLabel: { formatter: "{value}%" } },
            series: [
              {
                name: "Real GDP Growth (%)",
                type: "bar",
                data: d.gdp_quarterly.map((r) => ({
                  value: r.value,
                  itemStyle: { color: r.value >= 0 ? COLORS.blue : COLORS.red },
                })),
              },
            ],
          });
        } else {
          this.mountChart("chart-markets-gdp-debt", {
            grid: baseGrid(),
            tooltip: baseTooltip((params) => {
              const p = params[0];
              const row = d.imf_debt_annual[p.dataIndex];
              return "<strong>" + p.axisValue + (row.is_projection ? " (IMF projection)" : "") + "</strong><br/>Public Debt: <strong>" + fmtPct(p.value, 1) + " of GDP</strong>";
            }),
            xAxis: { type: "category", data: d.imf_debt_annual.map((r) => r.period.slice(0, 4)), axisLabel: { fontSize: 11 } },
            yAxis: { type: "value", name: "% of GDP", splitLine: { lineStyle: { color: COLORS.grid } }, axisLabel: { formatter: "{value}%" } },
            series: [
              {
                name: "Gross Public Debt (% of GDP)",
                type: "bar",
                data: d.imf_debt_annual.map((r) => ({
                  value: r.value,
                  itemStyle: { color: r.is_projection ? "#93C5FD" : COLORS.blue },
                })),
              },
            ],
          });
        }
      };
      drawMacro("gdp");
      main.querySelectorAll("[data-macro-toggle] button").forEach((b) => {
        b.addEventListener("click", () => {
          main.querySelectorAll("[data-macro-toggle] button").forEach((x) => x.classList.remove("active"));
          b.classList.add("active");
          drawMacro(b.getAttribute("data-val"));
        });
      });

      this.renderSortableTable(
        "gse-stocks-table-mount",
        [
          { key: "symbol", label: "Ticker", render: (v) => "<strong>" + esc(v) + "</strong>" },
          { key: "name", label: "Company" },
          { key: "sector", label: "Sector" },
          { key: "close", label: "Close (GHS)", num: true, render: (v) => fmtNum(v, 2) },
          {
            key: "ytd_pct",
            label: "2026 YTD",
            num: true,
            render: (v) => {
              if (v === null || v === undefined) return "—";
              const cls = v > 0 ? "sgh-badge-green" : v < 0 ? "sgh-badge-red" : "sgh-badge-gray";
              return '<span class="sgh-badge ' + cls + '">' + (v > 0 ? "+" : "") + fmtPct(v, 1) + "</span>";
            },
          },
          { key: "year_high", label: "52w High", num: true, render: (v) => fmtNum(v, 2) },
          { key: "year_low", label: "52w Low", num: true, render: (v) => fmtNum(v, 2) },
          { key: "value_traded", label: "Value Traded (GHS)", num: true, render: (v) => fmtNum(v, 0) },
        ],
        d.gse_stocks_latest,
        { defaultSort: "value_traded", defaultDir: "desc", filterKey: "sector", filterLabel: "Sector", searchPlaceholder: "Search ticker or company…" }
      );
    }

    // =========================================================================
    // TAB 2: PROCUREMENT (GHANEPS)
    // =========================================================================
    async renderProcurement(main) {
      const d = await this.fetchJson("procurement.json");
      const k = d.kpis;
      main.innerHTML =
        '<div class="sgh-section-head"><div>' +
        '  <div class="sgh-rubric"><span class="sgh-rubric-bar"></span>Public Procurement Intelligence</div>' +
        '  <h2 class="sgh-section-title">Ghana Public Procurement (GHANEPS, 2019–2026)</h2>' +
        '  <p class="sgh-section-desc">Analysis of ' + fmtNum(k.tenders) + " tenders and " + fmtNum(k.awards) + " contract awards published through the Open Contracting Data Standard snapshot (Aug 2019 – Jun 2026).</p>" +
        "</div></div>" +
        '<div class="sgh-callout sgh-callout-red">' +
        "  <div><strong>Data-quality warning:</strong> " + fmtNum(k.awards_under_100) + " of " + fmtNum(k.awards) + " recorded awards (" + fmtPct(k.awards_under_100_pct, 1) + ") carry positive values below GHS 100 (possibly unit prices), 175 awards are zero, and 26 awards are at least 3× their tender value (including one six-unit classroom block recorded at GHS 160.3M against a GHS 969.5K tender). <strong>Raw GHS totals are therefore withheld from this dashboard</strong>; charts focus on counts, value bands, method mix and bidder competition.</div>" +
        "</div>" +
        '<div class="sgh-mini-kpis">' +
        '  <div class="sgh-mini-kpi"><div class="sgh-mini-kpi-label">Tenders Published</div><div class="sgh-mini-kpi-val">' + fmtNum(k.tenders) + '</div><div class="sgh-mini-kpi-note">Aug 2019 – Jun 2026</div></div>' +
        '  <div class="sgh-mini-kpi"><div class="sgh-mini-kpi-label">Award Records</div><div class="sgh-mini-kpi-val">' + fmtNum(k.awards) + '</div><div class="sgh-mini-kpi-note">' + fmtNum(k.buyers) + " buyers · " + fmtNum(k.suppliers) + " suppliers</div></div>" +
        '  <div class="sgh-mini-kpi"><div class="sgh-mini-kpi-label">Awards &lt; GHS 100</div><div class="sgh-mini-kpi-val" style="color:#E3120B;">' + fmtPct(k.awards_under_100_pct, 1) + '</div><div class="sgh-mini-kpi-note">' + fmtNum(k.awards_under_100) + " records flagged suspect</div></div>" +
        '  <div class="sgh-mini-kpi"><div class="sgh-mini-kpi-label">Median Recorded Award</div><div class="sgh-mini-kpi-val">GHS 32.53</div><div class="sgh-mini-kpi-note">All awards (GHS ' + fmtNum(k.median_award_ghs, 2) + " positive)</div></div>" +
        '  <div class="sgh-mini-kpi"><div class="sgh-mini-kpi-label">Single-Bidder Share</div><div class="sgh-mini-kpi-val">' + fmtPct(k.single_bidder_pct, 1) + '</div><div class="sgh-mini-kpi-note">' + fmtNum(k.single_bidder_tenders) + " of " + fmtNum(k.tenders_with_bidders) + " with bidder count</div></div>" +
        "</div>" +
        '<div class="sgh-grid-2">' +
        this.cardHtml({
          id: "proc-value-dist",
          title: "Recorded Award Value Distribution",
          subtitle: "Count of GHANEPS award records by value band (GHS)",
          insight: "More than half of all published award records (" + fmtNum(k.awards_under_100) + ", highlighted in red) sit below GHS 100, distorting any naive sum of contract values.",
          source: "Open Contracting Partnership / Ghana PPA (GHANEPS)",
          sourceUrl: d.meta.source_url,
          updated: "31 Dec 2026",
        }) +
        this.cardHtml({
          id: "proc-yearly",
          title: "Tenders and Awards by Year",
          subtitle: "Annual volume of published contracting processes, 2019–Jun 2026",
          insight: "Published GHANEPS activity accelerated sharply after 2023 as more public agencies onboarded; 2026 covers January to June only.",
          source: "Open Contracting Partnership / Ghana PPA (GHANEPS)",
          sourceUrl: d.meta.source_url,
          updated: "31 Dec 2026",
        }) +
        "</div>" +
        '<div class="sgh-grid-2">' +
        this.cardHtml({
          id: "proc-methods",
          title: "Procurement Method Mix",
          subtitle: "Top procurement methods across 7,058 published tenders",
          insight: "Requests for quotation and restricted methods account for a large share of GHANEPS tenders alongside national competitive tendering.",
          source: "Open Contracting Partnership / Ghana PPA (GHANEPS)",
          sourceUrl: d.meta.source_url,
          updated: "31 Dec 2026",
        }) +
        this.cardHtml({
          id: "proc-bidders",
          title: "Competition: Bidders per Tender",
          subtitle: "Distribution of recorded tenderer counts across 7,058 tenders",
          insight: "One in seven tenders with a recorded bidder count (" + fmtPct(k.single_bidder_pct, 1) + ") attracted only a single bidder.",
          source: "Open Contracting Partnership / Ghana PPA (GHANEPS)",
          sourceUrl: d.meta.source_url,
          updated: "31 Dec 2026",
        }) +
        "</div>" +
        '<div class="sgh-grid-2">' +
        '<article class="sgh-card" id="proc-buyers-table">' +
        '  <div class="sgh-card-head"><div><h3 class="sgh-card-title">Top 30 Procuring Entities by Award Count</h3><p class="sgh-card-sub">Ranked by award records (not GHS total) · Nsawam Govt Hospital accounts for over half of awards</p></div></div>' +
        '  <div id="proc-buyers-mount"></div>' +
        '  <div class="sgh-card-foot"><div>Source: OCP / GHANEPS · Exact published entity names</div><div>Updated: 31 Dec 2026</div></div>' +
        "</article>" +
        '<article class="sgh-card" id="proc-suppliers-table">' +
        '  <div class="sgh-card-head"><div><h3 class="sgh-card-title">Top 30 Suppliers by Award Count</h3><p class="sgh-card-sub">Ranked by award records (raw GHS totals withheld due to unit-price anomalies)</p></div></div>' +
        '  <div id="proc-suppliers-mount"></div>' +
        '  <div class="sgh-card-foot"><div>Source: OCP / GHANEPS · Exact published supplier names</div><div>Updated: 31 Dec 2026</div></div>' +
        "</article>" +
        "</div>";

      this.mountChart("chart-proc-value-dist", {
        grid: baseGrid({ left: 20 }),
        tooltip: baseTooltip((params) => {
          const p = params[0];
          const row = d.award_value_buckets[p.dataIndex];
          return "<strong>" + row.bucket + "</strong><br/>Awards: <strong>" + fmtNum(row.count) + "</strong> (" + fmtPct(row.pct, 1) + ")";
        }),
        xAxis: { type: "value", splitLine: { lineStyle: { color: COLORS.grid } } },
        yAxis: { type: "category", data: d.award_value_buckets.map((r) => r.bucket).reverse(), axisLabel: { fontSize: 11 } },
        series: [
          {
            type: "bar",
            data: d.award_value_buckets
              .slice()
              .reverse()
              .map((r) => ({
                value: r.count,
                itemStyle: { color: r.bucket.includes("Under GHS 100") ? COLORS.red : r.bucket.includes("Zero") ? "#9CA3AF" : COLORS.blue },
              })),
            label: { show: true, position: "right", fontSize: 11, formatter: (p) => fmtNum(p.value) },
          },
        ],
      });

      this.mountChart("chart-proc-yearly", {
        grid: baseGrid({ top: 42 }),
        legend: { top: 4, left: 0, textStyle: { fontSize: 11 } },
        tooltip: baseTooltip(),
        xAxis: { type: "category", data: d.by_year.map((r) => r.year) },
        yAxis: { type: "value", splitLine: { lineStyle: { color: COLORS.grid } } },
        series: [
          { name: "Tenders", type: "bar", data: d.by_year.map((r) => r.tenders), itemStyle: { color: COLORS.blue } },
          { name: "Awards", type: "bar", data: d.by_year.map((r) => r.awards), itemStyle: { color: COLORS.amber } },
        ],
      });

      const methTop = d.method_mix.slice(0, 8).reverse();
      this.mountChart("chart-proc-methods", {
        grid: baseGrid({ left: 16 }),
        tooltip: baseTooltip((params) => {
          const r = methTop[params[0].dataIndex];
          return "<strong>" + r.method + "</strong><br/>Tenders: <strong>" + fmtNum(r.count) + "</strong> (" + fmtPct(r.pct, 1) + ")";
        }),
        xAxis: { type: "value", splitLine: { lineStyle: { color: COLORS.grid } } },
        yAxis: { type: "category", data: methTop.map((r) => r.method.length > 28 ? r.method.slice(0, 26) + "…" : r.method), axisLabel: { fontSize: 11 } },
        series: [{ type: "bar", data: methTop.map((r) => r.count), itemStyle: { color: COLORS.blue }, label: { show: true, position: "right", fontSize: 11, formatter: (p) => fmtNum(p.value) } }],
      });

      this.mountChart("chart-proc-bidders", {
        grid: baseGrid(),
        tooltip: baseTooltip(),
        xAxis: { type: "category", data: d.bidder_distribution.map((r) => r.bucket), axisLabel: { fontSize: 11, rotate: 18 } },
        yAxis: { type: "value", splitLine: { lineStyle: { color: COLORS.grid } } },
        series: [
          {
            name: "Tenders",
            type: "bar",
            data: d.bidder_distribution.map((r) => ({
              value: r.count,
              itemStyle: { color: r.bucket.startsWith("1 bidder") ? COLORS.red : r.bucket === "Not recorded" ? "#9CA3AF" : COLORS.emerald },
            })),
            label: { show: true, position: "top", fontSize: 11, formatter: (p) => fmtNum(p.value) },
          },
        ],
      });

      this.renderSortableTable(
        "proc-buyers-mount",
        [
          { key: "entity", label: "Procuring Entity" },
          { key: "tenders", label: "Tenders", num: true, render: (v) => fmtNum(v) },
          { key: "awards", label: "Awards", num: true, render: (v) => "<strong>" + fmtNum(v) + "</strong>" },
          {
            key: "under_100_awards",
            label: "< GHS 100",
            num: true,
            render: (v) => (v > 0 ? '<span class="sgh-badge sgh-badge-red">' + fmtNum(v) + "</span>" : "0"),
          },
        ],
        d.top_buyers,
        { defaultSort: "awards", defaultDir: "desc", limit: 30, searchPlaceholder: "Search procuring entity…" }
      );

      this.renderSortableTable(
        "proc-suppliers-mount",
        [
          { key: "supplier", label: "Supplier" },
          { key: "awards", label: "Awards", num: true, render: (v) => "<strong>" + fmtNum(v) + "</strong>" },
          { key: "last_date", label: "Latest Award" },
          { key: "top_buyers", label: "Top Buyer" },
        ],
        d.top_suppliers,
        { defaultSort: "awards", defaultDir: "desc", limit: 30, searchPlaceholder: "Search supplier…" }
      );
    }

    // =========================================================================
    // TAB 3: FOOD PRICES
    // =========================================================================
    async renderFood(main) {
      const d = await this.fetchJson("food_prices.json");
      const k = d.kpis;
      const commOpts = d.commodities.map((c) => '<option value="' + esc(c.name) + '">' + esc(c.name) + " (" + esc(c.unit) + ")</option>").join("");
      const mofaOpts = d.mofa_2025_commodities.map((c) => '<option value="' + esc(c) + '">' + esc(c) + "</option>").join("");

      main.innerHTML =
        '<div class="sgh-section-head"><div>' +
        '  <div class="sgh-rubric"><span class="sgh-rubric-bar"></span>Food &amp; Market Price Intelligence</div>' +
        '  <h2 class="sgh-section-title">Ghana Food Prices (44 Markets, 2007–2026)</h2>' +
        '  <p class="sgh-section-desc">Long-run World Bank model-based market estimates (2007–Dec 2026) paired separately with observed MoFA SRID retail and wholesale prices (Apr–Oct 2025).</p>' +
        "</div>" +
        '<div class="sgh-controls"><label style="font-size:12px;font-weight:600;color:#4A4A4A;">Commodity:</label><select id="food-comm-select" class="sgh-select">' + commOpts + "</select></div>" +
        "</div>" +
        '<div class="sgh-callout">' +
        "  <div><strong>Method note:</strong> World Bank 2026 figures are model-based estimates; underlying market surveys end in <strong>May 2026</strong>, December 2026 is incomplete, and all 480 low-confidence estimates (trust score &lt; 6) concern <strong>tomatoes</strong>. Source &#8220;Market Average&#8221; rows are excluded because they duplicate Accra.</div>" +
        "</div>" +
        '<div class="sgh-mini-kpis">' +
        '  <div class="sgh-mini-kpi"><div class="sgh-mini-kpi-label">Markets Covered</div><div class="sgh-mini-kpi-val">' + k.markets + '</div><div class="sgh-mini-kpi-note">Across ' + k.regions + " regions (excl. Market Avg)</div></div>" +
        '  <div class="sgh-mini-kpi"><div class="sgh-mini-kpi-label">Maize (Nov 2026 Mean)</div><div class="sgh-mini-kpi-val">' + fmtGhs(k.maize_nov26_avg_ghs, 0) + '</div><div class="sgh-mini-kpi-note">100 kg · unweighted 44-market mean</div></div>' +
        '  <div class="sgh-mini-kpi"><div class="sgh-mini-kpi-label">Accra vs Tamale Maize</div><div class="sgh-mini-kpi-val">' + fmtGhs(k.maize_accra_nov26_ghs, 0) + ' vs ' + fmtGhs(k.maize_tamale_nov26_ghs, 0) + '</div><div class="sgh-mini-kpi-note">Nov 2026 100 kg · 77% Accra premium</div></div>' +
        '  <div class="sgh-mini-kpi"><div class="sgh-mini-kpi-label">MoFA 2025 Observed</div><div class="sgh-mini-kpi-val">' + fmtNum(k.mofa_2025_rows) + '</div><div class="sgh-mini-kpi-note">Retail &amp; wholesale records (Apr–Oct 2025)</div></div>' +
        "</div>" +
        '<div class="sgh-grid-2">' +
        this.cardHtml({
          id: "food-longrun",
          title: "20-Year Price Trajectory (2007–2026)",
          subtitle: "Annual unweighted mean across 44 Ghanaian markets (nominal GHS, model-based estimates)",
          insight: "Nominal staple food prices multiplied sharply between 2021 and 2025 before moderating across several crops in 2026.",
          source: "World Bank Real Time Food Prices (GHA_2021_RTFP_v02_M)",
          sourceUrl: d.meta.source_url,
          licence: "World Bank Open Data",
          updated: "31 Dec 2026",
        }) +
        this.cardHtml({
          id: "food-2026-monthly",
          title: "2026 Monthly Price Estimates (Survey vs Post-Survey)",
          subtitle: "Jan–Dec 2026 unweighted 44-market mean (GHS) · Dashed line marks last survey point (May 2026)",
          insight: "Estimates from June to December 2026 extrapolate beyond the last market survey observation in May 2026.",
          source: "World Bank Real Time Food Prices (Version 14 Dec 2026)",
          sourceUrl: d.meta.source_url,
          updated: "31 Dec 2026",
        }) +
        "</div>" +
        '<div class="sgh-grid-2">' +
        this.cardHtml({
          id: "food-regional",
          title: "Regional Price Gap (November 2026)",
          subtitle: "Unweighted regional average estimate across 10 regions (GHS)",
          insight: "Urban southern regions — led by Greater Accra — consistently carry steep price premiums over northern producing zones.",
          source: "World Bank Real Time Food Prices (excl. Market Average)",
          sourceUrl: d.meta.source_url,
          updated: "31 Dec 2026",
        }) +
        this.cardHtml({
          id: "food-mofa",
          title: "MoFA Observed 2025: Retail vs Wholesale",
          subtitle: "Observed monthly average prices (Apr–Oct 2025, GHS, units as published in source CSV)",
          insight: "Direct MoFA market surveys show the persistent retail-over-wholesale margin across Ghana's main staple crops.",
          source: "Ministry of Food & Agriculture (MoFA SRID 2025)",
          updated: "31 Dec 2026",
          controlsHtml: '<select id="mofa-comm-select" class="sgh-select">' + mofaOpts + "</select>",
        }) +
        "</div>" +
        '<article class="sgh-card" id="food-markets-table">' +
        '  <div class="sgh-card-head"><div><h3 class="sgh-card-title">44-Market Price Explorer (November 2026 Estimates)</h3><p class="sgh-card-sub">Model-based closing estimates in GHS for staple commodities across all 44 markets · Filter by region or search</p></div></div>' +
        '  <div id="food-markets-mount"></div>' +
        '  <div class="sgh-card-foot"><div>Source: World Bank RTFP (Nov 2026, post-May 2026 survey cutoff) · Tomatoes carry low confidence (trust score &lt; 6)</div><div>Updated: 31 Dec 2026</div></div>' +
        "</article>";

      const updateFoodCharts = (comm) => {
        const metaC = d.commodities.find((c) => c.name === comm) || { name: comm, unit: "" };
        const annual = d.wb_annual_national[comm] || [];
        this.mountChart("chart-food-longrun", {
          grid: baseGrid(),
          tooltip: baseTooltip((params) => "<strong>" + params[0].axisValue + "</strong><br/>" + comm + " (" + metaC.unit + "): <strong>" + fmtGhs(params[0].value, 2) + "</strong>"),
          xAxis: { type: "category", data: d.wb_years, axisLabel: { fontSize: 11 } },
          yAxis: { type: "value", name: "GHS", splitLine: { lineStyle: { color: COLORS.grid } } },
          series: [{ name: comm, type: "line", data: annual, smooth: 0.15, lineStyle: { width: 2.5, color: COLORS.blue }, areaStyle: { color: "rgba(15, 84, 153, 0.09)" } }],
        });

        const m26 = d.wb_2026_monthly[comm] || [];
        this.mountChart("chart-food-2026-monthly", {
          grid: baseGrid(),
          tooltip: baseTooltip((params) => {
            const mo = params[0].axisValue;
            const tag = mo > "2026-05" ? " (post-survey estimate)" : " (survey period)";
            return "<strong>" + mo + tag + "</strong><br/>" + comm + ": <strong>" + fmtGhs(params[0].value, 2) + "</strong>";
          }),
          xAxis: { type: "category", data: d.wb_2026_months, axisLabel: { fontSize: 11 } },
          yAxis: { type: "value", name: "GHS", splitLine: { lineStyle: { color: COLORS.grid } } },
          series: [
            {
              name: comm,
              type: "line",
              data: m26,
              lineStyle: { width: 2.5, color: COLORS.emerald },
              markLine: {
                symbol: "none",
                lineStyle: { type: "dashed", color: COLORS.red, width: 1.5 },
                label: { formatter: "Last survey: May 2026", position: "insideEndTop", color: COLORS.red, fontSize: 11 },
                data: [{ xAxis: "2026-05" }],
              },
              markArea: {
                itemStyle: { color: "rgba(217, 119, 6, 0.07)" },
                data: [[{ xAxis: "2026-05" }, { xAxis: "2026-12" }]],
              },
            },
          ],
        });

        const regs = (d.wb_2026_regions_nov[comm] || []).filter((r) => r.avg_ghs !== null).sort((a, b) => a.avg_ghs - b.avg_ghs);
        this.mountChart("chart-food-regional", {
          grid: baseGrid({ left: 16 }),
          tooltip: baseTooltip((params) => {
            const r = regs[params[0].dataIndex];
            return "<strong>" + r.region + "</strong> (" + r.markets + " markets)<br/>" + comm + ": <strong>" + fmtGhs(r.avg_ghs, 2) + "</strong>";
          }),
          xAxis: { type: "value", name: "GHS", splitLine: { lineStyle: { color: COLORS.grid } } },
          yAxis: { type: "category", data: regs.map((r) => r.region), axisLabel: { fontSize: 11 } },
          series: [
            {
              type: "bar",
              data: regs.map((r) => ({
                value: r.avg_ghs,
                itemStyle: { color: r.region.includes("Greater Accra") ? COLORS.red : COLORS.blue },
              })),
              label: { show: true, position: "right", fontSize: 11, formatter: (p) => "GHS " + fmtNum(p.value, 0) },
            },
          ],
        });
      };

      const updateMofa = (comm) => {
        const s = d.mofa_2025_series[comm] || { retail: [], wholesale: [] };
        this.mountChart("chart-food-mofa", {
          grid: baseGrid({ top: 42 }),
          legend: { top: 4, left: 0, textStyle: { fontSize: 11 } },
          tooltip: baseTooltip(),
          xAxis: { type: "category", data: d.mofa_2025_months },
          yAxis: { type: "value", name: "GHS", splitLine: { lineStyle: { color: COLORS.grid } } },
          series: [
            { name: "Retail (observed)", type: "line", data: s.retail, lineStyle: { width: 2.5, color: COLORS.red } },
            { name: "Wholesale (observed)", type: "line", data: s.wholesale, lineStyle: { width: 2.5, color: COLORS.blue } },
          ],
        });
      };

      const sel = document.getElementById("food-comm-select");
      sel.value = this.state.foodCommodity;
      sel.addEventListener("change", () => {
        this.state.foodCommodity = sel.value;
        updateFoodCharts(sel.value);
      });
      const mofaSel = document.getElementById("mofa-comm-select");
      mofaSel.addEventListener("change", () => updateMofa(mofaSel.value));

      updateFoodCharts(sel.value);
      updateMofa(mofaSel.value);

      const flatMarkets = d.wb_2026_markets_nov.map((m) => ({
        market: m.market,
        region: m.region,
        maize: m.prices["Maize"],
        cassava: m.prices["Cassava"],
        yam: m.prices["Yam"],
        cowpeas: m.prices["Cowpeas"],
        oil: m.prices["Palm / Vegetable Oil"],
        tomatoes: m.prices["Tomatoes"],
      }));
      this.renderSortableTable(
        "food-markets-mount",
        [
          { key: "market", label: "Market", render: (v) => "<strong>" + esc(v) + "</strong>" },
          { key: "region", label: "Region" },
          { key: "maize", label: "Maize (100kg)", num: true, render: (v) => fmtGhs(v, 0) },
          { key: "cassava", label: "Cassava (91kg)", num: true, render: (v) => fmtGhs(v, 0) },
          { key: "yam", label: "Yam (100 tub)", num: true, render: (v) => fmtGhs(v, 0) },
          { key: "cowpeas", label: "Cowpeas (109kg)", num: true, render: (v) => fmtGhs(v, 0) },
          { key: "oil", label: "Oil (18L)", num: true, render: (v) => fmtGhs(v, 0) },
          { key: "tomatoes", label: "Tomatoes* (52kg)", num: true, render: (v) => fmtGhs(v, 0) },
        ],
        flatMarkets,
        { defaultSort: "maize", defaultDir: "desc", filterKey: "region", filterLabel: "Region", searchPlaceholder: "Search market or region…" }
      );
    }

    // =========================================================================
    // TAB 4: BUILDING COSTS (GSS PBCI)
    // =========================================================================
    async renderConstruction(main) {
      const d = await this.fetchJson("construction_costs.json");
      const k = d.kpis;
      const sgOpts = Object.keys(d.subgroups_index_series).map((s) => '<option value="' + esc(s) + '">' + esc(s) + "</option>").join("");

      main.innerHTML =
        '<div class="sgh-section-head"><div>' +
        '  <div class="sgh-rubric"><span class="sgh-rubric-bar"></span>Construction &amp; Infrastructure Costs</div>' +
        '  <h2 class="sgh-section-title">Prime Building Cost Index (GSS PBCI, 2023–2026)</h2>' +
        '  <p class="sgh-section-desc">Official Ghana Statistical Service index tracking 23 categories of building materials, labour and plant/equipment (2023 = 100).</p>' +
        "</div></div>" +
        '<div class="sgh-callout sgh-callout-blue">' +
        "  <div><strong>Revision note:</strong> Uses the latest November 2026 GSS release. Between the September and November 2026 releases, GSS revised <strong>220</strong> sub-group values for 2026 without changing the headline combined index.</div>" +
        "</div>" +
        '<div class="sgh-mini-kpis">' +
        '  <div class="sgh-mini-kpi"><div class="sgh-mini-kpi-label">Combined PBCI</div><div class="sgh-mini-kpi-val">' + fmtNum(k.combined_index, 2) + '</div><div class="sgh-mini-kpi-note">' + esc(k.latest_month) + " (2023 = 100)</div></div>" +
        '  <div class="sgh-mini-kpi"><div class="sgh-mini-kpi-label">Year-on-Year Change</div><div class="sgh-mini-kpi-val">' + fmtPct(k.combined_yoy, 2) + '</div><div class="sgh-mini-kpi-note">MoM: ' + fmtPct(k.combined_mom, 2) + "</div></div>" +
        '  <div class="sgh-mini-kpi"><div class="sgh-mini-kpi-label">Fastest-Rising Sub-Group</div><div class="sgh-mini-kpi-val">' + fmtPct(k.highest_yoy_pct, 1) + '</div><div class="sgh-mini-kpi-note">' + esc(k.highest_yoy_subgroup) + "</div></div>" +
        '  <div class="sgh-mini-kpi"><div class="sgh-mini-kpi-label">Sub-Groups Tracked</div><div class="sgh-mini-kpi-val">' + k.subgroups_count + '</div><div class="sgh-mini-kpi-note">220 values revised in Nov release</div></div>' +
        "</div>" +
        '<div class="sgh-grid-2">' +
        this.cardHtml({
          id: "pbci-headline",
          title: "Headline PBCI & Major Cost Groups",
          subtitle: "Combined index vs Materials, Labour and Plant/Equipment, Jan 2023–Nov 2026",
          insight: "Building costs are 38.5% above their 2023 average, though annual building-cost inflation moderated to " + fmtPct(k.combined_yoy, 2) + " by November 2026.",
          source: "Ghana Statistical Service (PBCI Nov 2026)",
          sourceUrl: d.meta.source_url,
          updated: "31 Dec 2026",
          controlsHtml:
            '<div class="sgh-pill-group" data-pbci-metric>' +
            '  <button type="button" class="sgh-pill active" data-val="index">Index (2023=100)</button>' +
            '  <button type="button" class="sgh-pill" data-val="yoy">YoY (%)</button>' +
            "</div>",
        }) +
        this.cardHtml({
          id: "pbci-compare",
          title: "Sub-Group Trajectory vs Combined PBCI",
          subtitle: "Compare any of the 23 building-cost categories against the national benchmark (2023 = 100)",
          insight: "Individual materials and labour categories diverge sharply from the headline index — critical for contractor bid escalation.",
          source: "Ghana Statistical Service (PBCI Nov 2026)",
          sourceUrl: d.meta.source_url,
          updated: "31 Dec 2026",
          controlsHtml: '<select id="pbci-sg-select" class="sgh-select">' + sgOpts + "</select>",
        }) +
        "</div>" +
        '<div class="sgh-grid-1">' +
        this.cardHtml({
          id: "pbci-subgroups-bar",
          title: "All 23 Building-Cost Sub-Groups Ranked by Year-on-Year Inflation",
          subtitle: "November 2026 year-on-year percentage change (%)",
          insight: "A wide spread separates rising labour and finishes categories from materials whose prices eased year-on-year.",
          source: "Ghana Statistical Service (PBCI Nov 2026)",
          sourceUrl: d.meta.source_url,
          updated: "31 Dec 2026",
          tall: true,
        }) +
        "</div>" +
        '<article class="sgh-card" id="pbci-table">' +
        '  <div class="sgh-card-head"><div><h3 class="sgh-card-title">Complete 23 PBCI Sub-Groups (November 2026)</h3><p class="sgh-card-sub">Weights, index levels, YoY/MoM inflation and percentage-point contributions</p></div></div>' +
        '  <div id="pbci-table-mount"></div>' +
        '  <div class="sgh-card-foot"><div>Source: Ghana Statistical Service (PBCI Nov 2026) · 2023 = 100</div><div>Updated: 31 Dec 2026</div></div>' +
        "</article>";

      const drawHeadline = (metric) => {
        const keys = ["Combined PBCI", "Materials", "Labour", "Plant/Equipment"].filter((x) => d.headline[x]);
        const colors = [COLORS.red, COLORS.blue, COLORS.emerald, COLORS.amber];
        this.mountChart("chart-pbci-headline", {
          grid: baseGrid({ top: 44 }),
          legend: { top: 4, left: 0, textStyle: { fontSize: 11 } },
          tooltip: baseTooltip(),
          xAxis: { type: "category", data: d.months, axisLabel: { fontSize: 11 } },
          yAxis: { type: "value", name: metric === "index" ? "Index" : "% YoY", splitLine: { lineStyle: { color: COLORS.grid } } },
          series: keys.map((key, idx) => ({
            name: key,
            type: "line",
            data: d.headline[key][metric],
            showSymbol: false,
            lineStyle: { width: idx === 0 ? 3 : 2, color: colors[idx] },
          })),
        });
      };
      drawHeadline("index");
      main.querySelectorAll("[data-pbci-metric] button").forEach((b) => {
        b.addEventListener("click", () => {
          main.querySelectorAll("[data-pbci-metric] button").forEach((x) => x.classList.remove("active"));
          b.classList.add("active");
          drawHeadline(b.getAttribute("data-val"));
        });
      });

      const drawCompare = (sg) => {
        this.mountChart("chart-pbci-compare", {
          grid: baseGrid({ top: 44 }),
          legend: { top: 4, left: 0, textStyle: { fontSize: 11 } },
          tooltip: baseTooltip(),
          xAxis: { type: "category", data: d.months, axisLabel: { fontSize: 11 } },
          yAxis: { type: "value", name: "2023=100", splitLine: { lineStyle: { color: COLORS.grid } } },
          series: [
            { name: "Combined PBCI", type: "line", data: d.headline["Combined PBCI"].index, showSymbol: false, lineStyle: { width: 2, color: COLORS.slate, type: "dashed" } },
            { name: sg, type: "line", data: d.subgroups_index_series[sg], showSymbol: false, lineStyle: { width: 2.8, color: COLORS.blue }, areaStyle: { color: "rgba(15, 84, 153, 0.08)" } },
          ],
        });
      };
      const sgSel = document.getElementById("pbci-sg-select");
      if (d.subgroups_index_series["Cement"]) sgSel.value = "Cement";
      drawCompare(sgSel.value);
      sgSel.addEventListener("change", () => drawCompare(sgSel.value));

      const sgBar = d.subgroups_latest.slice().reverse();
      this.mountChart("chart-pbci-subgroups-bar", {
        grid: baseGrid({ left: 16 }),
        tooltip: baseTooltip((params) => {
          const r = sgBar[params[0].dataIndex];
          return "<strong>" + r.series + "</strong> (" + r.group + ")<br/>Nov 2026 YoY: <strong>" + fmtPct(r.yoy, 2) + "</strong><br/>Index: " + fmtNum(r.index, 2) + " · Weight: " + fmtPct(r.weight, 2);
        }),
        xAxis: { type: "value", name: "% YoY", splitLine: { lineStyle: { color: COLORS.grid } }, axisLabel: { formatter: "{value}%" } },
        yAxis: { type: "category", data: sgBar.map((r) => r.series), axisLabel: { fontSize: 11 } },
        series: [
          {
            type: "bar",
            data: sgBar.map((r) => ({
              value: r.yoy,
              itemStyle: { color: (r.yoy || 0) >= 0 ? COLORS.blue : COLORS.emerald },
            })),
            label: { show: true, position: "right", fontSize: 10.5, formatter: (p) => fmtPct(p.value, 1) },
          },
        ],
      });

      this.renderSortableTable(
        "pbci-table-mount",
        [
          { key: "series", label: "Sub-Group", render: (v) => "<strong>" + esc(v) + "</strong>" },
          { key: "group", label: "Major Group" },
          { key: "weight", label: "Weight (%)", num: true, render: (v) => fmtNum(v, 2) },
          { key: "index", label: "Nov 2026 Index", num: true, render: (v) => fmtNum(v, 2) },
          { key: "yoy", label: "YoY (%)", num: true, render: (v) => fmtPct(v, 2) },
          { key: "mom", label: "MoM (%)", num: true, render: (v) => fmtPct(v, 2) },
          { key: "contrib", label: "Contrib (pp)", num: true, render: (v) => fmtNum(v, 2) },
        ],
        d.subgroups_latest,
        { defaultSort: "yoy", defaultDir: "desc", filterKey: "group", filterLabel: "Group", searchPlaceholder: "Search material or labour category…" }
      );
    }

    // =========================================================================
    // TAB 5: HEALTHCARE (NHIS)
    // =========================================================================
    async renderHealthcare(main) {
      const d = await this.fetchJson("healthcare_costs.json");
      const k = d.kpis;
      main.innerHTML =
        '<div class="sgh-section-head"><div>' +
        '  <div class="sgh-rubric"><span class="sgh-rubric-bar"></span>Healthcare &amp; Institutional Tariffs</div>' +
        '  <h2 class="sgh-section-title">NHIS Healthcare Costs (Medicines &amp; Historical Services)</h2>' +
        '  <p class="sgh-section-desc">Reimbursement tariffs paid by Ghana&#8217;s National Health Insurance Scheme for 551 medicines (March 2025) and 2,758 historical 2022 G-DRG service tariffs.</p>' +
        "</div></div>" +
        '<div class="sgh-callout">' +
        "  <div><strong>Important caveats:</strong> (1) For <strong>21 medicines</strong>, the NHIA website and official PDF disagree by GHS 0.01. (2) Service tariffs shown here are <strong>historical October 2022</strong> G-DRG schedules; NHIA revised service tariffs in August 2026 but has not published the updated detailed booklet on its downloads page.</div>" +
        "</div>" +
        '<div class="sgh-mini-kpis">' +
        '  <div class="sgh-mini-kpi"><div class="sgh-mini-kpi-label">NHIS Medicines</div><div class="sgh-mini-kpi-val">' + k.medicines_count + '</div><div class="sgh-mini-kpi-note">Effective March 2025</div></div>' +
        '  <div class="sgh-mini-kpi"><div class="sgh-mini-kpi-label">Median Medicine Tariff</div><div class="sgh-mini-kpi-val">' + fmtGhs(k.medicines_median_ghs, 2) + '</div><div class="sgh-mini-kpi-note">Max: ' + fmtGhs(k.medicines_max_ghs, 2) + "</div></div>" +
        '  <div class="sgh-mini-kpi"><div class="sgh-mini-kpi-label">Website vs PDF Diffs</div><div class="sgh-mini-kpi-val" style="color:#E3120B;">' + k.website_pdf_discrepancies + '</div><div class="sgh-mini-kpi-note">Medicines off by GHS 0.01</div></div>' +
        '  <div class="sgh-mini-kpi"><div class="sgh-mini-kpi-label">Historical 2022 Services</div><div class="sgh-mini-kpi-val">' + fmtNum(k.historical_services_count) + '</div><div class="sgh-mini-kpi-note">' + k.service_categories_count + " clinical categories (2022)</div></div>" +
        "</div>" +
        '<div class="sgh-grid-2">' +
        this.cardHtml({
          id: "health-med-dist",
          title: "NHIS Medicines Tariff Distribution (March 2025)",
          subtitle: "Number of medicines by reimbursement price band (GHS)",
          insight: "Most NHIS-covered medicines are reimbursed at low unit tariffs, with a median of " + fmtGhs(k.medicines_median_ghs, 2) + " across all 551 items.",
          source: "National Health Insurance Authority (NHIA)",
          sourceUrl: d.meta.source_url,
          updated: "1 Jan 2027",
        }) +
        this.cardHtml({
          id: "health-med-level",
          title: "Medicines by Prescribing Level",
          subtitle: "Item count and median tariff (GHS) by lowest facility prescribing level",
          insight: "Specialist and secondary/tertiary hospital medicines (Levels D and SD) carry markedly higher median tariffs than community-level drugs.",
          source: "National Health Insurance Authority (NHIA)",
          sourceUrl: d.meta.source_url,
          updated: "1 Jan 2027",
        }) +
        "</div>" +
        '<div class="sgh-grid-1">' +
        this.cardHtml({
          id: "health-serv-cat",
          title: "Historical 2022 G-DRG Service Tariffs by Clinical Category",
          subtitle: "Median reimbursement tariff (GHS) across 2,758 historical October 2022 service records — superseded in Aug 2026",
          insight: "Surgical and specialist inpatient categories carried the highest historical G-DRG medians; updated 2026 detailed schedules are pending publication by NHIA.",
          source: "National Health Insurance Authority (Historical 2022 G-DRG Booklets)",
          sourceUrl: d.meta.source_url,
          updated: "1 Jan 2027",
          tall: true,
        }) +
        "</div>" +
        '<article class="sgh-card" id="health-table">' +
        '  <div class="sgh-card-head"><div><h3 class="sgh-card-title">Curated NHIS Tariff Explorer</h3><p class="sgh-card-sub">Switch between Top 25 Highest-Tariff Medicines, the 21 Website-vs-PDF Discrepancies, and Historical 2022 Ultrasound/Scan Tariffs</p></div>' +
        '  <div class="sgh-controls"><div class="sgh-pill-group" data-health-tbl>' +
        '    <button type="button" class="sgh-pill active" data-val="top">Top 25 Medicines</button>' +
        '    <button type="button" class="sgh-pill" data-val="diff">21 Web vs PDF Diffs</button>' +
        '    <button type="button" class="sgh-pill" data-val="us">2022 Ultrasound/Scans</button>' +
        "  </div></div></div>" +
        '  <div id="health-table-mount"></div>' +
        '  <div class="sgh-card-foot"><div>Source: NHIA · Curated views only (full 551-medicine &amp; 2,758-service workbooks gated behind upcoming sign-up)</div><div>Updated: 1 Jan 2027</div></div>' +
        "</article>";

      this.mountChart("chart-health-med-dist", {
        grid: baseGrid(),
        tooltip: baseTooltip(),
        xAxis: { type: "category", data: d.medicines_price_buckets.map((r) => r.bucket), axisLabel: { fontSize: 11 } },
        yAxis: { type: "value", name: "Medicines", splitLine: { lineStyle: { color: COLORS.grid } } },
        series: [{ name: "Medicines", type: "bar", data: d.medicines_price_buckets.map((r) => r.count), itemStyle: { color: COLORS.blue }, label: { show: true, position: "top", fontSize: 11 } }],
      });

      this.mountChart("chart-health-med-level", {
        grid: baseGrid({ top: 42 }),
        legend: { top: 4, left: 0, textStyle: { fontSize: 11 } },
        tooltip: baseTooltip(),
        xAxis: { type: "category", data: d.medicines_by_level.map((r) => r.level), axisLabel: { fontSize: 11 } },
        yAxis: [
          { type: "value", name: "Items", splitLine: { lineStyle: { color: COLORS.grid } } },
          { type: "value", name: "Median GHS", splitLine: { show: false } },
        ],
        series: [
          { name: "Medicine Count", type: "bar", yAxisIndex: 0, data: d.medicines_by_level.map((r) => r.count), itemStyle: { color: COLORS.blue } },
          { name: "Median Tariff (GHS)", type: "line", yAxisIndex: 1, data: d.medicines_by_level.map((r) => r.median_ghs), lineStyle: { width: 2.5, color: COLORS.red }, symbolSize: 7 },
        ],
      });

      const cats = d.services_by_category.slice().reverse();
      this.mountChart("chart-health-serv-cat", {
        grid: baseGrid({ left: 16 }),
        tooltip: baseTooltip((params) => {
          const r = cats[params[0].dataIndex];
          return "<strong>" + r.category + "</strong> (" + r.count + " records)<br/>Median 2022 tariff: <strong>" + fmtGhs(r.median_ghs, 2) + "</strong><br/>Max: " + fmtGhs(r.max_ghs, 2);
        }),
        xAxis: { type: "value", name: "Median GHS (2022)", splitLine: { lineStyle: { color: COLORS.grid } } },
        yAxis: { type: "category", data: cats.map((r) => r.category), axisLabel: { fontSize: 11 } },
        series: [{ type: "bar", data: cats.map((r) => r.median_ghs), itemStyle: { color: COLORS.teal }, label: { show: true, position: "right", fontSize: 10.5, formatter: (p) => "GHS " + fmtNum(p.value, 0) } }],
      });

      const drawHealthTable = (mode) => {
        if (mode === "top") {
          this.renderSortableTable(
            "health-table-mount",
            [
              { key: "code", label: "Code" },
              { key: "name", label: "Medicine, Dosage & Strength" },
              { key: "unit", label: "Unit" },
              { key: "level", label: "Level" },
              { key: "web_ghs", label: "NHIA Web (GHS)", num: true, render: (v) => fmtGhs(v, 2) },
              { key: "pdf_ghs", label: "NHIA PDF (GHS)", num: true, render: (v) => fmtGhs(v, 2) },
            ],
            d.top_medicines,
            { defaultSort: "web_ghs", defaultDir: "desc", searchPlaceholder: "Search top medicines…" }
          );
        } else if (mode === "diff") {
          this.renderSortableTable(
            "health-table-mount",
            [
              { key: "code", label: "Code" },
              { key: "name", label: "Medicine" },
              { key: "unit", label: "Unit" },
              { key: "web_ghs", label: "Website (GHS)", num: true, render: (v) => fmtGhs(v, 2) },
              { key: "pdf_ghs", label: "PDF (GHS)", num: true, render: (v) => fmtGhs(v, 2) },
              { key: "diff_ghs", label: "Diff (GHS)", num: true, render: (v) => '<span class="sgh-badge sgh-badge-red">' + (v > 0 ? "+" : "") + fmtNum(v, 2) + "</span>" },
            ],
            d.discrepancies,
            { defaultSort: "web_ghs", defaultDir: "desc", searchPlaceholder: "Search 21 discrepancies…" }
          );
        } else {
          this.renderSortableTable(
            "health-table-mount",
            [
              { key: "service", label: "Service (Historical 2022)" },
              { key: "facility", label: "Facility Type" },
              { key: "tariff_ghs", label: "2022 Tariff (GHS)", num: true, render: (v) => fmtGhs(v, 2) },
            ],
            d.ultrasound_tariffs_2022,
            { defaultSort: "tariff_ghs", defaultDir: "desc", searchPlaceholder: "Search ultrasound/scan tariffs…" }
          );
        }
      };
      drawHealthTable("top");
      main.querySelectorAll("[data-health-tbl] button").forEach((b) => {
        b.addEventListener("click", () => {
          main.querySelectorAll("[data-health-tbl] button").forEach((x) => x.classList.remove("active"));
          b.classList.add("active");
          drawHealthTable(b.getAttribute("data-val"));
        });
      });
    }

    // =========================================================================
    // TAB 6: HOUSING & RENTALS
    // =========================================================================
    async renderHousing(main) {
      const d = await this.fetchJson("housing.json");
      const k = d.kpis;
      main.innerHTML =
        '<div class="sgh-section-head"><div>' +
        '  <div class="sgh-rubric"><span class="sgh-rubric-bar"></span>Property &amp; Rental Market</div>' +
        '  <h2 class="sgh-section-title">Ghana Housing &amp; Rental Asking Prices (Sep–Nov 2026)</h2>' +
        '  <p class="sgh-section-desc">Median asking rents, sale prices and Accra gross rental yields compiled from Ghana Property Centre under CC BY 4.0.</p>' +
        "</div></div>" +
        '<div class="sgh-callout">' +
        '  <div><strong>Coverage &amp; CC BY 4.0 attribution:</strong> Asking prices only &#8212; not completed transactions. <strong>99%</strong> of rental listings are in Accra, and in Nov 2026 <strong>69.4%</strong> of rental and <strong>75.3%</strong> of sale listings were priced in USD (converted by Ghana Property Centre). Source: <a href="' + esc(d.meta.source_url) + '" target="_blank" rel="noopener noreferrer" style="color:#0F5499;">Ghana Property Centre</a> (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer" style="color:#0F5499;">CC BY 4.0</a>). StatsGH combined public tables and converted displayed K/M figures to numeric GHS.</div>' +
        "</div>" +
        '<div class="sgh-mini-kpis">' +
        '  <div class="sgh-mini-kpi"><div class="sgh-mini-kpi-label">Median Asking Rent</div><div class="sgh-mini-kpi-val">' + fmtGhs(k.median_rent_nov26_ghs, 0) + '</div><div class="sgh-mini-kpi-note">Per month · Nov 2026 (99% Accra)</div></div>' +
        '  <div class="sgh-mini-kpi"><div class="sgh-mini-kpi-label">Median Asking Sale</div><div class="sgh-mini-kpi-val">GHS ' + fmtNum(k.median_sale_nov26_ghs / 1e6, 2) + 'M</div><div class="sgh-mini-kpi-note">Flats &amp; houses · Nov 2026</div></div>' +
        '  <div class="sgh-mini-kpi"><div class="sgh-mini-kpi-label">USD-Priced Listings</div><div class="sgh-mini-kpi-val">' + fmtPct(k.usd_rent_share_pct, 1) + ' / ' + fmtPct(k.usd_sale_share_pct, 1) + '</div><div class="sgh-mini-kpi-note">Rent / Sale share priced in USD</div></div>' +
        '  <div class="sgh-mini-kpi"><div class="sgh-mini-kpi-label">Short-Let Median</div><div class="sgh-mini-kpi-val">' + fmtGhs(k.median_shortlet_nov26_ghs, 0) + '</div><div class="sgh-mini-kpi-note">Per night · Nov 2026</div></div>' +
        "</div>" +
        '<div class="sgh-grid-2">' +
        this.cardHtml({
          id: "housing-bedrooms",
          title: "Asking Prices by Bedroom Count (Flats vs Houses)",
          subtitle: "November 2026 national medians (GHS) across 1–5 bedrooms",
          insight: "Asking rents rise steeply from 1-bedroom flats (GHS 10,074/month) to 4- and 5-bedroom houses, reflecting Accra's dollarised formal market.",
          source: "Ghana Property Centre",
          sourceUrl: d.meta.source_url,
          licence: "CC BY 4.0",
          updated: "1 Jan 2027",
          controlsHtml:
            '<div class="sgh-pill-group" data-house-bed>' +
            '  <button type="button" class="sgh-pill active" data-val="Rent">Monthly Rent</button>' +
            '  <button type="button" class="sgh-pill" data-val="Sale">Sale Price</button>' +
            "</div>",
        }) +
        this.cardHtml({
          id: "housing-yields",
          title: "Accra Gross Rental Yields (%)",
          subtitle: "Annualised gross asking rent divided by asking sale price (before fees, tax & vacancies), Nov 2026",
          insight: "Smaller flats in Accra generally post higher gross rental yields than larger houses, though net yields are lower after maintenance and vacancies.",
          source: "Ghana Property Centre",
          sourceUrl: d.meta.source_url,
          licence: "CC BY 4.0",
          updated: "1 Jan 2027",
        }) +
        "</div>" +
        '<div class="sgh-grid-2">' +
        this.cardHtml({
          id: "housing-areas",
          title: "Asking Prices by District & Locality (Nov 2026)",
          subtitle: "Median asking price (GHS) across published Accra & regional areas",
          insight: "Prime Accra districts command multiples of peripheral and Ashanti asking prices.",
          source: "Ghana Property Centre",
          sourceUrl: d.meta.source_url,
          licence: "CC BY 4.0",
          updated: "1 Jan 2027",
          controlsHtml:
            '<div class="sgh-pill-group" data-house-area>' +
            '  <button type="button" class="sgh-pill active" data-val="Rent">Rent</button>' +
            '  <button type="button" class="sgh-pill" data-val="Sale">Sale</button>' +
            "</div>",
        }) +
        this.cardHtml({
          id: "housing-trend",
          title: "Three-Month Asking Rent Trend (Sep–Nov 2026)",
          subtitle: "Ghana, Accra and Ashanti median monthly asking rent (GHS, current methodology)",
          insight: "National asking rents track Accra almost identically because Accra makes up 99% of published rental listings.",
          source: "Ghana Property Centre",
          sourceUrl: d.meta.source_url,
          licence: "CC BY 4.0",
          updated: "1 Jan 2027",
        }) +
        "</div>" +
        '<article class="sgh-card" id="housing-table">' +
        '  <div class="sgh-card-head"><div><h3 class="sgh-card-title">Published District &amp; Locality Asking Prices (Nov 2026)</h3><p class="sgh-card-sub">Medians with lower &amp; upper quartiles (GHS) and listing counts · Do not sum overlapping geographies</p></div></div>' +
        '  <div id="housing-table-mount"></div>' +
        '  <div class="sgh-card-foot"><div>Source: Ghana Property Centre (CC BY 4.0)</div><div>Updated: 1 Jan 2027</div></div>' +
        "</article>";

      const drawBedrooms = (mkt) => {
        const beds = [1, 2, 3, 4, 5];
        const getVal = (pt, b) => {
          const rec = d.by_bedrooms.find((r) => r.market === mkt && r.property_type === pt && r.bedrooms === b);
          return rec ? rec.median_ghs : null;
        };
        this.mountChart("chart-housing-bedrooms", {
          grid: baseGrid({ top: 58 }),
          legend: { top: 2, right: 8, textStyle: { fontSize: 11 } },
          tooltip: baseTooltip((params) => {
            return "<strong>" + params[0].axisValue + "</strong><br/>" + params.map((p) => p.seriesName + ": <strong>" + (p.value ? fmtGhs(p.value, 0) : "—") + "</strong>").join("<br/>");
          }),
          xAxis: { type: "category", data: beds.map((b) => b + " BR") },
          yAxis: {
            type: "value",
            name: mkt === "Sale" ? "GHS (M)" : "GHS / mo",
            splitLine: { lineStyle: { color: COLORS.grid } },
            axisLabel: { formatter: (v) => (mkt === "Sale" ? (v / 1e6).toFixed(1) + "M" : fmtNum(v, 0)) },
          },
          series: [
            { name: "Flats", type: "bar", data: beds.map((b) => getVal("Flats", b)), itemStyle: { color: COLORS.blue } },
            { name: "Houses", type: "bar", data: beds.map((b) => getVal("Houses", b)), itemStyle: { color: COLORS.red } },
          ],
        });
      };
      drawBedrooms("Rent");
      main.querySelectorAll("[data-house-bed] button").forEach((b) => {
        b.addEventListener("click", () => {
          main.querySelectorAll("[data-house-bed] button").forEach((x) => x.classList.remove("active"));
          b.classList.add("active");
          drawBedrooms(b.getAttribute("data-val"));
        });
      });

      const ySorted = d.rental_yields.slice().sort((a, b) => a.yield_pct - b.yield_pct);
      this.mountChart("chart-housing-yields", {
        grid: baseGrid({ left: 16 }),
        tooltip: baseTooltip((params) => {
          const r = ySorted[params[0].dataIndex];
          return "<strong>" + r.property_type + " (" + r.bedrooms + ")</strong><br/>Gross yield: <strong>" + fmtPct(r.yield_pct, 2) + "</strong><br/>Typical rent: " + fmtGhs(r.rent_ghs, 0) + " · Sale: " + fmtGhs(r.sale_ghs, 0);
        }),
        xAxis: { type: "value", name: "% Gross", splitLine: { lineStyle: { color: COLORS.grid } }, axisLabel: { formatter: "{value}%" } },
        yAxis: { type: "category", data: ySorted.map((r) => r.geography + " · " + r.property_type + " (" + r.bedrooms + ")"), axisLabel: { fontSize: 10.5 } },
        series: [{ type: "bar", data: ySorted.map((r) => r.yield_pct), itemStyle: { color: COLORS.emerald }, label: { show: true, position: "right", fontSize: 10.5, formatter: (p) => fmtPct(p.value, 1) } }],
      });

      const drawAreas = (mkt) => {
        const list = d.by_area.filter((r) => r.market === mkt && r.median_ghs).slice(0, 12).reverse();
        this.mountChart("chart-housing-areas", {
          grid: baseGrid({ left: 16 }),
          tooltip: baseTooltip((params) => {
            const r = list[params[0].dataIndex];
            return "<strong>" + r.geography + "</strong> (" + r.level + ")<br/>Median: <strong>" + fmtGhs(r.median_ghs, 0) + "</strong><br/>IQR: " + fmtGhs(r.q25_ghs, 0) + " – " + fmtGhs(r.q75_ghs, 0);
          }),
          xAxis: {
            type: "value",
            splitLine: { lineStyle: { color: COLORS.grid } },
            axisLabel: { formatter: (v) => (mkt === "Sale" ? (v / 1e6).toFixed(1) + "M" : fmtNum(v, 0)) },
          },
          yAxis: { type: "category", data: list.map((r) => r.geography), axisLabel: { fontSize: 11 } },
          series: [{ type: "bar", data: list.map((r) => r.median_ghs), itemStyle: { color: COLORS.blue } }],
        });
      };
      drawAreas("Rent");
      main.querySelectorAll("[data-house-area] button").forEach((b) => {
        b.addEventListener("click", () => {
          main.querySelectorAll("[data-house-area] button").forEach((x) => x.classList.remove("active"));
          b.classList.add("active");
          drawAreas(b.getAttribute("data-val"));
        });
      });

      this.mountChart("chart-housing-trend", {
        grid: baseGrid({ top: 42 }),
        legend: { top: 4, left: 0, textStyle: { fontSize: 11 } },
        tooltip: baseTooltip(),
        xAxis: { type: "category", data: d.monthly_trend.map((r) => r.month) },
        yAxis: { type: "value", name: "GHS / mo", splitLine: { lineStyle: { color: COLORS.grid } } },
        series: [
          { name: "Ghana (National)", type: "line", data: d.monthly_trend.map((r) => r.ghana_rent), lineStyle: { width: 2.5, color: COLORS.red }, symbolSize: 8 },
          { name: "Accra", type: "line", data: d.monthly_trend.map((r) => r.accra_rent), lineStyle: { width: 2, color: COLORS.blue, type: "dashed" }, symbolSize: 7 },
          { name: "Ashanti", type: "line", data: d.monthly_trend.map((r) => r.ashanti_rent), lineStyle: { width: 2.5, color: COLORS.emerald }, symbolSize: 7 },
        ],
      });

      this.renderSortableTable(
        "housing-table-mount",
        [
          { key: "market", label: "Market" },
          { key: "geography", label: "Geography", render: (v) => "<strong>" + esc(v) + "</strong>" },
          { key: "level", label: "Level" },
          { key: "median_ghs", label: "Median (GHS)", num: true, render: (v) => fmtGhs(v, 0) },
          { key: "q25_ghs", label: "Lower Q (GHS)", num: true, render: (v) => fmtGhs(v, 0) },
          { key: "q75_ghs", label: "Upper Q (GHS)", num: true, render: (v) => fmtGhs(v, 0) },
          { key: "listings", label: "Listings", num: true, render: (v) => fmtNum(v) },
        ],
        d.by_area,
        { defaultSort: "median_ghs", defaultDir: "desc", filterKey: "market", filterLabel: "Market", searchPlaceholder: "Search district or region…" }
      );
    }

    // =========================================================================
    // TAB 7: COMPANY FINANCIALS (GSE)
    // =========================================================================
    async renderCompanies(main) {
      const d = await this.fetchJson("companies.json");
      const k = d.kpis;
      main.innerHTML =
        '<div class="sgh-section-head"><div>' +
        '  <div class="sgh-rubric"><span class="sgh-rubric-bar"></span>Corporate Intelligence</div>' +
        '  <h2 class="sgh-section-title">Listed Company Financials (Unaudited Sep 2026)</h2>' +
        '  <p class="sgh-section-desc">128 verified figures extracted from the unaudited September 2026 interim financial statements of 11 Ghana Stock Exchange issuers.</p>' +
        "</div></div>" +
        '<div class="sgh-callout sgh-callout-red">' +
        "  <div><strong>Comparability &amp; filing flags:</strong> All 11 statements are unaudited. Income measures differ across sectors (revenue vs net interest income) and <strong>must not be summed</strong>. Internal contradictions inside issuer PDFs are flagged for <strong>Guinness Ghana</strong> (GHS 69M PBT gap between income and cash flow statements; 15m vs 12m period) and <strong>HORDS PLC</strong> (two different 2026 equity totals).</div>" +
        "</div>" +
        '<div class="sgh-mini-kpis">' +
        '  <div class="sgh-mini-kpi"><div class="sgh-mini-kpi-label">Listed Companies</div><div class="sgh-mini-kpi-val">' + k.companies_count + '</div><div class="sgh-mini-kpi-note">' + k.observations_count + " verified observations</div></div>" +
        '  <div class="sgh-mini-kpi"><div class="sgh-mini-kpi-label">Profitable (Sep 2026)</div><div class="sgh-mini-kpi-val">' + k.profitable_count + " / " + k.companies_count + '</div><div class="sgh-mini-kpi-note">Positive profit after tax</div></div>' +
        '  <div class="sgh-mini-kpi"><div class="sgh-mini-kpi-label">Largest PAT</div><div class="sgh-mini-kpi-val">GHS ' + fmtNum(k.largest_pat_m, 1) + 'M</div><div class="sgh-mini-kpi-note">' + esc(k.largest_pat_company) + "</div></div>" +
        '  <div class="sgh-mini-kpi"><div class="sgh-mini-kpi-label">Filings with QA Notes</div><div class="sgh-mini-kpi-val" style="color:#E3120B;">' + k.flagged_count + '</div><div class="sgh-mini-kpi-note">HORDS, GGBL, MTNGH, DIGICUT</div></div>' +
        "</div>" +
        '<div class="sgh-grid-2">' +
        this.cardHtml({
          id: "comp-pat",
          title: "Profit After Tax (Unaudited Sep 2026 vs Comparative)",
          subtitle: "GHS millions · Note Guinness Ghana current period is 15 months vs 12 months comparative",
          insight: "MTN Ghana and Ecobank Ghana dominate earnings among the 11 covered issuers, with broad profit expansion across banks and energy.",
          source: "GSE & Issuer Unaudited Interim Filings (Sep 2026)",
          sourceUrl: d.meta.source_url,
          updated: "1 Jan 2027",
        }) +
        this.cardHtml({
          id: "comp-assets",
          title: "Total Assets vs Total Equity (Sep 2026)",
          subtitle: "Balance-sheet scale in GHS millions (log-friendly comparison across banks and non-banks)",
          insight: "Banking issuers (Ecobank, Societe Generale, Republic Bank) carry substantially larger asset bases relative to equity than industrial firms.",
          source: "GSE & Issuer Unaudited Interim Filings (Sep 2026)",
          sourceUrl: d.meta.source_url,
          updated: "1 Jan 2027",
        }) +
        "</div>" +
        '<article class="sgh-card" id="comp-table">' +
        '  <div class="sgh-card-head"><div><h3 class="sgh-card-title">All 11 Covered GSE Issuers — Unaudited September 2026 Summary</h3><p class="sgh-card-sub">All monetary values normalised to GHS millions · QA flags highlight internal filing discrepancies</p></div></div>' +
        '  <div id="comp-table-mount"></div>' +
        '  <div class="sgh-card-foot"><div>Source: Unaudited company interim filings (period ended 30 Sep 2026) · No source values altered</div><div>Updated: 1 Jan 2027</div></div>' +
        "</article>";

      const cPat = d.companies.slice().reverse();
      this.mountChart("chart-comp-pat", {
        grid: baseGrid({ left: 16, top: 42 }),
        legend: { top: 4, left: 0, textStyle: { fontSize: 11 } },
        tooltip: baseTooltip(),
        xAxis: { type: "value", name: "GHS M", splitLine: { lineStyle: { color: COLORS.grid } } },
        yAxis: { type: "category", data: cPat.map((r) => r.ticker), axisLabel: { fontSize: 11 } },
        series: [
          { name: "Sep 2026 PAT (GHS M)", type: "bar", data: cPat.map((r) => r.pat_2026_m), itemStyle: { color: COLORS.blue } },
          { name: "Comparative PAT (GHS M)", type: "bar", data: cPat.map((r) => r.pat_comp_m), itemStyle: { color: "#93C5FD" } },
        ],
      });

      const cAssets = d.companies.slice().sort((a, b) => (a.assets_2026_m || 0) - (b.assets_2026_m || 0));
      this.mountChart("chart-comp-assets", {
        grid: baseGrid({ left: 16, top: 42 }),
        legend: { top: 4, left: 0, textStyle: { fontSize: 11 } },
        tooltip: baseTooltip(),
        xAxis: { type: "value", name: "GHS M", splitLine: { lineStyle: { color: COLORS.grid } } },
        yAxis: { type: "category", data: cAssets.map((r) => r.ticker), axisLabel: { fontSize: 11 } },
        series: [
          { name: "Total Assets (GHS M)", type: "bar", data: cAssets.map((r) => r.assets_2026_m), itemStyle: { color: COLORS.emerald } },
          { name: "Total Equity (GHS M)", type: "bar", data: cAssets.map((r) => r.equity_2026_m), itemStyle: { color: COLORS.amber } },
        ],
      });

      this.renderSortableTable(
        "comp-table-mount",
        [
          { key: "ticker", label: "Ticker", render: (v, r) => "<strong>" + esc(v) + "</strong>" + (r.has_flag ? ' <span class="sgh-badge sgh-badge-red">Flag</span>' : "") },
          { key: "company", label: "Company" },
          { key: "sector", label: "Sector" },
          { key: "income_measure", label: "Income Measure" },
          { key: "income_2026_m", label: "Income (GHS M)", num: true, render: (v) => fmtNum(v, 2) },
          { key: "pat_2026_m", label: "PAT 2026 (GHS M)", num: true, render: (v) => fmtNum(v, 2) },
          { key: "assets_2026_m", label: "Assets (GHS M)", num: true, render: (v) => fmtNum(v, 2) },
          { key: "equity_2026_m", label: "Equity (GHS M)", num: true, render: (v) => fmtNum(v, 2) },
          { key: "note", label: "QA / Comparability Note", render: (v) => '<span style="font-size:11.5px;color:#4A4A4A;">' + esc(v || "—") + "</span>" },
        ],
        d.companies,
        { defaultSort: "pat_2026_m", defaultDir: "desc", filterKey: "sector", filterLabel: "Sector", searchPlaceholder: "Search company or ticker…" }
      );
    }

    // =========================================================================
    // TAB 8: METHODS & CAVEATS
    // =========================================================================
    async renderMethods(main) {
      main.innerHTML =
        '<div class="sgh-section-head"><div>' +
        '  <div class="sgh-rubric"><span class="sgh-rubric-bar"></span>Transparency &amp; Documentation</div>' +
        '  <h2 class="sgh-section-title">Methods, Sources, Licences &amp; Caveats</h2>' +
        '  <p class="sgh-section-desc">Every figure on StatsGH Intelligence is derived directly from verified source archives with no silent edits. Known anomalies and coverage limits are documented below.</p>' +
        "</div></div>" +
        '<div class="sgh-methods-grid">' +
        '  <div class="sgh-method-card"><h3>1. Public Procurement (GHANEPS)</h3><p>7,058 tenders and 8,959 awards from the Open Contracting Partnership bulk OCDS snapshot (August 2019 – June 2026). GHANEPS is still being rolled out and is not a complete record of Ghanaian public procurement.</p><p><strong>Caveats:</strong> 5,125 awards record positive values below GHS 100 (median all awards GHS 32.53), 175 awards are zero, and 26 awards are at least 3× their tender value (including one six-unit classroom block at GHS 160.3M vs a GHS 969.5K tender). Raw GHS totals are intentionally withheld.</p><div class="sgh-method-meta">Source: Open Contracting Partnership / Ghana PPA · Last verified: 31 Dec 2026</div></div>' +
        '  <div class="sgh-method-card"><h3>2. Food Prices (World Bank &amp; MoFA)</h3><p>World Bank Real Time Food Prices (Version 14 Dec 2026) covers 44 markets, 10 regions and 10 commodities from Jan 2007 to Dec 2026 (10,560 market-month records). MoFA SRID 2025 adds 10,779 observed retail/wholesale records (Apr–Oct 2025) kept strictly separate.</p><p><strong>Caveats:</strong> World Bank series are model-based estimates combining surveys with machine learning; underlying surveys end in May 2026, Dec 2026 is incomplete, and all 480 low-confidence 2026 rows (trust score &lt; 6) are tomatoes. Source &#8220;Market Average&#8221; rows duplicate Accra and are excluded.</p><div class="sgh-method-meta">Licence: World Bank Open Data (DOI: 10.48529/2ZH0-JF55) · Last verified: 31 Dec 2026</div></div>' +
        '  <div class="sgh-method-card"><h3>3. Building Costs (GSS PBCI)</h3><p>Official Ghana Statistical Service Prime Building Cost Index (2023 = 100), January 2023 to November 2026 across 23 labour, materials and plant/equipment sub-groups.</p><p><strong>Caveats:</strong> Uses the latest November 2026 release. Between its September and November 2026 releases, GSS revised 220 sub-group values in 2026 without altering the headline combined index.</p><div class="sgh-method-meta">Source: Ghana Statistical Service · Last verified: 31 Dec 2026</div></div>' +
        '  <div class="sgh-method-card"><h3>4. Healthcare Costs (NHIS)</h3><p>551 NHIS medicines from the March 2025 reimbursement price list, plus 2,758 historical October 2022 G-DRG service tariffs across facility types and clinical categories.</p><p><strong>Caveats:</strong> 21 medicines differ by GHS 0.01 between the NHIA website and official PDF. Service tariffs were revised in August 2026, but the updated detailed schedule is not yet on NHIA&#8217;s downloads page; all service tariffs shown are clearly labelled historical 2022.</p><div class="sgh-method-meta">Source: National Health Insurance Authority (NHIA) · Last verified: 1 Jan 2027</div></div>' +
        '  <div class="sgh-method-card"><h3>5. Housing &amp; Rentals (Ghana Property Centre)</h3><p>152 published asking-price medians and 14 Accra gross rental yields for September–November 2026 under the publisher&#8217;s current methodology.</p><p><strong>Caveats:</strong> Asking prices only, not completed transactions. 99% of rental listings are in Accra; in Nov 2026, 69.4% of rental and 75.3% of sale listings were priced in USD and converted by Ghana Property Centre. Studios, single rooms and land are excluded.</p><div class="sgh-method-meta">Licence: CC BY 4.0 (Ghana Property Centre) · StatsGH combined tables &amp; converted K/M values to numeric GHS.</div></div>' +
        '  <div class="sgh-method-card"><h3>6. Company Financials (GSE Issuers)</h3><p>128 verified figures from unaudited September 2026 interim financial statements of 11 GSE-listed companies, normalised to GHS.</p><p><strong>Caveats:</strong> All figures are unaudited. Sector income measures differ (revenue vs net interest income) and must not be summed. Filing contradictions are preserved and flagged for HORDS PLC (equity) and Guinness Ghana Breweries (GHS 69M PBT gap; 15m vs 12m period).</p><div class="sgh-method-meta">Source: GSE &amp; Issuer Websites · Last verified: 1 Jan 2027</div></div>' +
        '  <div class="sgh-method-card"><h3>7. Markets, Money &amp; Macroeconomy</h3><p>Monthly and daily aggregates exported read-only from the StatsGH Supabase database covering GSS/IMF CPI and GDP, Bank of Ghana policy rate, Treasury bills and daily interbank FX, GSE indices and equities, and global export commodities.</p><p><strong>Caveats:</strong> IMF annual debt and fiscal series include projections beyond 2025 (coloured lighter in charts). All currency values use GHS (never the cedi symbol).</p><div class="sgh-method-meta">Source: BoG, GSS, GSE, IMF, World Bank · Last verified: 1 Jan 2027</div></div>' +
        '  <div class="sgh-method-card"><h3>8. Data Access Policy</h3><p>StatsGH Intelligence publishes interactive visualisations and headline figures freely for public accountability and journalism. Full underlying CSV and Excel datasets remain gated behind upcoming email registration.</p><p><button type="button" class="sgh-cta-btn" data-open-gate>Get the full data: sign up (coming soon)</button></p><div class="sgh-method-meta">StatsGH Research Desk · British English · Europe/London (GMT)</div></div>' +
        "</div>";
    }
  }

  function boot() {
    const root = document.getElementById("statsgh-dashboard");
    if (!root || root._sghBooted) return;
    root._sghBooted = true;
    const app = new StatsGHDashboard(root);
    app.init().catch((e) => {
      root.innerHTML = '<div style="padding:40px;color:#B91C1C;font-family:system-ui;">Dashboard failed to initialise: ' + esc(e.message) + "</div>";
    });
  }

  window.StatsGHBootDashboard = boot;
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
