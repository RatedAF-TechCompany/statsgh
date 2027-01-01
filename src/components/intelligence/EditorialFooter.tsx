import Link from "next/link";

export function EditorialFooter() {
  return (
    <footer className="ed-footer" role="contentinfo">
      <div className="ed-container">
        <div className="ed-footer-grid">
          <div className="ed-footer-about">
            <div className="ed-kicker">STATSGH</div>
            <p className="ed-footer-desc">
              Ghana’s independent data-journalism publication. Every figure is sourced from official releases and public records.
            </p>
          </div>
          <div className="ed-footer-col">
            <div className="ed-footer-heading">Intelligence &amp; Data</div>
            <ul className="ed-footer-links">
              <li><Link href="/intelligence">StatsGH Intelligence</Link></li>
              <li><Link href="/indicators">Economic Indicators</Link></li>
              <li><Link href="/dashboards">Dashboards</Link></li>
              <li><Link href="/markets/gse">Ghana Stock Exchange</Link></li>
              <li><Link href="/reports">Reports</Link></li>
            </ul>
          </div>
          <div className="ed-footer-col">
            <div className="ed-footer-heading">Publication</div>
            <ul className="ed-footer-links">
              <li><Link href="/about">About StatsGH</Link></li>
              <li><Link href="/editorial-standards">Editorial standards</Link></li>
              <li><Link href="/corrections">Corrections policy</Link></li>
              <li><Link href="/newsletter">Newsletter</Link></li>
              <li><Link href="/contact">Contact</Link></li>
            </ul>
          </div>
          <div className="ed-footer-col">
            <div className="ed-footer-heading">Legal &amp; Feeds</div>
            <ul className="ed-footer-links">
              <li><Link href="/privacy">Privacy</Link></li>
              <li><Link href="/terms">Terms</Link></li>
              <li><a href="/feed.xml">RSS feed</a></li>
            </ul>
          </div>
        </div>
        <div className="ed-footer-bottom">
          <span>© 2027 StatsGH. All figures retain their original source attribution.</span>
          <span>British English · Times in Europe/London (GMT)</span>
        </div>
      </div>
    </footer>
  );
}
