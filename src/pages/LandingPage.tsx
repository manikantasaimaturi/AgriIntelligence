import { Link } from 'react-router-dom';
import { ArrowRight, Calculator, MapPin, ShieldCheck, TrendingUp } from 'lucide-react';
import { TopNav } from '../components/TopNav.tsx';
import { useI18n } from '../lib/i18n.tsx';

export function LandingPage() {
  const { lang, setLang, t } = useI18n();

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <TopNav />

      {/* Hero Section */}
      <section className="max-w-7xl mx-auto px-6 pt-12 pb-16 lg:pt-16 lg:pb-20">
        <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <div className="flex items-center gap-3 text-xs font-medium text-ink-muted mb-5">
              <span>Andhra Pradesh & Telangana Market Intelligence</span>
              <span aria-hidden="true">·</span>
              <button
                onClick={() => setLang(lang === 'en' ? 'te' : 'en')}
                className="text-forest-800 underline underline-offset-4 hover:text-forest-900 cursor-pointer font-semibold"
              >
                {lang === 'en' ? 'తెలుగులో చూడండి' : 'View in English'}
              </button>
            </div>

            <h1 className="font-display text-4xl lg:text-5xl font-bold tracking-tight text-forest-950 leading-[1.12]">
              {t('heroTitle')}
            </h1>

            <p className="mt-5 text-base lg:text-lg text-ink-muted leading-relaxed max-w-xl">
              {t('heroSub')}
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                to="/farmer?tab=profit"
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-forest-800 hover:bg-forest-900 rounded-md transition-colors whitespace-nowrap"
              >
                {t('heroPrimaryCta')}
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/register"
                className="inline-flex items-center px-6 py-3 text-sm font-semibold text-forest-900 bg-surface border border-line hover:bg-surface-muted rounded-md transition-colors whitespace-nowrap"
              >
                {t('heroSecondaryCta')}
              </Link>
            </div>

            <p className="mt-6 text-xs text-ink-subtle">
              Historical prices shown for demonstration are clearly labeled as sample data. Official yard entries and trader-reported quotes are separated transparently.
            </p>
          </div>

          <div className="lg:col-span-6">
            <div className="relative h-72 sm:h-96 lg:h-full min-h-[340px] rounded-xl overflow-hidden bg-forest-900 border border-line">
              <img
                src="/src/assets/images/hero_agri_market_1797766535644.jpg"
                alt="Aerial view of terraced green Indian farmland leading toward a modern agricultural market yard"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/15 to-transparent flex items-end p-6">
                <div className="text-white">
                  <p className="text-xs font-medium text-white/85">
                    Decision Support · Net Return Calculation
                  </p>
                  <p className="font-display text-lg font-semibold mt-1">
                    Compare Guntur, Enumamula, Gollapudi, Kurnool, and 4 more regional yards.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Full-width 4-column summary strip below hero */}
        <div className="mt-12 grid grid-cols-2 lg:grid-cols-4 border-y border-line divide-y lg:divide-y-0 lg:divide-x divide-line bg-surface">
          {[
            { value: '8 Yards', label: 'Registered AP & Telangana markets' },
            { value: '8 Crops', label: 'Chilli, paddy, cotton, turmeric & more' },
            { value: '6 Cost Factors', label: 'Freight, loading, commission & spoilage' },
            { value: '4 Roles', label: 'Farmer, official, trader & admin access' },
          ].map((stat) => (
            <div key={stat.label} className="px-6 py-5">
              <p className="font-data text-2xl font-semibold text-forest-900">{stat.value}</p>
              <p className="text-xs text-ink-muted mt-1">{stat.label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Core Capabilities — Asymmetric Editorial Layout */}
      <section className="max-w-7xl mx-auto px-6 py-14">
        <div className="max-w-2xl mb-10">
          <h2 className="font-display text-2xl lg:text-3xl font-bold tracking-tight text-forest-950">
            Built around real selling decisions farmers make every week
          </h2>
          <p className="text-sm lg:text-base text-ink-muted mt-2">
            Every workflow connects verified market records, transport math, and clear role boundaries so prices remain trustworthy.
          </p>
        </div>

        <div className="grid lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 bg-surface border border-line rounded-xl overflow-hidden flex flex-col">
            <div className="h-60 overflow-hidden bg-forest-50">
              <img
                src="/src/assets/images/feature_mandi_auction_1797766533833.jpg"
                alt="Farmers inspecting sacks of golden paddy and red chillies inside a sunlit agricultural market yard"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-6 lg:p-7 flex-1 flex flex-col justify-between">
              <div>
                <p className="text-xs font-medium text-ink-muted">01. Verified Price Comparison</p>
                <h3 className="font-display text-xl font-bold text-ink mt-1.5">
                  Official yard records kept separate from trader quotes
                </h3>
                <p className="text-sm text-ink-muted leading-relaxed mt-2">
                  Approved market yard officials can submit prices strictly for their assigned yard after administrator document verification. Trader buying quotes appear separately as trader-reported and never overwrite official modal prices.
                </p>
              </div>
              <Link
                to="/farmer"
                className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-forest-800 hover:text-forest-950"
              >
                Explore market yard prices
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5 bg-surface border border-line rounded-xl overflow-hidden flex flex-col">
            <div className="h-60 overflow-hidden bg-forest-50">
              <img
                src="/src/assets/images/feature_profit_logistics_1797766533918.jpg"
                alt="Produce truck transporting grain sacks along a sunlit rural road"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-6 lg:p-7 flex-1 flex flex-col justify-between">
              <div>
                <p className="text-xs font-medium text-ink-muted">02. Net Profit Optimization</p>
                <h3 className="font-display text-xl font-bold text-ink mt-1.5">
                  See exact take-home return after transport
                </h3>
                <p className="text-sm text-ink-muted leading-relaxed mt-2">
                  Enter crop, quantity, and quality grade to deduct road freight, loading, unloading, yard commission, and transit spoilage—surfacing when a nearby yard beats a distant higher quote.
                </p>
              </div>
              <Link
                to="/farmer?tab=profit"
                className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-forest-800 hover:text-forest-950"
              >
                Compare net profits
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5 bg-surface border border-line rounded-xl overflow-hidden flex flex-col">
            <div className="h-56 overflow-hidden bg-forest-50">
              <img
                src="/src/assets/images/feature_crop_analysis_1797766534229.jpg"
                alt="Bowls showing golden paddy, red chillies, white cotton, and yellow turmeric"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-6 flex-1">
              <p className="text-xs font-medium text-ink-muted">03. Experimental Forecasting</p>
              <h3 className="font-display text-lg font-bold text-ink mt-1.5">
                7-day baseline forecasts with honest uncertainty bands
              </h3>
              <p className="text-sm text-ink-muted leading-relaxed mt-2">
                Statistical Holt-Seasonal trends incorporate arrival pressure and show real backtest error (MAE/MAPE). Recommendations weigh expected gain against daily spoilage risk.
              </p>
            </div>
          </div>

          <div className="lg:col-span-7 bg-forest-900 text-white rounded-xl p-7 lg:p-8 flex flex-col justify-between">
            <div>
              <p className="text-xs font-medium text-white/75">04. How It Works Across Roles</p>
              <h3 className="font-display text-2xl font-bold mt-2">
                One platform linking farmers, officials, traders, and admins
              </h3>
              <div className="mt-6 grid sm:grid-cols-2 gap-6 text-sm">
                <div className="flex items-start gap-3">
                  <MapPin className="w-5 h-5 text-emerald-300 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">Farmers</p>
                    <p className="text-white/75 mt-1">
                      Set village or GPS location, compare net profit across nearby yards, check weather, and save favorites.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <ShieldCheck className="w-5 h-5 text-emerald-300 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">Market Yard Officials</p>
                    <p className="text-white/75 mt-1">
                      Submit authorization documents for admin verification, then log daily prices, arrivals, and auctions for their assigned yard.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <TrendingUp className="w-5 h-5 text-emerald-300 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">Traders</p>
                    <p className="text-white/75 mt-1">
                      Publish transparent buying and selling quotes clearly labeled as trader-reported for farmer discovery.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Calculator className="w-5 h-5 text-emerald-300 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">Administrators</p>
                    <p className="text-white/75 mt-1">
                      Approve officials, import government CSV datasets, flag price outliers, and inspect complete audit logs.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-8 pt-6 border-t border-white/15 flex flex-wrap items-center gap-4">
              <Link
                to="/register"
                className="px-5 py-2.5 text-sm font-semibold bg-white text-forest-950 hover:bg-canvas rounded-md transition-colors"
              >
                Register an Account
              </Link>
              <Link
                to="/login"
                className="text-sm font-medium text-white/90 hover:text-white underline underline-offset-4"
              >
                Sign in to existing workspace
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-line bg-surface mt-12">
        <div className="max-w-7xl mx-auto px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-ink-muted">
          <div>
            <span className="font-display font-bold text-forest-900 text-sm">AgriIntelligence</span>
            <span className="mx-2">·</span>
            <span>Location-based agricultural market decision support</span>
          </div>
          <div className="flex items-center gap-6">
            <Link to="/farmer" className="hover:text-forest-800">Markets</Link>
            <Link to="/farmer?tab=profit" className="hover:text-forest-800">Profit Calculator</Link>
            <Link to="/login" className="hover:text-forest-800">Sign In</Link>
            <Link to="/register" className="hover:text-forest-800">Register</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
