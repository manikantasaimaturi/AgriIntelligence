import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Bell,
  Calculator,
  CloudSun,
  LayoutDashboard,
  MapPin,
  Star,
  Store,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DashboardShell, NavItem } from '../components/DashboardShell.tsx';
import { MarketMap } from '../components/MarketMap.tsx';
import { ForecastView } from '../components/farmer/ForecastView.tsx';
import { ProfitOptimizerView } from '../components/farmer/ProfitOptimizerView.tsx';
import { api, formatInr, formatSourceLabel } from '../lib/api.ts';
import { useAuth } from '../lib/auth.tsx';
import { useI18n } from '../lib/i18n.tsx';
import {
  Crop,
  GeoPoint,
  LocationPreset,
  MarketPrice,
  MarketYard,
  NotificationItem,
  TraderQuote,
  WeatherSummary,
} from '../types.ts';

export function FarmerDashboard() {
  const { user, updateUser } = useAuth();
  const { lang, t } = useI18n();
  const [searchParams, setSearchParams] = useSearchParams();

  const activeTab = searchParams.get('tab') || 'overview';
  const setActiveTab = (tab: string) => setSearchParams({ tab });

  const [crops, setCrops] = useState<Crop[]>([]);
  const [markets, setMarkets] = useState<MarketYard[]>([]);
  const [locations, setLocations] = useState<LocationPreset[]>([]);
  const [prices, setPrices] = useState<MarketPrice[]>([]);
  const [quotes, setQuotes] = useState<TraderQuote[]>([]);
  const [weather, setWeather] = useState<WeatherSummary | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const [selectedCropId, setSelectedCropId] = useState('crop-chilli');
  const [selectedMarketId, setSelectedMarketId] = useState('yard-guntur');
  const [stateFilter, setStateFilter] = useState('all');
  const [maxMapDistance, setMaxMapDistance] = useState(500);
  const [locationNote, setLocationNote] = useState('');

  const [farmerLocation, setFarmerLocation] = useState<GeoPoint>(
    user?.location || { lat: 16.2428, lng: 80.64 }
  );
  const [locationLabel, setLocationLabel] = useState(
    user?.village && user?.district
      ? `${user.village}, ${user.district}`
      : 'Tenali, Guntur (Default)'
  );

  // Sync farmer location when signed in
  useEffect(() => {
    if (user?.location) {
      setFarmerLocation(user.location);
      setLocationLabel(
        [user.village, user.district, user.state].filter(Boolean).join(', ') || 'Saved Location'
      );
    }
    if (user?.selectedCrops?.[0]) {
      setSelectedCropId(user.selectedCrops[0]);
    }
  }, [user?.id]);

  // Initial catalog fetch
  useEffect(() => {
    Promise.all([
      api.get('/crops'),
      api.get('/meta/locations'),
      api.get('/trader-quotes'),
      api.get('/notifications'),
    ])
      .then(([cRes, lRes, qRes, nRes]) => {
        setCrops(cRes.data.crops || []);
        setLocations(lRes.data.locations || []);
        setQuotes(qRes.data.quotes || []);
        setNotifications(nRes.data.notifications || []);
      })
      .catch(() => undefined);
  }, [user?.id]);

  // Load markets sorted by distance from farmerLocation
  useEffect(() => {
    api
      .get('/markets', {
        params: { lat: farmerLocation.lat, lng: farmerLocation.lng },
      })
      .then((res) => {
        const list: MarketYard[] = res.data.markets || [];
        setMarkets(list);
        if (list[0] && !list.some((m) => m.id === selectedMarketId)) {
          setSelectedMarketId(list[0].id);
        }
      })
      .catch(() => undefined);

    api
      .get('/weather', { params: { lat: farmerLocation.lat, lng: farmerLocation.lng } })
      .then((res) => setWeather(res.data))
      .catch(() => undefined);
  }, [farmerLocation.lat, farmerLocation.lng]);

  // Load historical prices for selected crop
  useEffect(() => {
    if (!selectedCropId) return;
    api
      .get('/prices', { params: { cropId: selectedCropId, limit: 200 } })
      .then((res) => setPrices(res.data.prices || []))
      .catch(() => undefined);
  }, [selectedCropId]);

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      setLocationNote('GPS unavailable in this browser. Pick a village manually.');
      return;
    }
    setLocationNote('Reading GPS coordinates...');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const pt = {
          lat: Number(pos.coords.latitude.toFixed(4)),
          lng: Number(pos.coords.longitude.toFixed(4)),
        };
        setFarmerLocation(pt);
        setLocationLabel(`GPS (${pt.lat.toFixed(3)}, ${pt.lng.toFixed(3)})`);
        setLocationNote('Updated distances using your device location.');
        if (user) {
          const res = await api.patch('/auth/profile', pt).catch(() => null);
          if (res?.data?.user) updateUser(res.data.user);
        }
      },
      () => {
        setLocationNote('GPS permission denied. Using manual location selection.');
      }
    );
  };

  const handlePickDistrict = (value: string) => {
    const [st, dist] = value.split('|');
    const found = locations.find((l) => l.state === st && l.district === dist);
    if (found && found.villages[0]) {
      setFarmerLocation({ lat: found.villages[0].lat, lng: found.villages[0].lng });
      setLocationLabel(`${found.villages[0].name}, ${found.district}`);
      setLocationNote('');
    }
  };

  const toggleFavoriteMarket = async (marketId: string) => {
    if (!user) return;
    const current = user.favoriteMarkets || [];
    const next = current.includes(marketId)
      ? current.filter((id) => id !== marketId)
      : [...current, marketId];
    const res = await api.patch('/auth/profile', { favoriteMarkets: next }).catch(() => null);
    if (res?.data?.user) updateUser(res.data.user);
  };

  const markAlertRead = async (id: string) => {
    if (!user) return;
    await api.post(`/notifications/${id}/read`).catch(() => undefined);
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
  };

  // Compute latest price per market for the selected crop
  const latestByMarket = useMemo(() => {
    const map: Record<string, MarketPrice> = {};
    for (const p of prices) {
      if (p.verificationStatus === 'flagged' || p.verificationStatus === 'rejected') continue;
      if (!map[p.marketYardId] || p.date > map[p.marketYardId].date) {
        map[p.marketYardId] = p;
      }
    }
    return map;
  }, [prices]);

  const pricesByMarketNumber = useMemo(() => {
    const map: Record<string, number> = {};
    for (const [k, v] of Object.entries(latestByMarket)) map[k] = v.modalPrice;
    return map;
  }, [latestByMarket]);

  const bestModalMarket = useMemo(() => {
    const list = markets
      .map((m) => ({ market: m, price: latestByMarket[m.id] }))
      .filter((x) => Boolean(x.price));
    list.sort((a, b) => (b.price?.modalPrice ?? 0) - (a.price?.modalPrice ?? 0));
    return list[0] ?? null;
  }, [markets, latestByMarket]);

  const selectedCropHistory = useMemo(() => {
    return prices
      .filter((p) => p.marketYardId === selectedMarketId && p.verificationStatus !== 'rejected')
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-21)
      .map((p) => ({
        date: p.date.slice(5),
        modal: p.modalPrice,
        min: p.minPrice,
        max: p.maxPrice,
        arrival: p.arrivalQtyQtl,
      }));
  }, [prices, selectedMarketId]);

  const filteredMarkets = markets.filter((m) =>
    stateFilter === 'all' ? true : m.state === stateFilter
  );

  const selectedCrop = crops.find((c) => c.id === selectedCropId);
  const activeMarketPrice = latestByMarket[selectedMarketId];
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const navItems: NavItem[] = [
    { id: 'overview', label: t('overview'), icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'profit', label: t('profitOptimizer'), icon: <Calculator className="w-4 h-4" /> },
    { id: 'forecast', label: t('priceForecasts'), icon: <TrendingUp className="w-4 h-4" /> },
    { id: 'map', label: t('nearbyMap'), icon: <MapPin className="w-4 h-4" /> },
    { id: 'quotes', label: t('traderQuotes'), icon: <Store className="w-4 h-4" /> },
    { id: 'alerts', label: t('alerts'), icon: <Bell className="w-4 h-4" />, badge: unreadCount },
  ];

  return (
    <DashboardShell
      title={user ? `${t('welcomeBack')}, ${user.fullName.split(' ')[0]}` : t('farmerDashboard')}
      subtitle={`Location: ${locationLabel} · Historical rates labeled as sample data unless official-verified`}
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      actions={
        <div className="flex items-center gap-2">
          <select
            aria-label="Change reference district"
            onChange={(e) => handlePickDistrict(e.target.value)}
            defaultValue=""
            className="px-3 py-2 text-xs font-medium bg-canvas border border-line rounded-md text-ink"
          >
            <option value="" disabled>
              Change location
            </option>
            {locations.map((l) => (
              <option key={`${l.state}-${l.district}`} value={`${l.state}|${l.district}`}>
                {l.district} ({l.state === 'Andhra Pradesh' ? 'AP' : 'TS'})
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleUseGps}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-forest-800 hover:bg-forest-900 rounded-md cursor-pointer whitespace-nowrap"
          >
            <MapPin className="w-3.5 h-3.5" />
            {t('useGps')}
          </button>
        </div>
      }
    >
      {locationNote && (
        <p className="mb-4 text-xs text-forest-800 bg-forest-50 border border-line px-4 py-2 rounded-md">
          {locationNote}
        </p>
      )}

      {/* Crop Selection Strip (shared across overview/map) */}
      {(activeTab === 'overview' || activeTab === 'map' || activeTab === 'quotes') && (
        <div className="mb-6 flex flex-wrap items-center gap-2">
          {crops.map((crop) => {
            const active = selectedCropId === crop.id;
            return (
              <button
                key={crop.id}
                onClick={() => setSelectedCropId(crop.id)}
                className={`px-3.5 py-2 text-xs font-semibold rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-forest-800 text-white border-forest-800'
                    : 'bg-surface text-ink-muted border-line hover:text-ink hover:bg-surface-muted'
                }`}
              >
                {lang === 'te' ? crop.nameTe : crop.name.split(' (')[0]}
              </button>
            );
          })}
        </div>
      )}

      {/* OVERVIEW TAB */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Top KPI Row */}
          <div className="grid grid-cols-2 lg:grid-cols-4 bg-surface border border-line rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-line">
            <div className="p-5">
              <p className="text-xs text-ink-muted">{t('modalPrice')} ({selectedCrop?.name.split(' (')[0]})</p>
              <p className="font-data text-2xl font-bold text-forest-900 mt-1">
                {activeMarketPrice ? formatInr(activeMarketPrice.modalPrice) : '—'}
              </p>
              <p className="text-xs text-ink-subtle mt-1">
                {markets.find((m) => m.id === selectedMarketId)?.district || '—'} · per quintal
              </p>
            </div>
            <div className="p-5">
              <p className="text-xs text-ink-muted">Price Spread ({t('minPrice')} – {t('maxPrice')})</p>
              <p className="font-data text-lg font-semibold text-ink mt-1.5">
                {activeMarketPrice
                  ? `${formatInr(activeMarketPrice.minPrice)} – ${formatInr(activeMarketPrice.maxPrice)}`
                  : '—'}
              </p>
              <p className="text-xs text-ink-subtle mt-1.5">
                {activeMarketPrice ? formatSourceLabel(activeMarketPrice.sourceType, lang) : 'No record'}
              </p>
            </div>
            <div className="p-5">
              <p className="text-xs text-ink-muted">{t('arrivals')} & Demand</p>
              <p className="font-data text-2xl font-bold text-ink mt-1">
                {activeMarketPrice ? `${activeMarketPrice.arrivalQtyQtl.toLocaleString('en-IN')} qtl` : '—'}
              </p>
              <p className="text-xs text-ink-subtle mt-1 capitalize">
                Demand: {activeMarketPrice?.demandLevel || '—'} · Supply: {activeMarketPrice?.supplyLevel || '—'}
              </p>
            </div>
            <div className="p-5">
              <p className="text-xs text-ink-muted">Top Quoted Yard</p>
              <p className="font-display text-base font-bold text-ink mt-1 truncate">
                {bestModalMarket?.market.name || '—'}
              </p>
              <button
                onClick={() => setActiveTab('profit')}
                className="text-xs font-semibold text-forest-800 hover:underline mt-1 cursor-pointer"
              >
                Check net profit after transport →
              </button>
            </div>
          </div>

          <div className="grid lg:grid-cols-12 gap-6">
            {/* Historical Price Trend Chart */}
            <div className="lg:col-span-8 bg-surface border border-line rounded-lg p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div>
                  <h2 className="font-display text-sm font-bold text-ink">
                    21-Day Modal Price Trend · {selectedCrop?.name}
                  </h2>
                  <p className="text-xs text-ink-muted mt-0.5">
                    Selected market: {markets.find((m) => m.id === selectedMarketId)?.name}
                  </p>
                </div>
                <select
                  value={selectedMarketId}
                  onChange={(e) => setSelectedMarketId(e.target.value)}
                  className="px-3 py-1.5 text-xs bg-canvas border border-line rounded-md"
                >
                  {markets.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} {m.distanceKm !== undefined ? `(${m.distanceKm} km)` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={selectedCropHistory} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2dfd5" />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#515d56' }} />
                    <YAxis
                      domain={['auto', 'auto']}
                      tickFormatter={(v) => `₹${v}`}
                      tick={{ fontSize: 11, fill: '#515d56' }}
                    />
                    <Tooltip
                      formatter={(val: unknown) => formatInr(Number(val))}
                      contentStyle={{ borderRadius: 6, border: '1px solid #e2dfd5', fontSize: 12 }}
                    />
                    <Area
                      type="monotone"
                      dataKey="modal"
                      name="Modal Price"
                      stroke="#1b4332"
                      fill="#e5eee9"
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Weather Advisory Card */}
            <div className="lg:col-span-4 bg-surface border border-line rounded-lg p-5 sm:p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-sm font-bold text-ink">Weather & Transport</h2>
                  <CloudSun className="w-5 h-5 text-caution" />
                </div>
                {weather ? (
                  <div className="mt-4">
                    <div className="flex items-baseline gap-3">
                      <span className="font-data text-4xl font-bold text-ink">
                        {weather.current.temperatureC}°C
                      </span>
                      <span className="text-xs text-ink-muted">
                        Humidity {weather.current.humidityPercent}% · Wind {weather.current.windKmh} km/h
                      </span>
                    </div>
                    <p className="mt-3 text-xs text-ink-muted leading-relaxed">{weather.advisory}</p>
                    <div className="mt-4 divide-y divide-line border-t border-line">
                      {weather.forecast.map((day) => (
                        <div key={day.date} className="py-2 flex items-center justify-between text-xs">
                          <span className="text-ink-muted font-data">{day.date.slice(5)}</span>
                          <span className="font-data text-ink">
                            {day.tempMinC}° / {day.tempMaxC}°C
                          </span>
                          <span className="text-ink-muted">Rain {day.rainChancePercent}%</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-ink-muted mt-4">Loading weather advisory...</p>
                )}
              </div>
              <p className="text-[11px] text-ink-subtle mt-4">
                Source: {weather?.source || 'Weather service'}
              </p>
            </div>
          </div>

          {/* Nearby Market Yards Table */}
          <div className="bg-surface border border-line rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-line flex items-center justify-between">
              <h2 className="font-display text-sm font-bold text-ink">
                Nearby Market Prices · {selectedCrop?.name}
              </h2>
              <span className="text-xs text-ink-muted">Sorted by distance from your location</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-surface-muted border-b border-line text-xs text-ink-muted">
                  <tr>
                    <th className="text-left font-semibold px-5 py-3">Market Yard</th>
                    <th className="text-right font-semibold px-4 py-3">{t('distance')}</th>
                    <th className="text-right font-semibold px-4 py-3">{t('minPrice')}</th>
                    <th className="text-right font-semibold px-4 py-3">{t('modalPrice')}</th>
                    <th className="text-right font-semibold px-4 py-3">{t('maxPrice')}</th>
                    <th className="text-right font-semibold px-4 py-3">{t('arrivals')}</th>
                    <th className="text-left font-semibold px-5 py-3">Source / Demand</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {markets.map((m) => {
                    const p = latestByMarket[m.id];
                    const isFav = user?.favoriteMarkets?.includes(m.id);
                    return (
                      <tr
                        key={m.id}
                        onClick={() => setSelectedMarketId(m.id)}
                        className={`cursor-pointer transition-colors ${
                          m.id === selectedMarketId ? 'bg-forest-50' : 'hover:bg-canvas'
                        }`}
                      >
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-2">
                            {user && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleFavoriteMarket(m.id);
                                }}
                                aria-label="Toggle favorite market"
                                className="text-caution cursor-pointer"
                              >
                                <Star
                                  className={`w-4 h-4 ${isFav ? 'fill-caution' : 'text-ink-subtle'}`}
                                />
                              </button>
                            )}
                            <div>
                              <p className="font-semibold text-ink">{m.name}</p>
                              <p className="text-xs text-ink-muted">{m.district}, {m.state}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-right font-data text-ink">
                          {m.distanceKm !== undefined ? `${m.distanceKm} km` : '—'}
                        </td>
                        <td className="px-4 py-3.5 text-right font-data text-ink-muted">
                          {p ? formatInr(p.minPrice) : '—'}
                        </td>
                        <td className="px-4 py-3.5 text-right font-data font-semibold text-forest-900">
                          {p ? formatInr(p.modalPrice) : '—'}
                        </td>
                        <td className="px-4 py-3.5 text-right font-data text-ink-muted">
                          {p ? formatInr(p.maxPrice) : '—'}
                        </td>
                        <td className="px-4 py-3.5 text-right font-data text-ink">
                          {p ? `${p.arrivalQtyQtl.toLocaleString('en-IN')} qtl` : '—'}
                        </td>
                        <td className="px-5 py-3.5 text-xs text-ink-muted">
                          <span>{p ? formatSourceLabel(p.sourceType, lang) : '—'}</span>
                          <span className="mx-1.5">·</span>
                          <span className="capitalize">{p?.demandLevel || '—'}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* PROFIT OPTIMIZER TAB */}
      {activeTab === 'profit' && (
        <ProfitOptimizerView
          crops={crops}
          selectedCropId={selectedCropId}
          onCropChange={setSelectedCropId}
          farmerLocation={farmerLocation}
          locationLabel={locationLabel}
          onSelectMarketOnMap={(id) => {
            setSelectedMarketId(id);
            setActiveTab('map');
          }}
        />
      )}

      {/* FORECAST TAB */}
      {activeTab === 'forecast' && (
        <ForecastView
          crops={crops}
          markets={markets}
          selectedCropId={selectedCropId}
          selectedMarketId={selectedMarketId}
          onCropChange={setSelectedCropId}
          onMarketChange={setSelectedMarketId}
        />
      )}

      {/* MAP TAB */}
      {activeTab === 'map' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 bg-surface border border-line rounded-lg px-5 py-3.5">
            <div className="flex items-center gap-2 p-1 bg-surface-muted rounded-md">
              {['all', 'Andhra Pradesh', 'Telangana'].map((st) => (
                <button
                  key={st}
                  onClick={() => setStateFilter(st)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded cursor-pointer ${
                    stateFilter === st ? 'bg-surface text-forest-900 shadow-sm' : 'text-ink-muted'
                  }`}
                >
                  {st === 'all' ? 'All States' : st}
                </button>
              ))}
            </div>
            <label className="flex items-center gap-2 text-xs text-ink-muted">
              <span>Highlight radius:</span>
              <select
                value={maxMapDistance}
                onChange={(e) => setMaxMapDistance(Number(e.target.value))}
                className="px-2.5 py-1.5 font-data bg-canvas border border-line rounded text-ink"
              >
                <option value={100}>100 km</option>
                <option value={200}>200 km</option>
                <option value={350}>350 km</option>
                <option value={600}>All</option>
              </select>
            </label>
          </div>

          <MarketMap
            farmerLocation={farmerLocation}
            markets={filteredMarkets}
            selectedMarketId={selectedMarketId}
            onSelectMarket={(m) => setSelectedMarketId(m.id)}
            bestMarketId={bestModalMarket?.market.id}
            pricesByMarket={pricesByMarketNumber}
            maxDistanceKm={maxMapDistance}
          />
        </div>
      )}

      {/* TRADER QUOTES TAB */}
      {activeTab === 'quotes' && (
        <div className="space-y-4">
          <div className="bg-[#fdf7ec] border border-[#edd5a8] rounded-lg px-5 py-3.5 text-xs text-caution">
            All quotes listed here are <strong>trader-reported</strong> buying/selling offers and are never treated as verified official market yard prices.
          </div>

          <div className="bg-surface border border-line rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-surface-muted border-b border-line text-xs text-ink-muted">
                  <tr>
                    <th className="text-left font-semibold px-5 py-3">Trader / Business</th>
                    <th className="text-left font-semibold px-4 py-3">Crop</th>
                    <th className="text-left font-semibold px-4 py-3">Market Yard</th>
                    <th className="text-right font-semibold px-4 py-3">Price / qtl</th>
                    <th className="text-right font-semibold px-4 py-3">Quantity</th>
                    <th className="text-left font-semibold px-5 py-3">Type · Grade · Valid</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {quotes
                    .filter((q) => (!selectedCropId ? true : q.cropId === selectedCropId))
                    .map((q) => {
                      const crop = crops.find((c) => c.id === q.cropId);
                      const yard = markets.find((m) => m.id === q.marketYardId);
                      return (
                        <tr key={q.id}>
                          <td className="px-5 py-3.5">
                            <p className="font-semibold text-ink">{q.businessName}</p>
                            <p className="text-xs text-ink-muted">{q.traderName} · Trader reported</p>
                          </td>
                          <td className="px-4 py-3.5 text-ink">{crop?.name.split(' (')[0] || q.cropId}</td>
                          <td className="px-4 py-3.5 text-ink-muted">{yard?.name || q.marketYardId}</td>
                          <td className="px-4 py-3.5 text-right font-data font-semibold text-forest-900">
                            {formatInr(q.pricePerQtl)}
                          </td>
                          <td className="px-4 py-3.5 text-right font-data text-ink">{q.quantityQtl} qtl</td>
                          <td className="px-5 py-3.5 text-xs text-ink-muted">
                            <span className="capitalize">{q.quoteType}</span> · Grade {q.grade} · Until {q.validUntil}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ALERTS TAB */}
      {activeTab === 'alerts' && (
        <div className="bg-surface border border-line rounded-lg divide-y divide-line">
          {notifications.length === 0 ? (
            <div className="p-8 text-center text-sm text-ink-muted">No alerts right now.</div>
          ) : (
            notifications.map((n) => (
              <div
                key={n.id}
                className={`p-5 flex items-start justify-between gap-4 ${
                  n.isRead ? 'opacity-70' : 'bg-forest-50/50'
                }`}
              >
                <div>
                  <p className="text-xs text-ink-muted capitalize">
                    {n.category.replace('_', ' ')} · {n.createdAt.slice(0, 10)}
                  </p>
                  <p className="font-semibold text-ink mt-1">{n.title}</p>
                  <p className="text-sm text-ink-muted mt-1">{n.message}</p>
                </div>
                {user && !n.isRead && (
                  <button
                    onClick={() => markAlertRead(n.id)}
                    className="text-xs font-semibold text-forest-800 hover:underline whitespace-nowrap cursor-pointer"
                  >
                    Mark read
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </DashboardShell>
  );
}
