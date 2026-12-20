import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api, formatInr, formatSourceLabel, getErrorMessage } from '../../lib/api.ts';
import { useI18n } from '../../lib/i18n.tsx';
import { Crop, GeoPoint, MarketProfitResult } from '../../types.ts';

interface ProfitOptimizerViewProps {
  crops: Crop[];
  selectedCropId: string;
  onCropChange: (cropId: string) => void;
  farmerLocation: GeoPoint;
  locationLabel: string;
  onSelectMarketOnMap: (marketId: string) => void;
}

export function ProfitOptimizerView({
  crops,
  selectedCropId,
  onCropChange,
  farmerLocation,
  locationLabel,
  onSelectMarketOnMap,
}: ProfitOptimizerViewProps) {
  const { lang, t } = useI18n();

  const [quantity, setQuantity] = useState(25);
  const [unit, setUnit] = useState<'qtl' | 'kg'>('qtl');
  const [grade, setGrade] = useState<'A' | 'B' | 'C'>('B');
  const [maxDistanceKm, setMaxDistanceKm] = useState(350);
  const [otherExpense, setOtherExpense] = useState(12);
  const [transportOverride, setTransportOverride] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [results, setResults] = useState<MarketProfitResult[]>([]);
  const [disclaimer, setDisclaimer] = useState('');
  const [expandedMarketId, setExpandedMarketId] = useState<string | null>(null);

  const runComparison = async () => {
    if (!selectedCropId) return;
    setLoading(true);
    setError('');
    try {
      const qtyQtl = unit === 'kg' ? quantity / 100 : quantity;
      const res = await api.post('/profit/compare', {
        cropId: selectedCropId,
        quantityQtl: Math.max(0.1, qtyQtl),
        qualityGrade: grade,
        lat: farmerLocation.lat,
        lng: farmerLocation.lng,
        maxDistanceKm,
        otherExpensePerQtl: otherExpense,
        transportRatePerKmQtl: transportOverride ? Number(transportOverride) : undefined,
      });
      setResults(res.data.comparisons || []);
      setDisclaimer(res.data.disclaimer || '');
      if (res.data.bestMarket) setExpandedMarketId(res.data.bestMarket.marketYardId);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runComparison();
  }, [selectedCropId, farmerLocation.lat, farmerLocation.lng]);

  const best = results[0];
  const chartData = results.slice(0, 6).map((r) => ({
    name: r.district.split(' ')[0],
    gross: r.grossRevenue,
    expenses: r.expenses.total,
    net: r.netProfit,
  }));

  return (
    <div className="space-y-6">
      {/* Control Panel */}
      <div className="bg-surface border border-line rounded-lg p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-line">
          <div>
            <h2 className="font-display text-base font-bold text-ink">{t('profitOptimizer')}</h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Origin: {locationLabel} ({farmerLocation.lat.toFixed(3)}, {farmerLocation.lng.toFixed(3)})
            </p>
          </div>
          <span className="text-xs text-ink-subtle">
            Net Profit = Gross Revenue − (Transport + Loading + Unloading + Commission + Spoilage + Other)
          </span>
        </div>

        <div className="mt-5 grid sm:grid-cols-2 lg:grid-cols-6 gap-4 items-end">
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-ink-muted mb-1">{t('selectCrop')}</label>
            <select
              value={selectedCropId}
              onChange={(e) => onCropChange(e.target.value)}
              className="w-full px-3 py-2.5 text-sm bg-canvas border border-line rounded-md"
            >
              {crops.map((c) => (
                <option key={c.id} value={c.id}>
                  {lang === 'te' ? `${c.nameTe} (${c.name.split(' (')[0]})` : c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-ink-muted mb-1">Quantity</label>
            <div className="flex">
              <input
                type="number"
                min={1}
                value={quantity}
                onChange={(e) => setQuantity(Math.max(1, Number(e.target.value)))}
                className="w-full px-3 py-2.5 text-sm font-data bg-canvas border border-line rounded-l-md"
              />
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value as 'qtl' | 'kg')}
                className="px-2 py-2.5 text-xs font-semibold bg-surface-muted border border-l-0 border-line rounded-r-md"
              >
                <option value="qtl">qtl</option>
                <option value="kg">kg</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-ink-muted mb-1">{t('qualityGrade')}</label>
            <select
              value={grade}
              onChange={(e) => setGrade(e.target.value as 'A' | 'B' | 'C')}
              className="w-full px-3 py-2.5 text-sm bg-canvas border border-line rounded-md"
            >
              <option value="A">Grade A (Premium)</option>
              <option value="B">Grade B (Standard)</option>
              <option value="C">Grade C (Fair)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-ink-muted mb-1">Max Radius (km)</label>
            <select
              value={maxDistanceKm}
              onChange={(e) => setMaxDistanceKm(Number(e.target.value))}
              className="w-full px-3 py-2.5 text-sm font-data bg-canvas border border-line rounded-md"
            >
              <option value={100}>100 km</option>
              <option value={200}>200 km</option>
              <option value={350}>350 km</option>
              <option value={600}>All AP & TS</option>
            </select>
          </div>

          <button
            type="button"
            onClick={runComparison}
            disabled={loading}
            className="w-full px-4 py-2.5 text-sm font-semibold text-white bg-forest-800 hover:bg-forest-900 rounded-md transition-colors cursor-pointer whitespace-nowrap"
          >
            {loading ? 'Calculating...' : t('compareMarkets')}
          </button>
        </div>

        <div className="mt-4 pt-4 border-t border-line flex flex-wrap items-center gap-6 text-xs text-ink-muted">
          <label className="flex items-center gap-2">
            <span>Other cost (₹/qtl):</span>
            <input
              type="number"
              min={0}
              value={otherExpense}
              onChange={(e) => setOtherExpense(Math.max(0, Number(e.target.value)))}
              className="w-20 px-2 py-1 font-data bg-canvas border border-line rounded text-ink"
            />
          </label>
          <label className="flex items-center gap-2">
            <span>Freight rate override (₹/km/qtl):</span>
            <input
              type="number"
              step="0.1"
              min={0.2}
              placeholder="Auto"
              value={transportOverride}
              onChange={(e) => setTransportOverride(e.target.value)}
              className="w-24 px-2 py-1 font-data bg-canvas border border-line rounded text-ink"
            />
          </label>
        </div>
      </div>

      {error && (
        <div className="p-4 text-sm text-danger bg-[#fdf2f2] border border-[#f2c6c6] rounded-md">
          {error}
        </div>
      )}

      {/* Best Market Recommendation Callout */}
      {best && (
        <div className="bg-forest-900 text-white rounded-lg p-6 grid lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7">
            <p className="text-xs font-medium text-emerald-200">
              {t('bestNetMarket')} · Rank #1 of {results.length} reachable yards
            </p>
            <h3 className="font-display text-2xl font-bold mt-1">{best.marketName}</h3>
            <p className="text-sm text-white/85 mt-2 leading-relaxed">
              {lang === 'te' ? best.recommendationNoteTe : best.recommendationNote}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-white/75">
              <span>{best.district}, {best.state}</span>
              <span aria-hidden="true">·</span>
              <span>{best.distanceKm} km away</span>
              <span aria-hidden="true">·</span>
              <span>{formatSourceLabel(best.sourceType, lang)}</span>
            </div>
          </div>

          <div className="lg:col-span-5 grid grid-cols-3 gap-4 border-t lg:border-t-0 lg:border-l border-white/15 pt-4 lg:pt-0 lg:pl-6">
            <div>
              <p className="text-xs text-white/70">{t('grossRevenue')}</p>
              <p className="font-data text-lg font-semibold mt-0.5">{formatInr(best.grossRevenue)}</p>
            </div>
            <div>
              <p className="text-xs text-white/70">{t('totalExpenses')}</p>
              <p className="font-data text-lg font-semibold mt-0.5 text-amber-200">
                −{formatInr(best.expenses.total)}
              </p>
            </div>
            <div>
              <p className="text-xs text-emerald-200">{t('netProfit')}</p>
              <p className="font-data text-xl font-bold mt-0.5 text-emerald-300">
                {formatInr(best.netProfit)}
              </p>
              <p className="font-data text-xs text-white/75">{formatInr(best.profitPerQtl)}/qtl</p>
            </div>
          </div>
        </div>
      )}

      {/* Comparison Table */}
      <div className="bg-surface border border-line rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-line flex items-center justify-between">
          <h3 className="font-display text-sm font-semibold text-ink">
            Market Yard Net Return Comparison
          </h3>
          <span className="text-xs text-ink-muted">Click any row to inspect cost breakdown</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-surface-muted border-b border-line text-xs text-ink-muted">
              <tr>
                <th className="text-left font-semibold px-5 py-3">Market Yard</th>
                <th className="text-right font-semibold px-4 py-3">{t('distance')}</th>
                <th className="text-right font-semibold px-4 py-3">{t('modalPrice')}</th>
                <th className="text-right font-semibold px-4 py-3">{t('grossRevenue')}</th>
                <th className="text-right font-semibold px-4 py-3">{t('totalExpenses')}</th>
                <th className="text-right font-semibold px-4 py-3">{t('netProfit')}</th>
                <th className="text-left font-semibold px-5 py-3">{t('recommendation')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {results.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-ink-muted">
                    No market yards found within {maxDistanceKm} km. Try widening your radius.
                  </td>
                </tr>
              ) : (
                results.map((row) => {
                  const isExpanded = expandedMarketId === row.marketYardId;
                  return (
                    <>
                      <tr
                        key={row.marketYardId}
                        onClick={() =>
                          setExpandedMarketId(isExpanded ? null : row.marketYardId)
                        }
                        className={`cursor-pointer transition-colors ${
                          row.isBestNetProfit
                            ? 'bg-forest-50 hover:bg-forest-100/70'
                            : 'hover:bg-canvas'
                        }`}
                      >
                        <td className="px-5 py-3.5">
                          <p className="font-semibold text-ink">{row.marketName}</p>
                          <p className="text-xs text-ink-muted">
                            {row.district} · {formatSourceLabel(row.sourceType, lang)}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 text-right font-data text-ink">
                          {row.distanceKm} km
                        </td>
                        <td className="px-4 py-3.5 text-right font-data text-ink">
                          {formatInr(row.modalPrice)}
                          {row.isHighestModal && (
                            <span className="block text-[11px] font-body text-forest-800">
                              Highest price
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-right font-data text-ink">
                          {formatInr(row.grossRevenue)}
                        </td>
                        <td className="px-4 py-3.5 text-right font-data text-caution">
                          −{formatInr(row.expenses.total)}
                        </td>
                        <td className="px-4 py-3.5 text-right font-data font-semibold text-forest-900">
                          {formatInr(row.netProfit)}
                          <span className="block text-[11px] font-normal text-ink-muted">
                            {formatInr(row.profitPerQtl)}/qtl
                          </span>
                        </td>
                        <td className="px-5 py-3.5">
                          <span
                            className={`text-xs font-semibold ${
                              row.isBestNetProfit
                                ? 'text-positive'
                                : row.isHighestModal
                                ? 'text-caution'
                                : 'text-ink-muted'
                            }`}
                          >
                            {row.recommendationLabel}
                          </span>
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr key={`${row.marketYardId}-detail`} className="bg-canvas/70">
                          <td colSpan={7} className="px-5 py-4">
                            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 text-xs">
                              <div>
                                <p className="text-ink-muted">Transport</p>
                                <p className="font-data font-semibold text-ink mt-0.5">
                                  {formatInr(row.expenses.transport)}
                                </p>
                              </div>
                              <div>
                                <p className="text-ink-muted">Loading</p>
                                <p className="font-data font-semibold text-ink mt-0.5">
                                  {formatInr(row.expenses.loading)}
                                </p>
                              </div>
                              <div>
                                <p className="text-ink-muted">Unloading</p>
                                <p className="font-data font-semibold text-ink mt-0.5">
                                  {formatInr(row.expenses.unloading)}
                                </p>
                              </div>
                              <div>
                                <p className="text-ink-muted">Commission</p>
                                <p className="font-data font-semibold text-ink mt-0.5">
                                  {formatInr(row.expenses.commission)}
                                </p>
                              </div>
                              <div>
                                <p className="text-ink-muted">Est. Spoilage</p>
                                <p className="font-data font-semibold text-ink mt-0.5">
                                  {formatInr(row.expenses.spoilage)}
                                </p>
                              </div>
                              <div className="flex items-center justify-between">
                                <div>
                                  <p className="text-ink-muted">Weighment & Other</p>
                                  <p className="font-data font-semibold text-ink mt-0.5">
                                    {formatInr(row.expenses.other)}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onSelectMarketOnMap(row.marketYardId);
                                  }}
                                  className="text-xs font-semibold text-forest-800 underline cursor-pointer"
                                >
                                  View map
                                </button>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recharts Comparison Chart */}
      {chartData.length > 0 && (
        <div className="bg-surface border border-line rounded-lg p-5 sm:p-6">
          <h3 className="font-display text-sm font-semibold text-ink mb-4">
            Revenue vs. Expenses vs. Net Profit (Top 6 Markets)
          </h3>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 16, left: 8, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2dfd5" />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#515d56' }} />
                <YAxis
                  tickFormatter={(v) => `₹${Math.round(v / 1000)}k`}
                  tick={{ fontSize: 11, fill: '#515d56' }}
                />
                <Tooltip
                  formatter={(value: unknown) => formatInr(Number(value))}
                  contentStyle={{
                    borderRadius: 6,
                    border: '1px solid #e2dfd5',
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="gross" name="Gross Revenue" fill="#8ca89a" radius={[3, 3, 0, 0]} />
                <Bar dataKey="expenses" name="Total Expenses" fill="#c78b36" radius={[3, 3, 0, 0]} />
                <Bar dataKey="net" name="Net Profit" fill="#1b4332" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          {disclaimer && <p className="text-xs text-ink-subtle mt-4">{disclaimer}</p>}
        </div>
      )}
    </div>
  );
}
