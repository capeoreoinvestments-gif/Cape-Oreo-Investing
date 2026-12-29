from pathlib import Path
import unittest


class PublicAccountFlowCopyTests(unittest.TestCase):
    def test_about_page_copy_and_visual_editor_fields_are_wired(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        expected = (
            "Smart institutional investing,",
            "made clear.",
            "Cape Oreo Investing applies an institutional style framework to gold and digital asset markets: disciplined allocation, controlled risk, regular rebalancing, and clear performance records, all built to pursue consistent growth over time.",
            "Institutional strategy",
            "Allocation, position sizing, and rebalancing across gold, crypto, and cash.",
            "Performance records",
            "Balances, earnings, deposits, withdrawals, and payout history tracked in one account view.",
            "Human support",
            "Real people who can explain your account, your records, and your next step.",
            "Risk discipline",
            "Cash reserves, allocation limits, and volatility controls designed to protect capital while markets move.",
        )
        for copy in expected:
            with self.subTest(copy=copy):
                self.assertIn(copy, bundle)

        for key in (
            "aboutTitle", "aboutTitleHighlight", "aboutIntro",
            "about01Title", "about01Text", "about02Title", "about02Text",
            "about03Title", "about03Text", "about04Title", "about04Text",
        ):
            with self.subTest(key=key):
                self.assertIn(f'{key}:"{key}"', bundle)
                self.assertIn(f'key:"{key}"', bundle)
                self.assertIn(f"g.{key}", bundle)

        self.assertIn('{id:"about",title:"About Page",rows:', bundle)
        self.assertNotIn('children:"Built for people who"', bundle)

    def test_homepage_payout_history_copy_and_summary_labels_are_current(self):
        homepage = Path("site/index.html").read_text(encoding="utf-8")
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        enhancer = Path("site/quality-pass.js").read_text(encoding="utf-8")
        expected = (
            "Payout History",
            "Every record below links to its transaction on the explorer, showing the amount and timing. Open one and check it for yourself.",
            "TOTAL RECORDED",
            "Gold and digital assets move for different reasons, and carry different risks. Comparing both side by side gives you a clearer picture before you decide.",
        )
        for copy in expected:
            self.assertIn(copy, homepage)
            self.assertIn(copy, bundle)
        self.assertNotIn("RECORDS SHOWN", homepage)
        self.assertNotIn("RECORDS SHOWN", bundle)
        self.assertNotIn('className:"text-[30px] serif leading-none mt-2",children:zn.length', bundle)
        self.assertIn('children:"TOTAL RECORDED"', bundle)
        self.assertIn('children:"RECEIPT STATUS"', bundle)
        self.assertIn('className:"grid sm:grid-cols-2 gap-4 mt-6"', bundle)
        self.assertIn('"Showing ",wv," historical payout receipts."', bundle)
        self.assertIn("RECORD STATUS", homepage)
        self.assertIn('payoutsTitle:"Payout History"', bundle)
        self.assertIn('payoutsSubtitle:"Every record below links to its transaction on the explorer, showing the amount and timing. Open one and check it for yourself."', bundle)
        self.assertIn('children:X.payoutsTitle', bundle)
        self.assertIn('children:X.payoutsSubtitle', bundle)
        self.assertNotIn('payoutsTitle:"Historical Payout Receipts"', bundle)
        self.assertNotIn('payoutsSubtitle:"Historical receipts are published as reference records only', bundle)
        self.assertIn('cv.textContent=String(receipts.length)', enhancer)
        self.assertNotIn('children:[zn.length," Records"]', bundle)
        self.assertNotIn('children:"RECORDED RECEIPT VALUE"', bundle)
        self.assertNotIn('children:"RECEIPT RECORDS"', bundle)
        self.assertNotIn("Recorded receipt value:", homepage)
        self.assertNotIn("Recorded receipt value:", bundle)
        self.assertNotIn("Explorer links are reference material only. This site has not independently confirmed sender, recipient, asset or amount.", bundle)
        self.assertNotIn('children:"HISTORICAL PAYOUT RECEIPTS"', bundle)
        self.assertIn('id:"section-payouts"', bundle)
        self.assertIn('Fc.map((e,o)=>{let c=o+1;return f("a"', bundle)
        self.assertNotIn('z.homePayoutsTitle="Payout History"', bundle)
        self.assertNotIn('z.homePayoutsSubtitle="Every record below links to its transaction on the explorer, showing the amount and timing. Open one and check it for yourself."', bundle)
        self.assertNotIn('v.payoutsTitle="Payout History"', bundle)
        self.assertNotIn('v.payoutsSubtitle="Every record below links to its transaction on the explorer, showing the amount and timing. Open one and check it for yourself."', bundle)
    def test_payout_enhancer_keeps_only_the_react_receipt_list(self):
        enhancer = Path("site/quality-pass.js").read_text(encoding="utf-8")
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        self.assertNotIn("data-co-public-payouts", enhancer)
        self.assertNotIn("Open receipt / explorer reference", enhancer)
        self.assertIn("updatePayoutSummary();", enhancer)
        self.assertIn('id:"section-payouts"', bundle)
        self.assertEqual(bundle.count('Fc.map((e,o)=>{let c=o+1;return f("a"'), 1)

    def test_homepage_principles_and_market_cards_use_approved_copy(self):
        homepage = Path("site/index.html").read_text(encoding="utf-8")
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        required = (
            "Compound", "Time multiplies capital", "Stewardship", "Capital under protection",
            "Mandate", "Disciplined allocation", "Legacy", "Wealth that endures",
            "Capital in motion.", "Execution with clarity.", "Live Intelligence", "Active Positions",
            "Dedicated Desk", "Controlled Exposure",
            "Track gold alongside crypto to see the full market picture.",
            "Follow price movement and volatility across leading digital assets.",
            "Your balances, asset records, and account details at a glance.",
            "How your account, data, and access are protected.",
            "A clear history of deposits, withdrawals, and account activity.",
        )
        for copy in required:
            self.assertIn(copy, homepage)
            self.assertIn(copy, bundle)
        self.assertIn('aria-label="Our principles"', homepage)
        self.assertIn('aria-label":"Our principles"', bundle)
        self.assertIn('homePayoutsTitle:"Payout History"', bundle)

    def test_feature_images_fill_cards_and_anchor_captions_inside(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        homepage = Path("site/index.html").read_text(encoding="utf-8")
        css = Path("site/mobile-layout.css").read_text(encoding="utf-8")
        self.assertGreaterEqual(bundle.count("co-cover-frame--gold"), 3)
        self.assertEqual(bundle.count("co-cover-frame--auth"), 2)
        self.assertGreaterEqual(bundle.count("co-cover-media"), 6)
        self.assertIn("co-cover-frame--gold", homepage)
        self.assertIn("height: clamp(420px, 42vw, 540px) !important", css)
        self.assertIn("height: clamp(320px, 34vw, 440px) !important", css)
        self.assertIn("object-fit: cover !important", css)
        self.assertIn(".co-cover-frame > .co-cover-caption", css)
        self.assertIn("object-fit:cover!important", homepage)
        self.assertIn("bottom:0;width:100%", homepage)

    def test_deposit_and_withdraw_selectors_show_only_branded_wallet_assets(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        allowlist = '["BTC","ETH","USDC","USDT","BNB","POL","SOL","TRX","BASE"]'
        deposit_start = bundle.index("function CryptoDepositAddressesPage()")
        deposit_end = bundle.index("function BitcoinWithdrawPage()", deposit_start)
        deposit = bundle[deposit_start:deposit_end]
        withdraw_start = bundle.index("function BitcoinWithdrawalsPage")
        withdraw_end = bundle.index("function CryptoDepositAddressesPage", withdraw_start)
        withdraw = bundle[withdraw_start:withdraw_end]
        self.assertIn(allowlist, deposit)
        self.assertIn("setAddresses((Array.isArray(data.addresses)?data.addresses:[]).filter", deposit)
        self.assertIn(allowlist, withdraw)
        self.assertIn(".filter(item=>[", withdraw)
        self.assertIn("setAssets(rows)", withdraw)

    def test_requested_customer_dashboard_helper_captions_are_not_rendered(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        retired = (
            "Funds reserved for pending requests",
            "Net amount recorded in the ledger",
            "Asset records with a value",
            "From posted asset records",
            "No verified return history",
            "Posted account-ledger entries only",
            "Total posted ledger balance",
            "After recorded reserves",
            "Figures are calculated from posted account-ledger entries. They do not represent broker holdings or assets held by a custodian.",
            "Your account shows posted balances and transaction history. Open Deposit to view your supported receiving assets, or Withdraw to review available crypto withdrawal options.",
        )
        for copy in retired:
            self.assertNotIn(copy, bundle)

    def test_home_sample_portfolio_ring_text_is_compact_and_contained(self):
        page = Path("site/index.html").read_text(encoding="utf-8")
        self.assertIn(".preview-portfolio-layout .preview-portfolio-core", page)
        self.assertIn(".preview-portfolio-layout .preview-portfolio-core > span:first-child", page)
        self.assertIn("font-size: 9px !important", page)
        self.assertIn("font-size: 17px !important", page)
        self.assertIn("font-size: 8px !important", page)


    def test_withdrawal_network_selector_uses_declared_networks_and_state_setters(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        start = bundle.index("function BitcoinWithdrawalsPage")
        end = bundle.index("function CryptoDepositAddressesPage", start)
        component = bundle[start:end]
        self.assertIn("const networks=assets.filter(x=>x.symbol===symbol)", component)
        self.assertIn("const x=networks.find(y=>y.network_id===e.target.value)", component)
        self.assertIn("children:networks.map", component)
        for stale in ("nets.find", "nets.map", "N(e.target.value)", "I(x?x.asset_id", "D(e.target.value)", 'D("")', "L(e.target.value)", "M(e.target.value)", "Q(e.target.checked)"):
            self.assertNotIn(stale, component)
        for setter in ("setNetworkId(e.target.value)", "setAssetId(x?x.asset_id", "setAddress(e.target.value)", "setLabel(e.target.value)", "setAmount(e.target.value)", "setConfirmed(e.target.checked)"):
            self.assertIn(setter, component)

    def test_withdrawal_action_button_wraps_on_narrow_screens(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        start = bundle.index("function BitcoinWithdrawalsPage")
        end = bundle.index("function CryptoDepositAddressesPage", start)
        component = bundle[start:end]
        self.assertIn("min-w-0 max-w-full whitespace-normal break-words text-center leading-snug", component)

    def test_crypto_deposit_cards_keep_status_and_wallet_addresses_inside_the_card(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        start = bundle.index("function CryptoDepositAddressesPage()")
        end = bundle.index("function BitcoinWithdrawPage()", start)
        component = bundle[start:end]
        for required in (
            "crypto-deposit-card-header",
            "crypto-deposit-card-status",
            "crypto-deposit-address-box",
            "crypto-address-value",
            "crypto-deposit-balance-row",
        ):
            self.assertIn(required, component)
        self.assertIn("cryptoNetworkBadge(item.network_code,22)", component)
        self.assertIn('children:"DEPOSIT ADDRESS"', component)
        self.assertIn("children:item.address", component)
        css = Path("site/mobile-layout.css").read_text(encoding="utf-8")
        self.assertIn("#root .crypto-deposit-card-status", css)
        self.assertIn("overflow-wrap: anywhere;", css)
        self.assertIn("word-break: break-all;", css)
        self.assertIn("#root .crypto-address-value", css)

    def test_customer_layout_assets_and_service_worker_versions_match(self):
        index = Path("site/index.html").read_text(encoding="utf-8")
        worker = Path("site/sw.js").read_text(encoding="utf-8")
        self.assertIn("mobile-layout.css?v=20261225-home-images-v7", index)
        self.assertIn("cape-inline-1.js?v=20261229-remove-highlighted-copy-v1", index)
        self.assertIn("const CACHE = 'cape-oreo-v79-shell';", worker)
        self.assertIn("'./mobile-layout.css?v=20261225-home-images-v7'", worker)
        self.assertIn("'./js/cape-inline-1.js?v=20261229-remove-highlighted-copy-v1'", worker)

    def test_login_helper_copy_is_removed_without_changing_login_controls(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        self.assertNotIn("Your sign-in can remain active for up to 14 days in this tab and ends when the tab is closed.", bundle)
        self.assertIn("Sign In →", bundle)
        self.assertIn("Forgot password?", bundle)

    def test_portfolio_network_name_helper_is_defined_before_use(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        self.assertIn("function customerNetworkName(value)", bundle)
        self.assertLess(bundle.index("function customerNetworkName(value)"), bundle.index("children:customerNetworkName(asset.network)"))
        self.assertIn("children:customerNetworkName(asset.network)", bundle)
        self.assertIn(r".replace(/\b\w/g", bundle)


    def test_react_homepage_hero_uses_the_ledger_portfolio_preview(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        start = bundle.index('l(f9,{className:"max-w-[430px] w-full justify-self-end"')
        end = bundle.index(']})]}),l("div",{className:"divider-neon"})', start)
        hero_card = bundle[start:end]
        for retired in ("PLATFORM OVERVIEW", "Markets and account tools",
                        "ACCOUNT ACCESS", "Ticket assistance"):
            self.assertNotIn(retired, hero_card)
        for required in ("PORTFOLIO OVERVIEW", "NO POSITIONS", "ASSET RECORDS",
                         "Account ledger", "Not yet available",
                         "Account ledger"):
            self.assertIn(required, hero_card)

    def test_portfolio_views_use_ledger_records_not_sample_positions(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        homepage = Path("site/index.html").read_text(encoding="utf-8")
        portfolio_start = bundle.index('Jn==="portfolio"&&')
        overview_start = bundle.index('Jn==="overview"&&', portfolio_start)
        portfolio_view = bundle[portfolio_start:overview_start]
        for retired in ("ILLUSTRATIVE PORTFOLIO", "SAMPLE ONLY", "Sample portfolio",
                        "45%", "32%", "13%", "Four sample categories.",
                        "Sample allocation details"):
            self.assertNotIn(retired, portfolio_view)
        for required in ("Your portfolio", "Recorded positions", "Recorded asset value",
                         "No asset records yet", "B1.filter((e)=>e.value>0)"):
            self.assertIn(required, portfolio_view)
        self.assertIn("PORTFOLIO OVERVIEW", homepage)
        self.assertIn("Explore the markets. Understand the risks.", homepage)
        self.assertNotIn("SAMPLE ONLY", homepage)

    def test_dashboard_portfolio_reuses_home_preview_without_sample_allocation(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        portfolio_start = bundle.index('Jn==="portfolio"&&')
        overview_start = bundle.index('Jn==="overview"&&', portfolio_start)
        portfolio_view = bundle[portfolio_start:overview_start]
        for required in ("preview-portfolio-layout", "preview-portfolio-ring",
                         "preview-portfolio-core", "preview-portfolio-details",
                         "NO POSITIONS", "RECORDED VALUE", "B1.filter((e)=>Number(e.value)>0)"):
            self.assertIn(required, portfolio_view)
        for retired in ("45%", "32%", "13%", "Target allocation", "Sample portfolio"):
            self.assertNotIn(retired, portfolio_view)
        self.assertIn("Not yet available", portfolio_view)
        self.assertNotIn("No verified return history", portfolio_view)

    def test_react_homepage_renders_live_market_pulse_cards(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        start = bundle.index('X.showLiveMarket&&l("section",{className:"market-tape"')
        end = bundle.index('l("section",{className:"max-w-[1280px]', start)
        ticker = bundle[start:end]
        for required in ('market-tape-head', 'market-tape-track', 'market-tape-item',
                         '"data-market-symbol":"btc"', '"data-market-symbol":"eth"',
                         '"data-market-symbol":"xau"', '"data-market-symbol":"global"',
                         '"data-live-value":"",', '"data-live-status":"",',
                         '"data-live-change":""'):
            self.assertIn(required, ticker)
        self.assertNotIn("marquee-track", ticker)
        live = Path("site/live-fix-v2.js").read_text(encoding="utf-8")
        self.assertIn("MutationObserver", live)
        self.assertIn("refreshMountedMarketTape", live)
        self.assertIn("data-market-symbol", live)

    def test_confirmed_fystack_assets_appear_in_portfolio_and_activity_refresh(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        self.assertIn("cryptoAssets:cryptoAssets", bundle)
        self.assertIn("Digital asset balances", bundle)
        self.assertIn('"/api/transactions?limit=100"', bundle)
        self.assertIn('"/api/me"', bundle)
        self.assertIn("balanceBaseUnits", bundle)
        self.assertIn("network_code", bundle)
        self.assertIn("Confirmed asset quantities", bundle)

    def test_wallet_deposit_and_bitcoin_withdrawal_actions_are_not_blocked_by_quality_pass(self):
        quality = Path("site/quality-pass.js").read_text(encoding="utf-8")
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        self.assertIn("Deposit and BTC withdrawal now have real customer pages", quality)
        self.assertNotIn('feature:"deposit"', quality)
        self.assertNotIn('feature:"withdrawal"', quality)
        self.assertIn('feature:"trading"', quality)
        self.assertIn('feature:"transfer"', quality)
        self.assertIn("function CryptoDepositAddressesPage()", bundle)
        self.assertIn("function BitcoinWithdrawalsPage({email=", bundle)
        self.assertIn('["deposits","Deposit",null]', bundle)
        self.assertIn('["withdrawals","Withdraw",null]', bundle)
        self.assertNotIn("bitcoin-wallet-dashboard.js", Path("site/index.html").read_text(encoding="utf-8"))

    def test_customer_deposit_and_withdraw_pages_support_multi_asset_selection_and_saved_addresses(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        deposit_start = bundle.index("function CryptoDepositAddressesPage()")
        deposit_end = bundle.index("function BitcoinWithdrawPage()", deposit_start)
        deposit = bundle[deposit_start:deposit_end]
        withdrawal_start = bundle.index("function BitcoinWithdrawalsPage")
        withdrawal_end = bundle.index("function CryptoDepositAddressesPage()", withdrawal_start)
        withdrawal = bundle[withdrawal_start:withdrawal_end]
        self.assertIn("assetPriority=(v)=>({BTC:0,ETH:1,USDC:2,USDT:3}", deposit)
        self.assertIn("orderedAddresses.map((item,index)", deposit)
        self.assertIn("cryptoBadge(item.symbol,44)", deposit)
        self.assertIn("cryptoNetworkBadge(item.network_code,22)", deposit)
        self.assertIn("available_balance||item.balance", deposit)
        self.assertIn('children:"Deposit"', bundle)
        self.assertIn('children:"Withdraw"', bundle)
        self.assertIn("function BitcoinWithdrawalsPage({email=", withdrawal)
        self.assertIn("cryptoBadge(v,40)", bundle)
        self.assertIn("cryptoNetworkBadge(selected.network_code,22)", withdrawal)
        self.assertIn("function cryptoBadge(symbol,size=44)", bundle)
        self.assertIn("function cryptoNetworkBadge(code,size=24)", bundle)
        self.assertIn('/api/crypto/deposit-addresses', withdrawal)
        self.assertIn('/api/crypto/withdrawal-addresses', withdrawal)
        self.assertIn('/api/crypto/withdrawals', withdrawal)
        self.assertIn("Add withdrawal address", withdrawal)
        self.assertIn("Manage (", withdrawal)
        self.assertIn("Recent withdrawal requests", withdrawal)
        self.assertIn("crypto_withdrawals_enabled", withdrawal)
        self.assertIn("btc_withdrawals_enabled", withdrawal)
        self.assertIn("[showBook,setShowBook]=p.useState(false)", withdrawal)
        self.assertIn("children:showBook?", withdrawal)
        self.assertIn("setShowBook", withdrawal)
        self.assertNotIn("[book,setBook]", withdrawal)
        self.assertIn('item.receiving_enabled===true?"RECEIVING ACTIVE"', deposit)
        self.assertIn('item.address_source==="fystack_saved"?"SAVED ADDRESS"', deposit)
        self.assertIn("assetTitle(item)", deposit)

    def test_owner_hyper_wallet_flow_matches_multi_asset_customer_addresses_and_referral_codes(self):
        owner = Path("site/owner.js").read_text(encoding="utf-8")
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        self.assertIn("/api/owner/fystack/customer-referral-code?email=", owner)
        self.assertIn("customer_referral_code:referralCode", owner)
        self.assertIn("dashboard refreshes the assets Fystack currently whitelists", owner)
        self.assertNotIn("customer deposits will remain disabled", owner)
        self.assertIn("Copy referral code", bundle)
        self.assertIn("j.user?.referral_code", bundle)
        self.assertIn("mj.user.referral_code", bundle)
        self.assertIn("function CryptoDepositAddressesPage()", bundle)

    def test_customer_pages_hide_wallet_vendor_and_market_supplier_labels(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        ticker = Path("site/live-fix-v2.js").read_text(encoding="utf-8")
        popup = Path("site/button-fix.js").read_text(encoding="utf-8")
        helper = Path("site/upgrades.js").read_text(encoding="utf-8")
        for brand in ("Fystack", "FYSTACK", "Hyper", "CoinGecko", "Yahoo Finance", "Frankfurter"):
            self.assertNotIn(brand, bundle)
            self.assertNotIn(brand, popup)
            self.assertNotIn(brand, helper)
        for phrase in ("Fystack", "Yahoo Finance", "CoinGecko", "Render market proxy", "SOURCES RESPONDING", "source unavailable"):
            self.assertNotIn(phrase, ticker)
        self.assertIn("SUPPORTED RECEIVING NETWORKS", bundle)
        self.assertIn("Digital asset balances", bundle)
        self.assertIn("Market information updated", ticker)
        self.assertNotIn("Role placeholders", bundle)
        self.assertNotIn("Want the terminal?", bundle)
        self.assertNotIn("integrated terminal", bundle)

    def test_mobile_navigation_is_accessible_and_fits_short_viewports(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        self.assertIn('"aria-controls":CA==="dashboard"&&K?"customer-dashboard-navigation":"public-mobile-menu"', bundle)
        self.assertIn('id:"public-mobile-menu"', bundle)
        self.assertIn('"aria-controls":CA==="dashboard"&&K?"customer-dashboard-navigation":"public-mobile-menu"', bundle)
        self.assertIn('id:"customer-dashboard-navigation"', bundle)
        self.assertIn('className:"site-mobile-menu-toggle lg:hidden', bundle)
        self.assertIn("customer-dashboard-sidebar is-open block fixed", bundle)
        mobile_css = Path("site/mobile-layout.css").read_text(encoding="utf-8")
        self.assertIn("width: min(82vw, 330px) !important", mobile_css)
        self.assertIn("overflow-y: auto !important", mobile_css)
        self.assertIn("overscroll-behavior: contain", mobile_css)
        self.assertIn('className:"hidden sm:block px-3 sm:px-4 py-2', bundle)

    def test_static_home_and_help_hub_hide_disabled_notices_and_internal_urls(self):
        homepage = Path("site/index.html").read_text(encoding="utf-8")
        help_hub = Path("site/upgrades.js").read_text(encoding="utf-8")
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        self.assertIn("Customers with an assigned receiving wallet", homepage)
        self.assertNotIn("Deposits, withdrawals, trading, asset transfers and identity verification are currently disabled", homepage)
        self.assertNotIn("Deposits and withdrawals are currently disabled", homepage)
        self.assertNotIn("Service connection:", help_hub)
        self.assertNotIn("co-hub-api", help_hub)
        self.assertNotIn("No broker or exchange is connected.", homepage)
        self.assertNotIn("No broker or exchange is connected.", bundle)
        self.assertIn("ABOUT CAPE OREO INVESTING", bundle)
        self.assertNotIn("CURRENT WEBSITE GUIDE", bundle)

    def test_help_hub_hides_technical_diagnostics_and_unavailable_identity_tab(self):
        helper = Path("site/upgrades.js").read_text(encoding="utf-8")
        self.assertNotIn("co-hub-api", helper)
        self.assertNotIn("Service connection:", helper)
        self.assertNotIn("Health-check latency", helper)
        self.assertNotIn("Health checks recorded", helper)
        self.assertNotIn("Login stores a token in this tab", helper)
        self.assertNotIn("Market data refresh interval", helper)
        self.assertNotIn("Owner-verified payouts", helper)
        self.assertIn('var TABS = [["support","Support"],["status","Status & FAQs"],["referral","Referral"],["plans","Plans & Payouts"]];', helper)
        self.assertIn("Customers with an assigned receiving wallet can view supported digital-asset addresses.", helper)
        self.assertIn("Bitcoin withdrawal requests are available from confirmed balances", helper)

    def test_customer_surfaces_use_neutral_historical_receipt_labels(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        homepage = Path("site/index.html").read_text(encoding="utf-8")
        self.assertNotIn("NOT OWNER VERIFIED", bundle.upper())
        self.assertNotIn("NOT OWNER VERIFIED", homepage.upper())
        self.assertNotIn("Live not enabled for this account", bundle)
        self.assertNotIn("Deposits, withdrawals, trading, asset transfers and identity verification remain unavailable.", homepage)
        self.assertNotIn("HISTORICAL PAYOUT RECEIPTS", bundle)
        self.assertIn('id:"section-payouts"', bundle)
        self.assertIn("Historical receipt records", homepage)

    def test_highlighted_homepage_sections_and_disclaimers_are_removed(self):
        homepage = Path("site/index.html").read_text(encoding="utf-8")
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        service_worker = Path("site/sw.js").read_text(encoding="utf-8")
        removed_from_homepage = (
            "Recorded receipt value:",
            "Customer Feedback",
            "Customer feedback will only be published with the contributor’s permission.",
            "MARKET INFORMATION &nbsp;•&nbsp; GOLD & DIGITAL ASSETS &nbsp;•&nbsp; RISK FIRST",
            "This view shows account records only. It does not represent brokerage holdings, executed trades or assets held on your behalf.",
        )
        removed_from_bundle = (
            "Recorded receipt value:",
            "Explorer links are reference material only. This site has not independently confirmed sender, recipient, asset or amount.",
            "INVESTOR STORIES",
            "Investor Stories",
            "Customer feedback will only be published with the contributor’s permission.",
            "MARKET INFORMATION   •   GOLD & DIGITAL ASSETS   •   RISK FIRST",
            "This view shows account records only. It does not represent brokerage holdings, executed trades or assets held on your behalf.",
            "HISTORICAL PAYOUT RECEIPTS",
        )
        for phrase in removed_from_homepage:
            self.assertNotIn(phrase, homepage)
        for phrase in removed_from_bundle:
            self.assertNotIn(phrase, bundle)
        for retained in (
            "Payout History", 'id:"section-payouts"', 'id:"section-referral"',
            "Referral information", 'id:"section-faq"', "Everything, clearly.",
            "PORTFOLIO OVERVIEW", "View Dashboard →", "MARKET PULSE",
            'aria-label="Live market prices"', 'Jn==="portfolio"&&',
            '"/api/transactions?limit=100"',
        ):
            self.assertIn(retained, homepage + bundle)
        self.assertIn("20261229-remove-highlighted-copy-v1", homepage)
        self.assertIn("20261229-remove-highlighted-copy-v1", service_worker)

    def test_dashboard_drawer_uses_header_close_and_compact_mobile_width(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        css = Path("site/mobile-layout.css").read_text(encoding="utf-8")
        index = Path("site/index.html").read_text(encoding="utf-8")
        sw = Path("site/sw.js").read_text(encoding="utf-8")
        self.assertIn('if(CA==="dashboard"&&K)Ju(!af);else r(!u)', bundle)
        self.assertIn('aria-label":CA==="dashboard"&&K?', bundle)
        self.assertNotIn('!af&&f("button"', bundle)
        self.assertNotIn('"aria-label":"Open dashboard menu"', bundle)
        self.assertIn('af&&f("button",{type:"button","aria-label":"Close dashboard menu"', bundle)
        self.assertNotIn("customer-dashboard-close", bundle)
        self.assertIn("width: min(82vw, 330px) !important", css)
        self.assertIn("right: auto !important", css)
        self.assertIn("top: calc(var(--co-safe-top) + var(--co-site-header-height)) !important", css)
        self.assertIn("#root > div > header", css)
        self.assertIn('mobile-layout.css?v=20261225-home-images-v7', index)
        self.assertIn("'./mobile-layout.css'", sw)

    def test_help_button_sits_above_mobile_browser_toolbar(self):
        helper = Path("site/upgrades.js").read_text(encoding="utf-8")
        self.assertIn('bottom:calc(92px + env(safe-area-inset-bottom, 0px))', helper)

    def test_dashboard_mobile_layout_uses_sticky_toggle_and_full_height_drawer(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        homepage = Path("site/index.html").read_text(encoding="utf-8")
        mobile_css = Path("site/mobile-layout.css").read_text(encoding="utf-8")
        self.assertIn("customer-dashboard-shell", bundle)
        self.assertIn("site-mobile-menu-toggle", bundle)
        self.assertNotIn('!af&&f("button"', bundle)
        self.assertIn("customer-dashboard-sidebar is-open", bundle)
        self.assertIn('"aria-label":"Dashboard navigation"', bundle)
        self.assertIn("customer-dashboard-content", bundle)
        self.assertIn('href="/mobile-layout.css?v=20261225-home-images-v7"', homepage)
        self.assertIn("@media (max-width: 1023px)", mobile_css)
        self.assertIn("100dvh", mobile_css)
        self.assertIn("--co-safe-top: env(safe-area-inset-top, 0px)", mobile_css)
        self.assertIn("overflow-x: clip", mobile_css)
        self.assertIn("min-height: 48px", mobile_css)
        self.assertIn("prefers-reduced-motion", mobile_css)

    def test_mobile_navigation_uses_one_header_control_for_public_and_dashboard_pages(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        css = Path("site/mobile-layout.css").read_text(encoding="utf-8")
        self.assertIn('className:"site-mobile-menu-toggle lg:hidden', bundle)
        self.assertIn('onClick:()=>{if(CA==="dashboard"&&K)Ju(!af);else r(!u)}', bundle)
        self.assertIn('aria-expanded":CA==="dashboard"&&K?af:u', bundle)
        self.assertIn('aria-controls":CA==="dashboard"&&K?"customer-dashboard-navigation":"public-mobile-menu"', bundle)
        self.assertNotIn('!af&&f("button"', bundle)
        self.assertIn('af&&f("button",{type:"button","aria-label":"Close dashboard menu"', bundle)
        self.assertIn('p.useEffect(()=>{if(K&&(CA==="login"||CA==="register")){hA("dashboard");Rn("overview")}r(false);Ju(false);i(false)},[K,CA])', bundle)
        self.assertIn("position: fixed !important", css)
        self.assertIn("max-height: calc(100dvh - var(--co-safe-top) - var(--co-site-header-height) - var(--co-safe-bottom) - 20px) !important", css)
        self.assertIn("grid-template-columns: minmax(0, 1fr) !important", css)
        self.assertIn("overflow-y: auto !important", css)

    def test_signed_in_dashboard_uses_only_one_mobile_menu(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        css = Path("site/mobile-layout.css").read_text(encoding="utf-8")
        self.assertEqual(bundle.count('className:"site-mobile-menu-toggle lg:hidden'), 1)
        self.assertIn('onClick:()=>{if(CA==="dashboard"&&K)Ju(!af);else r(!u)}', bundle)
        self.assertIn('u&&!(CA==="dashboard"&&K)&&f("div",{id:"public-mobile-menu"', bundle)
        self.assertNotIn('!af&&f("button"', bundle)
        self.assertNotIn("customer-dashboard-menu-toggle", bundle)
        self.assertIn("#root #public-mobile-menu", css)
        self.assertIn("max-height: calc(100dvh - var(--co-safe-top) - var(--co-site-header-height) - var(--co-safe-bottom) - 20px) !important", css)
        self.assertIn("customer-dashboard-sidebar.is-open", css)

    def test_market_and_activity_tables_keep_their_width_on_mobile(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        css = Path("site/mobile-layout.css").read_text(encoding="utf-8")
        self.assertIn('className:"market-table-scroll mt-4 overflow-x-auto"', bundle)
        self.assertIn('className:"market-data-table w-full min-w-[980px]', bundle)
        self.assertIn('className:"activity-table-scroll mt-3 overflow-x-auto"', bundle)
        self.assertIn('className:"activity-data-table w-full min-w-[720px]', bundle)
        self.assertIn("min-width: 980px !important", css)
        self.assertIn("min-width: 720px !important", css)
        self.assertIn("position: sticky", css)
        self.assertIn("overflow-x: auto !important", css)
        self.assertIn("Swipe horizontally to view all market columns.", bundle)

    def test_crypto_address_refresh_prevents_duplicate_requests_and_reports_timeouts_clearly(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        start = bundle.index("function CryptoDepositAddressesPage()")
        end = bundle.index("function BitcoinWithdrawPage()", start)
        page = bundle[start:end]
        self.assertIn("const requestInFlight=p.useRef(false)", page)
        self.assertIn("if(requestInFlight.current)return", page)
        self.assertIn('}},75000)', page)
        self.assertIn("The address service took too long to respond.", page)
        self.assertNotIn("setAddresses([])", page)

    def test_public_mobile_menu_is_compact_and_stacked(self):
        css = Path("site/mobile-layout.css").read_text(encoding="utf-8")
        self.assertIn("grid-template-columns: minmax(0, 1fr) !important", css)
        self.assertIn("width: min(360px, calc(100vw - 24px))", css)
        self.assertIn("#root #public-mobile-menu > button", css)

    def test_mobile_menu_assets_are_explicitly_versioned_together(self):
        homepage = Path("site/index.html").read_text(encoding="utf-8")
        worker = Path("site/sw.js").read_text(encoding="utf-8")
        css = Path("site/mobile-layout.css").read_text(encoding="utf-8")
        self.assertIn('mobile-layout.css?v=20261225-home-images-v7', homepage)
        self.assertIn('cape-inline-1.js?v=20261229-remove-highlighted-copy-v1', homepage)
        self.assertIn("const CACHE = 'cape-oreo-v79-shell';", worker)
        self.assertIn("'./mobile-layout.css?v=20261225-home-images-v7'", worker)
        self.assertIn("'./js/cape-inline-1.js?v=20261229-remove-highlighted-copy-v1'", worker)
        self.assertIn("flex-direction: column !important", css)
        self.assertIn('button[aria-label="Open dashboard menu"]', css)
        self.assertIn("#root #public-mobile-menu > button", css)

    def test_public_menu_is_a_single_column_scroll_panel_on_mobile(self):
        css = Path("site/mobile-layout.css").read_text(encoding="utf-8")
        self.assertIn("#root #public-mobile-menu", css)
        self.assertIn("display: flex !important", css)
        self.assertIn("flex-direction: column !important", css)
        self.assertIn("overflow-y: auto !important", css)
        self.assertIn("max-height: calc(100dvh - env(safe-area-inset-top, 0px) - 70px - env(safe-area-inset-bottom, 0px) - 24px) !important", css)

    def test_referral_code_validator_accepts_legacy_and_backend_issued_codes(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        # Older account codes can contain 6 or 8 characters; the backend's
        # current registration path can issue 16-character hexadecimal codes.
        self.assertIn(r"function dc(A)", bundle)
        self.assertIn(r"!/^[A-Z0-9]{6,16}$/.test(u)", bundle)
        self.assertIn(r'referralCode:z||"NONE"', bundle)

    def test_logged_out_header_shows_login_and_register_without_profile_icon(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        self.assertNotIn('"aria-label":"User account"', bundle)
        self.assertIn('className:"hidden sm:block text-[14px] font-medium px-3 py-2 btn-glass !bg-transparent whitespace-nowrap",children:g.navLogin', bundle)
        self.assertIn('children:g.navRegister', bundle)
        # The profile/avatar remains available inside the authenticated branch.
        self.assertIn('K?f(pA,{children:[f("span",{className:"hidden sm:inline-flex items-center gap-4', bundle)
        self.assertIn('children:K.name', bundle)

    def test_registration_copy_matches_email_verified_self_service_access(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        homepage = Path("site/index.html").read_text(encoding="utf-8")
        security_panel = Path("site/button-fix.js").read_text(encoding="utf-8")
        # The compatibility sanitizer intentionally contains the retired wording
        # as a match pattern; exclude that helper while checking rendered/default copy.
        start = bundle.index("function cleanAccountAccessCopy")
        end = bundle.index("function th(A)", start)
        rendered_bundle = bundle[:start] + bundle[end:]
        stale = ("wait for operator approval", "wait for the operator to approve the account",
                 "account access may also require operator approval",
                 "operator approval may be required before account access")
        for phrase in stale:
            self.assertNotIn(phrase, (rendered_bundle + homepage + security_panel).lower())
        self.assertIn("function cleanAccountAccessCopy", bundle)
        self.assertIn("New accounts do not require owner approval", bundle)
        self.assertIn("New accounts do not require owner approval", homepage)

    def test_portfolio_copy_does_not_claim_broker_holdings(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        self.assertIn("Market information does not represent a trade or investment recommendation.", bundle)
        self.assertIn('dashPortfolio:"Portfolio"', bundle)
        portfolio_start = bundle.index('Jn==="portfolio"&&')
        overview_start = bundle.index('Jn==="overview"&&', portfolio_start)
        portfolio_view = bundle[portfolio_start:overview_start]
        self.assertIn("No asset records yet", portfolio_view)
        self.assertIn("Recorded asset value", portfolio_view)
        self.assertNotIn("SAMPLE ONLY", portfolio_view)
        self.assertNotIn("45%", portfolio_view)
        homepage = Path("site/index.html").read_text(encoding="utf-8")
        self.assertIn("animation:capePreviewRingOrbit 8s linear infinite !important", homepage)
        self.assertIn("-webkit-animation:capePreviewRingOrbit 8s linear infinite !important", homepage)
        self.assertIn("@keyframes capePreviewAuraOrbit", homepage)
        self.assertIn("animation-duration:14s!important", homepage)
        self.assertIn("animation-duration:48s!important", homepage)
        self.assertIn('id="co-market-updated"', homepage)
        ticker = Path("site/live-fix-v2.js").read_text(encoding="utf-8")
        self.assertIn('cryptoQuote("BTC","BTC-USD")', ticker)
        self.assertIn('cryptoQuote("ETH","ETH-USD")', ticker)
        self.assertIn('source:"Market information"', ticker)
        self.assertIn("Last available quote", ticker)
        self.assertIn("failed?60000:REFRESH_MS", ticker)
        self.assertIn("Time not reported", ticker)
        self.assertIn("window.location&&window.location.origin", ticker)
        self.assertIn('setStatus(symbol,null,"Quote temporarily unavailable")', ticker)
        self.assertIn("data-live-change", homepage)
        self.assertIn(".market-tape-change[data-direction=\"up\"]", homepage)
        self.assertIn("animation:marketTape 24s linear infinite", homepage)
        self.assertIn("changePct", ticker)
        self.assertIn('c.setAttribute("data-direction",changePct>0?"up":changePct<0?"down":"flat")', ticker)
        self.assertIn("animation:marketTape 24s linear infinite", homepage)
        self.assertIn("Of.current=null,n(e)", bundle)
        self.assertIn("@keyframes marketTape", homepage)
        self.assertIn("@keyframes tapeCardSweep", homepage)
        self.assertIn("market-tape-item::before", homepage)
        self.assertIn('class="market-tape"', homepage)
        self.assertIn('data-market-symbol="btc"', homepage)
        self.assertIn('data-market-symbol="eth"', homepage)
        self.assertIn('data-market-symbol="xau"', homepage)
        self.assertIn('data-market-symbol="global"', homepage)

    def test_registration_security_check_uses_accessible_inline_dialog(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        self.assertNotIn("window.prompt(\"Security check:", bundle)
        self.assertIn('setAttribute("role","dialog")', bundle)
        self.assertIn('setAttribute("aria-modal","true")', bundle)
        self.assertIn('textContent=cj.question', bundle)

    def test_public_learning_content_uses_no_illustrative_portfolio_tag(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        self.assertNotIn('risk:"Illustrative example. Actual allocations may differ."', bundle)
        self.assertIn('risk:"Allocation weights can change as markets move."', bundle)

    def test_login_does_not_advertise_inert_remember_me_option(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        self.assertNotIn('checked:xn.remember', bundle)
        self.assertNotIn('remember:!1', bundle)
        self.assertNotIn('g.loginRemember', bundle)
        self.assertNotIn("your sign-in can remain active for up to 14 days in this tab and ends when the tab is closed", bundle.lower())

    def test_registration_error_messages_do_not_expose_backend_payloads(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        self.assertNotIn("_.message||jl(_)||g.errAccountExists", bundle)
        self.assertIn('jl({..._,action:"register"})', bundle)
        self.assertIn("Registration could not be completed. Please review your details and try again.", bundle)

    def test_login_and_verification_errors_never_render_backend_payloads(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        start = bundle.index("async function capeCloudLogin")
        end = bundle.index("async function capePushLocalToCloud", start)
        login = bundle[start:end]
        self.assertNotIn("j?.error", login)
        self.assertNotIn("j?.message", login)
        self.assertNotIn("rj?.message", login)
        self.assertNotIn("rj?.email_note", login)
        self.assertIn("Email verification is required before you can sign in.", login)
        self.assertIn("Account access is temporarily unavailable. Please try again later.", login)
        self.assertIn("We could not sign you in. Please check your email and password and try again.", login)

    def test_login_session_copy_matches_tab_scoped_storage(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        self.assertNotIn("Your sign-in can remain active for up to 14 days in this tab and ends when the tab is closed.", bundle)
        self.assertNotIn("checked:xn.remember", bundle)
        self.assertNotIn("remember:_.remember", bundle)

    def test_password_reset_token_is_removed_before_form_submission(self):
        page = Path("site/reset-password.html").read_text(encoding="utf-8")
        script = Path("site/js/reset-password.js").read_text(encoding="utf-8")
        self.assertEqual(page.count('minlength="12"'), 2)
        self.assertIn('name="referrer" content="no-referrer"', page)
        self.assertLess(script.index("history.replaceState"), script.index("form.addEventListener"))
        self.assertIn("referrerPolicy:'no-referrer'", script)
        self.assertIn("cache:'no-store'", script)

    def test_email_verification_link_is_removed_and_not_referred(self):
        page = Path("site/verify-email.html").read_text(encoding="utf-8")
        script = Path("site/js/verify-email.js").read_text(encoding="utf-8")
        self.assertIn('name="referrer" content="no-referrer"', page)
        self.assertLess(script.index("history.replaceState"), script.index("const controller"))
        self.assertIn("referrerPolicy:'no-referrer'", script)

    def test_legal_contacts_and_privacy_copy_match_current_site(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        self.assertNotIn("support@capeoreo.com", bundle)
        self.assertNotIn("Insert the legal entity name and a monitored privacy contact", bundle)
        self.assertIn("Email: capeoreoinvestments@gmail.com", bundle)
        self.assertIn("does not set advertising or analytics cookies", bundle)
        self.assertNotIn("We use cookies and similar technologies", bundle)

    def test_privacy_policy_matches_active_backend_region(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        self.assertIn("including the United States", bundle)
        self.assertNotIn("Frankfurt region", bundle)

    def test_privacy_security_copy_matches_postgresql_backend(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        start = bundle.index("privacyS7Body:")
        end = bundle.index("privacyS8Title:", start)
        security = bundle[start:end]
        self.assertIn("one-way protection", security)
        self.assertIn("not stored in plain text", security)
        self.assertIn("authenticated sessions", security)
        self.assertIn("not separately encrypted", security)
        self.assertIn("independent security audit", security)

    def test_privacy_policy_does_not_claim_identity_verification_is_active(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        start = bundle.index("privacyS4Body:")
        end = bundle.index("privacyS5Title:", start)
        legal_basis = bundle[start:end]
        self.assertNotIn("KYC/AML requirements", legal_basis)
        self.assertIn("does not currently provide identity verification", legal_basis)
        self.assertIn("Compliance with legal obligations that apply", legal_basis)

    def test_embedded_editor_uses_signed_owner_sessions_not_raw_passcodes(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        self.assertIn('sessionStorage.setItem("cape-oreo-owner-session",J.ownerToken)', bundle)
        self.assertIn('sessionStorage.removeItem("cape-oreo-owner-session")', bundle)
        self.assertIn('gc=async()=>{try{return sessionStorage.getItem("cape-oreo-owner-session")||""}', bundle)
        self.assertNotIn('sessionStorage.setItem("cape-oreo-owner-passcode",Gc)', bundle)
        self.assertNotIn('crypto.subtle.digest("SHA-256",new TextEncoder().encode(P))', bundle)

    def test_embedded_editor_owner_requests_send_signed_token(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        self.assertIn('body:{ownerToken:n,settings:A}', bundle)
        self.assertIn('body:{ownerToken:n,wallets:u}', bundle)
        self.assertIn('ownerToken:token', bundle)
        self.assertIn('if(!V.ok||!J.ok||!J.ownerToken)', bundle)

    def test_embedded_editor_deletes_backend_account_before_local_cleanup(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        start = bundle.index("j4=async(e)=>")
        end = bundle.index(",D4=(e)=>", start)
        deletion = bundle[start:end]
        self.assertIn('"/api/admin/account/delete"', deletion)
        self.assertIn('confirmEmail:email', deletion)
        self.assertIn('ownerToken:ownerToken', deletion)
        self.assertLess(deletion.index("if(!result.ok)"), deletion.index('S("records.delete"'))
        self.assertNotIn('"/api/account/delete"', deletion)

    def test_embedded_editor_requires_exact_email_before_permanent_delete(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        self.assertIn("Type the exact account email to confirm", bundle)
        self.assertIn('deleteConfirmEmail.trim().toLowerCase()!==String(Y.email||"").trim().toLowerCase()', bundle)
        self.assertIn('disabled:deleteConfirmEmail.trim().toLowerCase()!==String(Y.email||"").trim().toLowerCase()', bundle)

    def test_embedded_editor_does_not_create_local_only_customer_accounts(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        self.assertNotIn("Starting Demo Balance", bundle)
        self.assertNotIn("Create Client", bundle)
        self.assertIn("New account access is created through public registration and email verification.", bundle)

    def test_embedded_editor_status_changes_authenticate_and_use_only_the_status_endpoint(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        start = bundle.index("Ko=async(e,o)=>")
        end = bundle.index(",P1=async", start)
        status_request = bundle[start:end]
        self.assertIn("ownerToken:token", status_request)
        self.assertIn('"/api/registration/status"', status_request)
        self.assertNotIn('"/api/register"', status_request)
        self.assertNotIn('"/api/settings"', status_request)
        self.assertIn("Owner session expired. Unlock the Editor again.", status_request)

    def test_embedded_editor_status_fallback_queues_only_the_registration_status_request(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        start = bundle.index("if(!y.ok){DA(")
        end = bundle.index("else DA", start)
        fallback = bundle[start:end]
        self.assertIn('Wl("registration-status","/api/registration/status"', fallback)
        self.assertNotIn('"/api/settings"', fallback)

    def test_customer_settings_exposes_secure_self_service_account_closure(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        self.assertIn('"/api/account/delete"', bundle)
        self.assertIn("current_password:password", bundle)
        self.assertIn("confirmEmail:email", bundle)
        self.assertIn("Close account", bundle)
        self.assertIn("Enter your exact account email and current password to confirm.", bundle)
        self.assertIn("capeClearToken();n3.current=null;In(null)", bundle)

    def test_customer_account_closure_requires_signed_in_user_and_matching_email(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        start = bundle.index("closeAccountSubmit=async(e)=>")
        end = bundle.index(";p.useEffect", start)
        handler = bundle[start:end]
        self.assertIn("!K||!capeGetToken()", handler)
        self.assertIn("email!==expected", handler)
        self.assertIn("if(!password)", handler)
        self.assertIn('"/api/account/delete"', handler)


    def test_registration_success_notice_has_a_functional_resend_verification_action(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        expected = ("Your account has been created. Please check your email for a verification link. "
                    "If it has not arrived, use the Resend verification option or check your spam folder.")
        self.assertIn('bc("' + expected + '")', bundle)
        self.assertIn('setVerificationNoticeEmail(v)', bundle)
        self.assertIn('An(capeApiBase(),"/api/resend-verification",{email})', bundle)
        self.assertIn('verificationNoticeEmail&&f("div"', bundle)
        self.assertIn('children:resendVerificationBusy?"Sending…":"Resend verification email"', bundle)
        self.assertIn("setResendVerificationFeedback", bundle)
        notice_position = bundle.index('verificationNoticeEmail&&f("div"')
        resend_position = bundle.index('An(capeApiBase(),"/api/resend-verification",{email})')
        self.assertGreater(notice_position, 0)
        self.assertGreater(resend_position, 0)

    def test_sign_in_email_verification_error_exposes_resend_action_for_entered_email(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        email_not_verified = bundle.index('if(r.status===403&&j?.code==="EMAIL_NOT_VERIFIED")')
        login_handler = bundle.index('if(!cloud.ok){if(cloud.reason==="email_not_verified")')
        login_form = bundle.index('CA==="login"&&!K&&f("div"')
        resend_control = bundle.index('verificationNoticeEmail&&f("div"', login_form)
        error_control = bundle.index('er.general&&l("p"', login_form)
        resend_handler = bundle.index('resendVerification=async()=>')
        api_call = bundle.index('An(capeApiBase(),"/api/resend-verification",{email})', resend_handler)
        self.assertIn('reason:"email_not_verified"', bundle[email_not_verified:email_not_verified + 400])
        self.assertNotIn('capeRawFetch(base+"/api/resend-verification"', bundle[email_not_verified:login_handler])
        self.assertIn('setVerificationNoticeEmail(email)', bundle[login_handler:login_form])
        self.assertLess(error_control, resend_control)
        self.assertIn('verificationNoticeEmail||xn.email', bundle[resend_handler:api_call])
        self.assertIn('disabled:resendVerificationBusy', bundle[resend_control:resend_control + 450])
        self.assertIn('children:resendVerificationBusy?"Sending…":"Resend verification email"', bundle[resend_control:resend_control + 600])
        self.assertIn('resendVerificationFeedbackError?"alert":"status"', bundle[resend_control:resend_control + 1000])
        self.assertIn('text-red-200', bundle[resend_control:resend_control + 1000])
        self.assertIn('EMAIL_DELIVERY_UNAVAILABLE', bundle)
        self.assertIn('Any previously issued link remains valid', bundle)

    def test_registration_notice_gives_professional_email_verification_guidance(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        self.assertIn('bc("Your account has been created. Please check your email for a verification link.', bundle)
        self.assertIn('q("Your account has been created. Please check your email for a verification link. If it has not arrived, use the Resend verification option or check your spam folder."', bundle)
        self.assertNotIn("Verification email delivery could not be confirmed", bundle)
        self.assertIn('In(HA),bc(""),setVerificationNoticeEmail(""),setResendVerificationFeedback(""),Ml(HA.name)', bundle)
        self.assertNotIn('bc("Registration request received.', bundle)

    def test_customer_navigation_wins_over_delayed_initial_session_restore(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        self.assertIn("const userNavigationIntentRef=p.useRef(false)", bundle)
        self.assertIn('document.addEventListener("pointerdown",markRestoreIntent,true)', bundle)
        self.assertIn('document.addEventListener("click",markRestoreIntent,true)', bundle)
        self.assertIn('document.addEventListener("keydown",markRestoreIntent,true)', bundle)
        self.assertIn('if(!userNavigationIntentRef.current&&z&&typeof z==="object")', bundle)
        self.assertIn('if(!userNavigationIntentRef.current&&(!z||!z.user))', bundle)
        self.assertIn("stopRestoreIntentTracking()", bundle)

    def test_first_dashboard_action_after_sign_in_uses_synchronous_session_reference(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        self.assertIn('n3.current=HA;In(HA),bc("")', bundle)
        self.assertIn('Yc=()=>{if(!(K||n3.current)){gA("login");return}', bundle)
        self.assertIn('Wc=()=>{if(!(K||n3.current)){gA("login");return}', bundle)
        self.assertIn('if(!(K||n3.current)&&["deposit","withdraw","trade","transfer","activity","settings","verification","notifications"].includes(e))', bundle)
        self.assertIn('if((K||n3.current)&&(e==="register"||e==="login"))', bundle)
        self.assertIn('if(!(K||n3.current)&&e==="dashboard")', bundle)
        self.assertIn('w1=()=>{n3.current=null,capeClearToken(),In(null)', bundle)
        self.assertIn('n3.current=restored;In(restored);', bundle)

    def test_public_page_renders_after_bounded_session_restore_wait(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        self.assertIn('let restoreFallback=window.setTimeout(()=>cv(!0),3000)', bundle)
        self.assertIn('f2().catch(()=>{}).finally(()=>{window.clearTimeout(restoreFallback);stopRestoreIntentTracking()})', bundle)

    def test_crypto_quotes_have_binance_fallback_when_primary_market_feed_is_missing(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        self.assertIn('const binanceSymbols={btc:"BTCUSDT"', bundle)
        self.assertIn('/api/market/binance/ticker/24hr?symbols=', bundle)
        self.assertIn('JSON.stringify(Object.values(binanceSymbols))', bundle)
        self.assertIn('if(priceMap.usdt==null)priceMap.usdt=1', bundle)

    def test_enforced_csp_allows_only_same_origin_homepage_preview_and_keeps_private_pages_blocked(self):
        raw = Path("site/_headers").read_text(encoding="utf-8")
        sections = {}
        current = None
        for line in raw.splitlines():
            if line and not line[0].isspace() and line.startswith("/"):
                current = line.strip()
            elif current:
                sections.setdefault(current, []).append(line.strip())

        global_policy = next(
            (line.split(":", 1)[1].strip() for line in sections.get("/*", [])
             if line.startswith("Content-Security-Policy:")),
            ""
        )
        self.assertTrue(global_policy, "Missing enforced CSP for all static pages")
        directives = {}
        for item in global_policy.split(";"):
            parts = item.strip().split(None, 1)
            if parts:
                directives[parts[0]] = parts[1] if len(parts) > 1 else ""
        self.assertEqual(directives.get("script-src"), "'self'")
        self.assertEqual(directives.get("script-src-attr"), "'none'")
        self.assertEqual(directives.get("object-src"), "'none'")
        self.assertEqual(directives.get("frame-ancestors"), "'self'")

        root_policy = next(
            (line.split(":", 1)[1].strip() for line in sections.get("/", [])
             if line.startswith("Content-Security-Policy:")),
            ""
        )
        index_policy = next(
            (line.split(":", 1)[1].strip() for line in sections.get("/index.html", [])
             if line.startswith("Content-Security-Policy:")),
            ""
        )
        self.assertIn("frame-ancestors 'self'", root_policy)
        self.assertIn("frame-ancestors 'self'", index_policy)

        editor_rules = sections.get("/editor.html", [])
        self.assertIn("! Content-Security-Policy", editor_rules)
        editor_policy = next(
            (line.split(":", 1)[1].strip() for line in editor_rules
             if line.startswith("Content-Security-Policy:")),
            ""
        )
        self.assertIn("script-src 'self'", editor_policy)
        self.assertIn("script-src-attr 'none'", editor_policy)
        self.assertNotIn("script-src 'self' 'unsafe-inline'", editor_policy)
        self.assertIn("frame-ancestors 'none'", editor_policy)
        owner_rules = sections.get("/owner.html", [])
        owner_policy = next(
            (line.split(":", 1)[1].strip() for line in owner_rules
             if line.startswith("Content-Security-Policy:")),
            ""
        )
        self.assertIn("frame-ancestors 'none'", owner_policy)

    def test_csp_protected_pages_do_not_depend_on_inline_scripts_or_event_handlers(self):
        from html.parser import HTMLParser

        class MarkupAudit(HTMLParser):
            def __init__(self):
                super().__init__()
                self.inline_scripts = []
                self.inline_handlers = []

            def handle_starttag(self, tag, attrs):
                values = dict(attrs)
                if tag.lower() == "script" and not values.get("src"):
                    self.inline_scripts.append(tag)
                for name, value in attrs:
                    if name.lower().startswith("on"):
                        self.inline_handlers.append((name, value))

        for page in ("index.html", "verify-email.html", "reset-password.html", "owner.html"):
            audit = MarkupAudit()
            audit.feed(Path("site", page).read_text(encoding="utf-8"))
            with self.subTest(page=page):
                self.assertEqual(audit.inline_scripts, [])
                self.assertEqual(audit.inline_handlers, [])

    def test_owner_and_editor_routes_keep_private_response_headers(self):
        raw = Path("site/_headers").read_text(encoding="utf-8")
        sections = {}
        current = None
        for line in raw.splitlines():
            if line and not line[0].isspace() and line.startswith("/"):
                current = line.strip()
            elif current:
                sections.setdefault(current, []).append(line.strip())

        for route in ("/editor.html", "/owner.html", "/owner.js"):
            with self.subTest(route=route):
                rules = sections.get(route, [])
                self.assertTrue(any(x.lower().startswith("cache-control:") and "no-store" in x.lower() for x in rules))
                self.assertTrue(any(x.lower() == "x-robots-tag: noindex, nofollow" for x in rules))

    def test_private_asset_headers_explicitly_override_cloudflare_defaults(self):
        raw = Path("site/_headers").read_text(encoding="utf-8")
        sections = {}
        current = None
        for line in raw.splitlines():
            if line and not line[0].isspace() and line.startswith("/"):
                current = line.strip()
                sections[current] = []
            elif current:
                sections[current].append(line.strip())

        for route in ("/editor.html", "/owner.html", "/owner.js"):
            with self.subTest(route=route):
                self.assertIn("! Cache-Control", sections.get(route, []))
        for route in ("/editor.html", "/owner.html"):
            with self.subTest(route=route):
                self.assertIn("! X-Frame-Options", sections.get(route, []))

    def test_visual_editor_has_deployable_static_asset_marker(self):
        editor = Path("site/editor.html").read_text(encoding="utf-8")
        self.assertIn("visual-editor-2026-12", editor)
        self.assertIn("<title>Cape Oreo — Visual Editor</title>", editor)

    def test_auth_uses_same_origin_worker_proxy_and_bounded_single_attempts(self):
        worker = Path("worker.js").read_text(encoding="utf-8")
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")

        self.assertIn('pathname.startsWith("/api/")', worker)
        self.assertIn('requestOrigin !== url.origin', worker)
        self.assertIn('fetchSite === "cross-site"', worker)
        self.assertIn('headers.set("Origin", BACKEND_TRUSTED_ORIGIN)', worker)
        self.assertIn('headers.delete("cookie")', worker)
        self.assertIn('headers.delete("transfer-encoding")', worker)
        self.assertIn("body = await request.arrayBuffer()", worker)
        self.assertIn("body.byteLength > 1024 * 1024", worker)
        self.assertIn('"Cache-Control", "no-store"', worker)

        self.assertIn('function capeApiBase(){return typeof window!=="undefined"?window.location.origin', bundle)
        self.assertIn('u.hostname==="cape-oreo-backend-3.onrender.com"&&typeof window!=="undefined")return window.location.origin', bundle)
        self.assertIn('An=async(A,n,u,timeoutMs=12000)', bundle)
        self.assertIn('Fe(Zt(e,"/api/captcha"),30000', bundle)
        self.assertIn('An(e,"/api/register",c,30000)', bundle)
        self.assertIn('Z4=async(e,o)=>{let result=await ga(e,o);return{...result,unreachable:result.status===0}}', bundle)
        self.assertIn('capeRawFetch(base+"/api/login"', bundle)
        self.assertIn('},30000),j=null', bundle)
    def test_primary_navigation_scroll_resets_document_containers_after_react_page_commit(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        helper_start = bundle.index("function resetNavigationScroll()")
        helper_end = bundle.index("function Ah(", helper_start)
        helper = bundle[helper_start:helper_end]
        self.assertIn("document.scrollingElement||document.documentElement", helper)
        self.assertIn("document.documentElement.scrollTop=0", helper)
        self.assertIn("document.body.scrollTop=0", helper)
        self.assertIn('window.scrollTo({top:0,left:0,behavior:"instant"})', helper)
        self.assertIn("requestAnimationFrame(()=>{reset();requestAnimationFrame(reset)})", helper)
        self.assertIn("window.setTimeout(reset,160)", helper)
        self.assertIn('Of.current=null,n(e),r(!1),i(!1),resetNavigationScroll()', bundle)

    def test_primary_navigation_cancels_stale_home_section_restore(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")

        self.assertIn(
            'stopHomeSectionRestore=()=>{Do.current=!0,io("top"),Of.current=null}',
            bundle,
        )

        nav_start = bundle.index("gA=(e)=>{")
        nav_end = bundle.index(",jo=", nav_start)
        primary_navigation = bundle[nav_start:nav_end]
        self.assertIn("stopHomeSectionRestore()", primary_navigation)
        self.assertLess(
            primary_navigation.index("stopHomeSectionRestore()"),
            primary_navigation.index('if(e==="register")'),
        )

        terminal_start = bundle.index("XA=(e)=>{")
        terminal_end = bundle.index(",m4=", terminal_start)
        terminal_navigation = bundle[terminal_start:terminal_end]
        self.assertIn("stopHomeSectionRestore()", terminal_navigation)
        self.assertIn("FA=(e)=>{stopHomeSectionRestore()", bundle)
        self.assertIn(
            'children:V1.map(([e,o])=>l("button",{onClick:()=>gA(o)',
            bundle,
        )

        # Deep-link section restoration remains available on initial page load;
        # explicit navigation marks that one-time restore complete and resets
        # the remembered section so it cannot override the top-of-page reset.
        self.assertIn('Do.current=!0;let e=window.setTimeout(()=>{let o=document.getElementById(`section-${Mn}`)', bundle)
        self.assertIn('o.scrollIntoView({behavior:"instant",block:"start"})', bundle)

    def test_transaction_history_uses_authenticated_backend_ledger_endpoint(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        self.assertIn('"/api/transactions?limit=100"', bundle)
        self.assertIn('headers.Authorization="Bearer "+token', bundle)
        self.assertIn('K1=kn.map((e,o)=>', bundle)
        self.assertIn('transactionHistoryLoading?"Loading transaction history…"', bundle)
        self.assertIn('Transaction history could not be loaded. Please refresh and try again.', bundle)
        self.assertIn('onClick:()=>qh(K?.email)', bundle)

    def test_portfolio_layout_displays_account_ledger_balances(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        mapper = bundle[:bundle.index("var m2=Object.create")]
        self.assertIn('pick(b,["total","total_balance","balance"])', mapper)
        self.assertIn('pick(b,["available","available_balance","cash"])', mapper)
        self.assertIn('pick(b,["reserved","pending_withdrawals"])', mapper)
        portfolio_start = bundle.index('Jn==="portfolio"&&')
        portfolio_end = bundle.index('Jn==="overview"&&', portfolio_start)
        portfolio = bundle[portfolio_start:portfolio_end]
        self.assertIn('children:eA(wn)', portfolio)
        self.assertIn('TOTAL LEDGER BALANCE', portfolio)
        for label in ("Account balance", "Available balance",
                      "Pending withdrawal reserve", "Posted net P&L"):
            self.assertIn('children:"' + label + '"', portfolio)

    def test_service_worker_shell_cache_revision_is_bumped_for_release(self):
        worker = Path("site/sw.js").read_text(encoding="utf-8")
        self.assertIn("const CACHE = 'cape-oreo-v79-shell';", worker)
        self.assertIn("'./mobile-layout.css'", worker)
        self.assertIn("'./js/cape-inline-1.js'", worker)
        self.assertIn("'./js/cape-inline-0.js'", worker)
        self.assertIn("const isScript = url.pathname.endsWith('.js');", worker)
        self.assertIn("if (isHTML || isScript)", worker)
        self.assertIn("fetch(event.request, {cache:'no-store'})", worker)
        registration = Path("site/js/cape-inline-3.js").read_text(encoding="utf-8")
        self.assertIn("updateViaCache: 'none'", registration)
        self.assertIn("reg.update().catch(function(){})", registration)
        self.assertNotIn("const CACHE = 'cape-oreo-v37-shell';", worker)
        self.assertNotIn("const CACHE = 'cape-oreo-v35-shell';", worker)
        self.assertNotIn("const CACHE = 'cape-oreo-v34-shell';", worker)


class EducationalArticleBodyCopyTests(unittest.TestCase):
    def setUp(self):
        self.bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        self.home = Path("site/index.html").read_text(encoding="utf-8")
        self.worker = Path("site/sw.js").read_text(encoding="utf-8")

    def test_risk_101_body_uses_the_supplied_copy(self):
        expected = (
            "Every investment carries risk. Understanding that risk is the first step to investing well, because return and risk are connected. "
            "An asset that can rise quickly can also fall quickly. The goal is not to remove risk completely. "
            "The goal is to understand the risk you are taking, size it properly, and have a plan before the market moves.",
            "The main risks in gold and crypto",
            "Volatility risk", "Concentration risk", "Liquidity risk", "Timing risk", "Operational risk",
            "How strategy manages risk", "Where returns can come from",
            "Returns are generated when the assets held rise in value, when rebalancing sells strength and buys weakness, and when cash is deployed after a fall rather than during excitement.",
            "Past performance is not a guarantee of future results. A strong year does not promise another strong year.",
            "Diversification reduces concentration, not all risk",
            "Position size and cash reserves matter",
        )
        for value in expected:
            with self.subTest(value=value):
                self.assertIn(value, self.bundle)

    def test_gold_and_digital_assets_body_uses_the_supplied_copy(self):
        expected = (
            "Gold and digital assets behave differently, and that difference is the point. They have different volatility, liquidity, history, and drivers. Used together, each asset can do a job the other cannot do as well.",
            "Gold: the ballast", "Crypto: the growth engine", "Cash: the flexibility",
            "How the combination can generate returns",
            "Imagine a simple example mix of 40 percent gold, 50 percent crypto, and 10 percent cash. This is an illustration, not a promise.",
            "Over time, returns can come from three places: crypto appreciation, gold holding or rising during stress, and disciplined rebalancing between them.",
            "Different assets should have different jobs",
        )
        for value in expected:
            with self.subTest(value=value):
                self.assertIn(value, self.bundle)

    def test_auto_rebalancing_body_uses_the_supplied_copy(self):
        expected = (
            "Markets move. Your target allocation should not drift with every swing. Auto-rebalancing is the process that checks the actual mix in an account against the target mix, then adjusts it back toward plan.",
            "Step 1: Set the target", "Step 2: Watch for drift", "Step 3: Trim strength, top up weakness",
            "How rebalancing can support returns",
            "Rebalancing does not create profit from nothing. Returns still depend on market movement.",
            "There are limits. Rebalancing too often can create unnecessary fees and transactions.",
            "Trim strength and top up weakness", "Statements should make every change clear",
        )
        for value in expected:
            with self.subTest(value=value):
                self.assertIn(value, self.bundle)

    def test_article_subheadings_and_emphasis_render_inside_the_body(self):
        self.assertIn('e&&typeof e==="object"&&e.heading?l("h3"', self.bundle)
        self.assertIn('className:"text-lg font-semibold mt-6"', self.bundle)
        self.assertIn('e&&typeof e==="object"&&e.lead?l("p"', self.bundle)
        self.assertIn('l("strong",{children:e.lead})', self.bundle)

    def test_article_titles_badges_and_disclaimer_callouts_are_preserved(self):
        preserved = (
            'title:"Risk 101 — What every investor should know",tag:"RISK • 5 MIN"',
            'title:"Gold and digital assets: understanding different risks",tag:"STRATEGY • 6 MIN"',
            'title:"How auto-rebalancing works",tag:"HOW IT WORKS • 4 MIN"',
            'risk:"Investing involves risk, including possible loss of principal."',
            'risk:"This is education, not financial advice. Investing involves risk."',
            'risk:"Allocation weights can change as markets move."',
            'className:"w-10 h-10 grid place-items-center rounded-lg bg-slate-100 shrink-0"',
            'children:"Key takeaways"',
        )
        for value in preserved:
            with self.subTest(value=value):
                self.assertIn(value, self.bundle)
        self.assertIn('cape-inline-1.js?v=20261229-remove-highlighted-copy-v1', self.home)
        self.assertIn('cape-oreo-v79-shell', self.worker)


class FrontendSmokeEditorScriptContractTests(unittest.TestCase):
    def _workflow_editor_pattern(self):
        import ast
        import re

        workflow = Path(".github/workflows/frontend-production-smoke.yml").read_text(
            encoding="utf-8"
        )
        match = re.search(r"editor_script = (rb'[^']+')", workflow)
        self.assertIsNotNone(match, "smoke workflow editor-script matcher is missing")
        return re.compile(ast.literal_eval(match.group(1))), workflow

    def test_editor_script_check_accepts_optional_cache_busting_query_only(self):
        pattern, _ = self._workflow_editor_pattern()
        valid = (
            b'<script src="./editor.js" defer></script>',
            b'<script src="./editor.js?v=20261229-remove-highlighted-copy-v1" defer></script>',
            b'<script defer src="./editor.js?v=another-version"></script>',
        )
        invalid = (
            b'<script src="https://example.com/editor.js?v=1" defer></script>',
            b'<script src="./editor.js.evil" defer></script>',
            b'<script src="./other-editor.js" defer></script>',
        )
        actual_editor = Path("site/editor.html").read_bytes()
        self.assertIsNotNone(pattern.search(actual_editor))
        for markup in valid:
            with self.subTest(markup=markup):
                self.assertIsNotNone(pattern.search(markup))
        for markup in invalid:
            with self.subTest(markup=markup):
                self.assertIsNone(pattern.search(markup))

    def test_live_frontend_smoke_uses_the_version_tolerant_same_origin_check(self):
        _, workflow = self._workflow_editor_pattern()
        self.assertIn("import re", workflow)
        self.assertIn("re.search(editor_script, body)", workflow)
        self.assertNotIn("b'<script src=\"./editor.js\" defer></script>'", workflow)

if __name__ == "__main__":
    unittest.main()


def test_offline_cache_allowlist_excludes_customer_and_financial_records():
    from pathlib import Path
    source = Path("site/js/cape-inline-0.js").read_text(encoding="utf-8")
    assert "var CACHEABLE_COLLECTIONS = new Set([" in source
    allowed = source.split("var CACHEABLE_COLLECTIONS = new Set([", 1)[1].split("]);", 1)[0]
    for private_name in (
        "cape-oreo-terminal-accounts",
        "cape-oreo-transactions",
        "cape-oreo-deposits",
        "cape-oreo-withdrawals",
        "cape-oreo-registrations",
        "cape-oreo-referrals",
    ):
        assert private_name not in allowed
