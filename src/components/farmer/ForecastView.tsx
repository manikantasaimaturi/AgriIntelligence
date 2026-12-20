import { useEffect, useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api, formatInr, getErrorMessage } from '../../lib/api.ts';
import { useI18n } from '../../lib/i18n.tsx';
import { Crop, MarketPrice, MarketYard, PricePrediction } from '../../types.ts';

interface ForecastViewProps {
  crops: Crop[];
  markets: MarketYard[];
  selectedCropId: string;
  selectedMarketId: string;
  onCropChange: (id: string) => void;
  onMarketChange: (id: string) => void;
}

export function ForecastView({
  crops,
  markets,
  selectedCropId,
  selectedMarketId,
  onCropChange,
  onMarketChange,
}: ForecastViewProps) {
  const { lang, t } = useI18n();
  const [prediction, setPrediction] = useState<PricePrediction | null>(null);
  const [history, setHistory] = useState<MarketPrice[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!selectedCropId || !selectedMarketId) return;
    setLoading(true);
    setError('');
    api
      .get(`/predictions/${selectedMarketId}/${selectedCropId}`)
      .then((res) => {
        setPrediction(res.data.prediction);
        setHistory(res.data.history || []);
      })
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [selectedCropId, selectedMarketId]);

  const combinedChartData = [
    ...history.slice(-14).map((h) => ({
      label: h.date.slice(5),
      historical: h.modalPrice,
      predicted: null as number | null,
      range: null as [number, number] | null,
    })),
    ...(prediction?.forecast7d ?? []).map((f) => ({
      label: f.date.slice(5),
      historical: null as number | null,
      predicted: f.predictedModal,
      range: [f.lowerBound, f.upperBound] as [number, number],
    })),
  ];

  const recText =
    prediction?.recommendation === 'wait'
      ? t('wait')
      : prediction?.recommendation === 'sell_now'
      ? t('sellNow')
      : t('partialSell');

  const recColor =
    prediction?.recommendation === 'wait'
      ? 'text-positive'
      : prediction?.recommendation === 'sell_now'
      ? 'text-danger'
      : 'text-caution';

  return (
    <div className="space-y-6">
      <div className="bg-surface border border-line rounded-lg p-5 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="grid sm:grid-cols-2 gap-4 flex-1 min-w-[260px]">
            <div>
              <label className="block text-xs font-medium text-ink-muted mb-1">Market Yard</label>
              <select
                value={selectedMarketId}
                onChange={(e) => onMarketChange(e.target.value)}
                className="w-full px-3 py-2.5 text-sm bg-canvas border border-line rounded-md"
              >
                {markets.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.district})
                  </option>
                ))}
              </select>
            </div>
            <div>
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
          </div>

          <div className="text-xs text-ink-subtle max-w-xs">
            Model: Baseline Holt-Seasonal statistical forecast with arrival elasticity. Experimental — not a guaranteed price.
          </div>
        </div>
      </div>

      {loading && (
        <div className="bg-surface border border-line rounded-lg p-8 text-center text-sm text-ink-muted">
          Generating 7-day baseline forecast...
        </div>
      )}

      {error && (
        <div className="p-4 text-sm text-danger bg-[#fdf2f2] border border-[#f2c6c6] rounded-md">
          {error}
        </div>
      )}

      {prediction && !loading && (
        <>
          <div className="grid md:grid-cols-12 gap-6">
            <div className="md:col-span-8 bg-surface border border-line rounded-lg p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-medium text-ink-muted">
                  Sell-Now vs. Wait Decision Support · {prediction.dataPointsUsed} historical days used
                </p>
                <span className="text-xs text-ink-subtle">
                  Status: {prediction.status === 'insufficient_data' ? 'Unavailable (Insufficient data)' : prediction.status === 'experimental' ? 'Experimental' : 'Baseline statistical'}
                </span>
              </div>
              <h3 className={`font-display text-2xl font-bold mt-2 ${recColor}`}>{recText}</h3>
              <p className="text-sm text-ink-muted mt-2 leading-relaxed">
                {lang === 'te' ? prediction.recommendationReasonTe : prediction.recommendationReason}
              </p>
            </div>

            <div className="md:col-span-4 bg-surface border border-line rounded-lg p-6 grid grid-cols-2 gap-4 content-center">
              <div>
                <p className="text-xs text-ink-muted">Current Modal</p>
                <p className="font-data text-lg font-semibold text-ink mt-0.5">
                  {prediction.currentModal ? formatInr(prediction.currentModal) : '—'}
                </p>
              </div>
              <div>
                <p className="text-xs text-ink-muted">7-Day Change</p>
                <p
                  className={`font-data text-lg font-semibold mt-0.5 ${
                    prediction.expectedChangePercent > 0
                      ? 'text-positive'
                      : prediction.expectedChangePercent < 0
                      ? 'text-danger'
                      : 'text-ink'
                  }`}
                >
                  {prediction.expectedChangePercent > 0 ? '+' : ''}
                  {prediction.expectedChangePercent}%
                </p>
              </div>
              <div>
                <p className="text-xs text-ink-muted">Backtest MAE</p>
                <p className="font-data text-sm font-semibold text-ink mt-0.5">
                  {prediction.backtestMae !== null ? formatInr(prediction.backtestMae) : 'N/A'}
                </p>
              </div>
              <div>
                <p className="text-xs text-ink-muted">Backtest MAPE</p>
                <p className="font-data text-sm font-semibold text-ink mt-0.5">
                  {prediction.backtestMape !== null ? `${prediction.backtestMape}%` : 'N/A'}
                </p>
              </div>
            </div>
          </div>

          {prediction.forecast7d.length > 0 && (
            <div className="bg-surface border border-line rounded-lg p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <h3 className="font-display text-sm font-semibold text-ink">
                  Historical Modal Price (14 days) & 7-Day Forecast Range
                </h3>
                <span className="text-xs text-ink-muted">
                  Shaded band indicates uncertainty interval
                </span>
              </div>
              <div className="h-80 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={combinedChartData} margin={{ top: 10, right: 16, left: 8, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2dfd5" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#515d56' }} />
                    <YAxis
                      domain={['auto', 'auto']}
                      tickFormatter={(v) => `₹${v}`}
                      tick={{ fontSize: 11, fill: '#515d56' }}
                    />
                    <Tooltip
                      formatter={(val: unknown) => {
                        if (Array.isArray(val)) return `${formatInr(Number(val[0]))} – ${formatInr(Number(val[1]))}`;
                        return formatInr(Number(val));
                      }}
                      contentStyle={{ borderRadius: 6, border: '1px solid #e2dfd5', fontSize: 12 }}
                    />
                    <Area
                      type="monotone"
                      dataKey="range"
                      name="Uncertainty Band"
                      fill="#d7e7dd"
                      stroke="none"
                    />
                    <Line
                      type="monotone"
                      dataKey="historical"
                      name="Historical Modal"
                      stroke="#1b4332"
                      strokeWidth={2.5}
                      dot={{ r: 3 }}
                      connectNulls={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="predicted"
                      name="Predicted Modal"
                      stroke="#9a5b08"
                      strokeWidth={2.5}
                      strokeDasharray="5 4"
                      dot={{ r: 3 }}
                      connectNulls={false}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* 7-day breakdown table */}
          {prediction.forecast7d.length > 0 && (
            <div className="bg-surface border border-line rounded-lg overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-surface-muted border-b border-line text-xs text-ink-muted">
                    <tr>
                      <th className="text-left font-semibold px-5 py-3">Date</th>
                      <th className="text-right font-semibold px-4 py-3">Predicted Modal</th>
                      <th className="text-right font-semibold px-4 py-3">Lower Estimate</th>
                      <th className="text-right font-semibold px-4 py-3">Upper Estimate</th>
                      <th className="text-left font-semibold px-5 py-3">Expected Demand</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {prediction.forecast7d.map((f) => (
                      <tr key={f.date}>
                        <td className="px-5 py-3 font-medium text-ink">{f.dayLabel}</td>
                        <td className="px-4 py-3 text-right font-data font-semibold text-forest-900">
                          {formatInr(f.predictedModal)}
                        </td>
                        <td className="px-4 py-3 text-right font-data text-ink-muted">
                          {formatInr(f.lowerBound)}
                        </td>
                        <td className="px-4 py-3 text-right font-data text-ink-muted">
                          {formatInr(f.upperBound)}
                        </td>
                        <td className="px-5 py-3 text-xs capitalize text-ink-muted">
                          {f.expectedDemand}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <p className="text-xs text-ink-subtle">{prediction.disclaimer}</p>
        </>
      )}
    </div>
  );
}
