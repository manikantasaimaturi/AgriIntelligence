import type { Crop, ForecastDay, MarketPrice, PricePrediction } from '../types.ts';

function addDays(dateStr: string, days: number): string {
  const dt = new Date(`${dateStr}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

function getDayShortLabel(dateStr: string): string {
  const dt = new Date(`${dateStr}T00:00:00Z`);
  return dt.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
}

function computeStandardDeviation(values: number[]): number {
  if (values.length < 2) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / (values.length - 1);
  return Math.sqrt(variance);
}

/**
 * Baseline Statistical Time-Series Forecasting Engine
 * Combines Holt's Double Exponential Smoothing (level + trend)
 * with day-of-week seasonality adjustment and arrival-pressure elasticity.
 * Honest uncertainty bands and transparent rolling backtest metrics.
 */
export function generatePriceForecast(
  marketYardId: string,
  crop: Crop,
  historicalPrices: MarketPrice[],
  weatherTempAnomalyC = 0
): PricePrediction {
  const sorted = [...historicalPrices]
    .filter((p) => p.verificationStatus !== 'rejected')
    .sort((a, b) => a.date.localeCompare(b.date));

  const generatedAt = new Date().toISOString();
  const baseId = `pred_${marketYardId}_${crop.id}`;

  if (sorted.length < 7) {
    return {
      id: baseId,
      marketYardId,
      cropId: crop.id,
      generatedAt,
      status: 'insufficient_data',
      modelName: 'Holt-Seasonal Baseline (Insufficient History)',
      dataPointsUsed: sorted.length,
      currentModal: sorted.length > 0 ? sorted[sorted.length - 1].modalPrice : null,
      forecast7d: [],
      trend: 'stable',
      expectedChangePercent: 0,
      recommendation: 'partial_sell',
      recommendationReason: `Only ${sorted.length} historical price records are available for this market-crop pair. At least 7 days are required to generate an experimental baseline forecast.`,
      recommendationReasonTe: `ఈ మార్కెట్‌కు కేవలం ${sorted.length} రోజుల ధర డేటా మాత్రమే ఉంది. కనీసం 7 రోజుల డేటా అవసరం.`,
      backtestMae: null,
      backtestMape: null,
      disclaimer:
        'Experimental statistical estimate based on limited records. Not a guaranteed future auction price.',
    };
  }

  const prices = sorted.map((p) => p.modalPrice);
  const arrivals = sorted.map((p) => p.arrivalQtyQtl);
  const n = prices.length;
  const lastRecord = sorted[n - 1];
  const currentModal = lastRecord.modalPrice;

  // Step 1: Fit Holt Double Exponential Smoothing
  const alpha = 0.42; // Level smoothing
  const beta = 0.16; // Trend smoothing
  let level = prices[0];
  let trend = (prices[Math.min(3, n - 1)] - prices[0]) / Math.max(1, Math.min(3, n - 1));
  const oneStepErrors: number[] = [];

  for (let i = 1; i < n; i++) {
    const forecast = level + trend;
    const error = prices[i] - forecast;
    if (i >= 5) oneStepErrors.push(error);

    const prevLevel = level;
    level = alpha * prices[i] + (1 - alpha) * (level + trend);
    trend = beta * (level - prevLevel) + (1 - beta) * trend;
  }

  // Step 2: Day-of-week multiplicative seasonality (only dampened if < 21 points)
  const dowSums = new Array(7).fill(0);
  const dowCounts = new Array(7).fill(0);
  const overallMean = prices.reduce((a, b) => a + b, 0) / n;
  for (const row of sorted) {
    const dow = new Date(`${row.date}T00:00:00Z`).getUTCDay();
    dowSums[dow] += row.modalPrice;
    dowCounts[dow] += 1;
  }
  const seasonalStrength = n >= 21 ? 0.35 : 0.15;
  const dowFactor = dowSums.map((sum, dow) => {
    if (dowCounts[dow] === 0 || overallMean === 0) return 1;
    const raw = sum / dowCounts[dow] / overallMean;
    return 1 + (raw - 1) * seasonalStrength;
  });

  // Step 3: Arrival pressure adjustment (recent 5d avg vs overall avg)
  const avgArrival = arrivals.reduce((a, b) => a + b, 0) / n;
  const recentWindow = arrivals.slice(-Math.min(5, n));
  const recentArrival = recentWindow.reduce((a, b) => a + b, 0) / recentWindow.length;
  const arrivalRatio = avgArrival > 0 ? (recentArrival - avgArrival) / avgArrival : 0;
  // Tight arrivals nudge price gently up; glut nudges gently down (bounded ±3.5%)
  const arrivalPressureFactor = Math.max(-0.035, Math.min(0.035, -arrivalRatio * 0.08));

  // Weather stress gently lifts perishable prices during high heat anomalies
  const weatherFactor =
    crop.perishabilityPerDayPercent >= 1.0 && weatherTempAnomalyC > 2
      ? Math.min(0.025, weatherTempAnomalyC * 0.005)
      : 0;

  // Step 4: Honest rolling backtest (MAE & MAPE) on 1-step-ahead errors
  const backtestMae =
    oneStepErrors.length >= 5
      ? Math.round(oneStepErrors.reduce((a, b) => a + Math.abs(b), 0) / oneStepErrors.length)
      : null;
  const backtestMape =
    oneStepErrors.length >= 5
      ? Math.round(
          (oneStepErrors.reduce(
            (acc, err, idx) => acc + Math.abs(err) / Math.max(1, prices[idx + 5]),
            0
          ) /
            oneStepErrors.length) *
            1000
        ) / 10
      : null;

  const residualStd = Math.max(currentModal * 0.014, computeStandardDeviation(oneStepErrors));

  // Step 5: Generate 7-day forecast with damped trend & expanding uncertainty band
  const dampingPhi = 0.86;
  const forecast7d: ForecastDay[] = [];
  let cumulativeDamp = 0;

  for (let h = 1; h <= 7; h++) {
    cumulativeDamp += dampingPhi ** h;
    const targetDate = addDays(lastRecord.date, h);
    const dow = new Date(`${targetDate}T00:00:00Z`).getUTCDay();

    const baseForecast = level + trend * cumulativeDamp;
    const adjusted = baseForecast * dowFactor[dow] * (1 + (arrivalPressureFactor + weatherFactor) * (h / 7));
    const predictedModal = Math.max(Math.round(currentModal * 0.72), Math.round(adjusted));

    const uncertainty = Math.round(1.28 * residualStd * Math.sqrt(h * 0.65));
    const lowerBound = Math.max(0, predictedModal - uncertainty);
    const upperBound = predictedModal + uncertainty;

    const deltaPct = ((predictedModal - currentModal) / Math.max(1, currentModal)) * 100;
    const expectedDemand: 'high' | 'moderate' | 'low' =
      deltaPct > 1.8 || lastRecord.demandLevel === 'high'
        ? 'high'
        : deltaPct < -1.8
        ? 'low'
        : 'moderate';

    forecast7d.push({
      date: targetDate,
      dayLabel: getDayShortLabel(targetDate),
      predictedModal,
      lowerBound,
      upperBound,
      expectedDemand,
    });
  }

  const endPrice = forecast7d[forecast7d.length - 1].predictedModal;
  const expectedChangePercent =
    Math.round(((endPrice - currentModal) / Math.max(1, currentModal)) * 1000) / 10;

  const trendLabel: 'rising' | 'stable' | 'falling' =
    expectedChangePercent >= 2.0
      ? 'rising'
      : expectedChangePercent <= -2.0
      ? 'falling'
      : 'stable';

  // Compare 5-day expected gain vs crop spoilage/storage loss cost
  const day5Price = forecast7d[4]?.predictedModal ?? endPrice;
  const day5GainPct = ((day5Price - currentModal) / Math.max(1, currentModal)) * 100;
  const storageLoss5dPct = crop.perishabilityPerDayPercent * 5 + 0.55; // +0.55% holding/interest cost

  let recommendation: 'sell_now' | 'wait' | 'partial_sell';
  let recommendationReason: string;
  let recommendationReasonTe: string;

  if (trendLabel === 'falling') {
    recommendation = 'sell_now';
    recommendationReason = `Prices are projected to ease by ${Math.abs(expectedChangePercent)}% over 7 days as recent arrivals soften buyer bids. Selling now protects net realization before further dip and spoilage.`;
    recommendationReasonTe = `రాబోయే 7 రోజుల్లో ధరలు సుమారు ${Math.abs(expectedChangePercent)}% తగ్గే సూచనలు ఉన్నాయి. ఇప్పుడే అమ్మడం ద్వారా మెరుగైన రాబడి పొందవచ్చు.`;
  } else if (day5GainPct > storageLoss5dPct + 1.0 && crop.storageHalfLifeDays >= 10) {
    recommendation = 'wait';
    recommendationReason = `Projected 5-day gain (+${day5GainPct.toFixed(1)}%) outweighs estimated storage and spoilage loss (${storageLoss5dPct.toFixed(1)}%). Consider holding 4–5 days if dry storage is available.`;
    recommendationReasonTe = `రాబోయే 5 రోజుల్లో అంచనా ధర పెరుగుదల (+${day5GainPct.toFixed(1)}%) నిల్వ నష్టం (${storageLoss5dPct.toFixed(1)}%) కంటే ఎక్కువగా ఉంది. 4–5 రోజులు వేచి ఉండటం లాభదాయకం.`;
  } else {
    recommendation = 'partial_sell';
    recommendationReason = `Market looks relatively steady (${expectedChangePercent >= 0 ? '+' : ''}${expectedChangePercent}% over 7 days) relative to storage risk (${storageLoss5dPct.toFixed(1)}%). Consider selling 50–60% now and watching arrivals for the remainder.`;
    recommendationReasonTe = `మార్కెట్ ధరలు స్థిరంగా ఉన్నాయి (${expectedChangePercent >= 0 ? '+' : ''}${expectedChangePercent}%). సగం పంటను ఇప్పుడు అమ్మి, మిగిలినదానికి ధరలను గమనించండి.`;
  }

  return {
    id: baseId,
    marketYardId,
    cropId: crop.id,
    generatedAt,
    status: sorted.length >= 20 ? 'ready' : 'experimental',
    modelName: 'Holt-Seasonal Baseline + Arrival Elasticity',
    dataPointsUsed: sorted.length,
    currentModal,
    forecast7d,
    trend: trendLabel,
    expectedChangePercent,
    recommendation,
    recommendationReason,
    recommendationReasonTe,
    backtestMae,
    backtestMape,
    disclaimer:
      'Demonstration baseline statistical forecast (experimental). Actual auction prices depend on real-time quality, arrivals, and trader demand—not a guaranteed price.',
  };
}
