import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = (ROOT / "site/js/cape-inline-1.js").read_text()
WORKER = (ROOT / "worker.js").read_text()


class MarketPerformanceWidgetTests(unittest.TestCase):
    def test_real_sources_and_periods_are_configured(self):
        self.assertIn("/api/market/binance/klines?symbol=BTCUSDT", SCRIPT)
        self.assertIn("encodeURIComponent(symbol)", SCRIPT)
        self.assertIn("period === \"1W\" ? \"30m\" : window.interval", SCRIPT)
        self.assertIn("range = period === \"1D\" ? \"5d\" : window.range", SCRIPT)
        self.assertIn("const periods = {", SCRIPT)
        for period in ('"1D"', '"1W"', '"1M"', '"1Y"'):
            self.assertIn(period, SCRIPT)

    def test_chart_uses_historical_points_and_refreshes_while_visible(self):
        self.assertEqual(SCRIPT.count("renderMarketPerformanceChart()"), 2)
        self.assertEqual(SCRIPT.count("renderMarketPerformanceStats()"), 1)
        self.assertIn("window.setInterval(loadPerformance,60000)", SCRIPT)
        self.assertIn("document.visibilityState!==\"visible\"", SCRIPT)
        self.assertIn("polyline", SCRIPT)
        self.assertIn("Latest candle", SCRIPT)
        self.assertIn("Last available market update", SCRIPT)

    def test_official_forex_factory_market_and_calendar_links_are_present(self):
        self.assertEqual(SCRIPT.count("https://www.forexfactory.com/market"), 2)
        self.assertEqual(SCRIPT.count("https://www.forexfactory.com/calendar"), 2)
        self.assertGreaterEqual(SCRIPT.count('rel:"noopener noreferrer"'), 4)

    def test_market_information_cards_use_refreshed_live_asset_quotes(self):
        self.assertIn("const renderMarketInformationQuotes=()=>", SCRIPT)
        self.assertIn("Ql.filter((row)=>group.ids.includes(row.id)", SCRIPT)
        self.assertIn("Refreshes every 5 minutes", SCRIPT)
        self.assertIn("EURUSD=X", SCRIPT)
        self.assertIn("GBPUSD=X", SCRIPT)
        self.assertIn("JPY=X", SCRIPT)
        self.assertIn("if(priceMap[id]==null&&px&&isFinite(px))priceMap[id]=px", SCRIPT)

    def test_calendar_uses_public_fxtrusts_high_medium_and_low_release_feeds(self):
        self.assertEqual(SCRIPT.count("renderEconomicCalendar()"), 2)
        self.assertIn('fetch("/api/market/economic-calendar"', SCRIPT)
        self.assertIn("const renderEconomicCalendar=()=>", SCRIPT)
        self.assertIn("setInterval(loadEconomicCalendar,900000)", SCRIPT)
        self.assertIn("Time not published", SCRIPT)
        self.assertIn("economicCalendar.attribution", SCRIPT)
        self.assertNotIn("event.forecast", SCRIPT)
        self.assertNotIn("event.actual", SCRIPT)
        self.assertNotIn("calendar?embed=true", SCRIPT)
        self.assertIn('flag:"bg-red-500"', SCRIPT)
        self.assertIn('flag:"bg-yellow-400"', SCRIPT)
        self.assertIn('flag:"bg-emerald-500"', SCRIPT)
        self.assertIn("function handleEconomicCalendar(request, url)", WORKER)
        self.assertIn('https://fxtrusts.com/api/v1/economic-calendar', WORKER)
        self.assertIn('endpoint.searchParams.set("impact", impact)', WORKER)
        self.assertIn('loadImpact("high"), loadImpact("medium"), loadImpact("low")', WORKER)
        self.assertIn("cf: { cacheTtl: 900, cacheEverything: true }", WORKER)
        self.assertIn("economic-calendar-fxtrusts-v3", WORKER)
        self.assertIn("economic-calendar-fxtrusts-v3-stale", WORKER)
        self.assertIn("cache.put(staleKey, staleStored)", WORKER)
        self.assertIn('"X-Calendar-Cache": "STALE"', WORKER)
        self.assertIn('payload.attribution', WORKER)
        self.assertNotIn("nfs.faireconomy.media", WORKER)

    def test_calendar_initial_fetch_does_not_depend_on_tab_visibility(self):
        start = SCRIPT.index("const loadEconomicCalendar=async()=>")
        end = SCRIPT.index("},[]);", start)
        calendar_effect = SCRIPT[start:end]
        self.assertIn("if(busy)return;", calendar_effect)
        self.assertNotIn('document.visibilityState!=="visible"', calendar_effect)
        self.assertIn("loadEconomicCalendar();", calendar_effect)

    def test_calendar_retries_after_provider_retry_after_header(self):
        self.assertIn('response.headers.get("Retry-After")', SCRIPT)
        self.assertIn("setTimeout(loadEconomicCalendar,retrySeconds*1000)", SCRIPT)
        self.assertIn("clearTimeout(retryTimer)", SCRIPT)
        self.assertIn("window.clearTimeout(retryTimer)", SCRIPT)
        self.assertIn("Math.min(3600", SCRIPT)

    def test_market_coverage_is_based_on_live_tracked_quotes(self):
        self.assertIn("const renderMarketCoverage=()=>", SCRIPT)
        self.assertEqual(SCRIPT.count("renderMarketCoverage()"), 2)
        self.assertIn("const liveRows=Ql.filter(valid)", SCRIPT)
        self.assertIn("LIVE QUOTES", SCRIPT)
        self.assertNotIn("Distribution unavailable", SCRIPT)

    def test_performance_footer_uses_one_full_width_grid(self):
        self.assertIn('className:"mt-4 grid w-full grid-cols-3 gap-2 sm:gap-3"', SCRIPT)
        self.assertNotIn('className:"mt-4 grid grid-cols-3 gap-3 text-center",children:renderMarketPerformanceStats()', SCRIPT)
        self.assertIn('l:"LATEST PRICE"', SCRIPT)

    def test_historical_chart_has_a_direct_backend_fallback(self):
        self.assertIn('https://cape-oreo-backend-3.onrender.com"+request.path', SCRIPT)
        self.assertIn('Worker market route returned ', SCRIPT)

    def test_market_series_parser_handles_binance_yahoo_and_last_session(self):
        helpers_start = SCRIPT.index("function coMarketPerformanceRequest")
        helpers_end = SCRIPT.index("function i9()", helpers_start)
        harness = r"""
const fs = require("fs");
const vm = require("vm");
const source = fs.readFileSync("site/js/cape-inline-1.js", "utf8");
const start = source.indexOf("function coMarketPerformanceRequest");
const end = source.indexOf("function i9()", start);
const context = {};
vm.runInNewContext(source.slice(start, end), context);
const cryptoRequest = context.coMarketPerformanceRequest("Crypto", "1D");
if (!cryptoRequest.path.includes("BTCUSDT") || cryptoRequest.kind !== "binance") throw new Error("Crypto source config incorrect");
const goldRequest = context.coMarketPerformanceRequest("Gold", "1Y");
if (!goldRequest.path.includes("GC%3DF") || !goldRequest.path.includes("range=1y")) throw new Error("Gold annual source config incorrect");
const rows = [[1000,"1","2",".5","1.5"],[2000,"1.5","3","1","2"]];
const binance = context.coParseMarketPerformance("binance", rows, false);
if (binance.points.length !== 2 || binance.points[1].value !== 2) throw new Error("Binance candle parsing incorrect");
const day1 = Date.UTC(2026, 11, 26) / 1000;
const day2 = Date.UTC(2026, 11, 27) / 1000;
const yahooPayload = {chart:{result:[{timestamp:[day1,day1+3600,day2,day2+3600],indicators:{quote:[{close:[10,11,12,13]}]}}]}};
const yahoo = context.coParseMarketPerformance("yahoo", yahooPayload, true);
if (yahoo.points.length !== 2 || yahoo.points[0].value !== 12 || yahoo.points[1].value !== 13) throw new Error("Yahoo last-session parsing incorrect");
const stale = context.coParseMarketPerformance("binance", {stale:true,data:rows}, false);
if (!stale.stale) throw new Error("Stale source state was lost");
"""
        result = subprocess.run(["node", "-e", harness], cwd=ROOT, capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_calendar_retries_after_provider_retry_after_header(self):
        self.assertIn('response.headers.get("Retry-After")', SCRIPT)
        self.assertIn("setTimeout(loadEconomicCalendar,retrySeconds*1000)", SCRIPT)
        self.assertIn("clearTimeout(retryTimer)", SCRIPT)
        self.assertIn("window.clearTimeout(retryTimer)", SCRIPT)
        self.assertIn("Math.min(3600", SCRIPT)

    def test_browser_cache_is_bumped_for_the_new_chart_bundle(self):
        index = (ROOT / "site/index.html").read_text()
        sw = (ROOT / "site/sw.js").read_text()
        self.assertIn("cape-inline-1.js?v=20261229-remove-highlighted-copy-v1", index)
        self.assertIn("cape-oreo-v79-shell", sw)
        self.assertIn("cape-inline-1.js?v=20261229-remove-highlighted-copy-v1", sw)


if __name__ == "__main__":
    unittest.main()
