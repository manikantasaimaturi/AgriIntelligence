import type { Crop, GeoPoint, MarketPrice, MarketYard } from '../types.ts';
import { calculateDistanceKm } from './geo.ts';

export interface ProfitCalculationInput {
  farmerLocation: GeoPoint;
  crop: Crop;
  quantityQtl: number;
  qualityGrade: 'A' | 'B' | 'C';
  transportRatePerKmQtl?: number;
  otherExpensePerQtl?: number;
  maxDistanceKm?: number;
  markets: MarketYard[];
  latestPricesByMarket: Map<string, MarketPrice>;
}

export interface MarketProfitResult {
  marketYardId: string;
  marketName: string;
  marketCode: string;
  district: string;
  state: string;
  distanceKm: number;
  location: GeoPoint;
  priceDate: string | null;
  sourceType: string;
  verificationStatus: string;
  demandLevel: 'high' | 'moderate' | 'low';
  supplyLevel: 'tight' | 'balanced' | 'surplus';
  arrivalQtyQtl: number;
  minPrice: number;
  maxPrice: number;
  modalPrice: number;
  effectiveSellingPrice: number;
  qualityFactor: number;
  grossRevenue: number;
  expenses: {
    transport: number;
    loading: number;
    unloading: number;
    commission: number;
    spoilage: number;
    other: number;
    total: number;
  };
  netProfit: number;
  profitPerQtl: number;
  rank: number;
  isBestNetProfit: boolean;
  isHighestModal: boolean;
  recommendationLabel: string;
  recommendationNote: string;
  recommendationNoteTe: string;
}

export function calculateMarketProfits(
  input: ProfitCalculationInput
): MarketProfitResult[] {
  const {
    farmerLocation,
    crop,
    quantityQtl,
    qualityGrade,
    otherExpensePerQtl = 12,
    maxDistanceKm = 500,
    markets,
    latestPricesByMarket,
  } = input;

  const qty = Math.max(0.1, Number(quantityQtl) || 1);
  const qualityFactor =
    qualityGrade === 'A'
      ? crop.qualityFactors.gradeA
      : qualityGrade === 'C'
      ? crop.qualityFactors.gradeC
      : crop.qualityFactors.gradeB;

  const ratePerKmQtl =
    typeof input.transportRatePerKmQtl === 'number' && input.transportRatePerKmQtl > 0
      ? input.transportRatePerKmQtl
      : crop.defaultTransportRatePerKmQtl;

  const results: MarketProfitResult[] = [];

  for (const market of markets) {
    if (!market.active) continue;
    const priceRecord = latestPricesByMarket.get(market.id);
    if (!priceRecord) continue;

    const distanceKm = calculateDistanceKm(farmerLocation, market.location);
    if (distanceKm > maxDistanceKm) continue;

    const effectiveSellingPrice = Math.round(priceRecord.modalPrice * qualityFactor);
    const grossRevenue = Math.round(effectiveSellingPrice * qty);

    // Distance-based transport with realistic minimum short-haul base fee
    const transportPerQtl = Math.max(25, distanceKm * ratePerKmQtl);
    const transport = Math.round(transportPerQtl * qty);
    const loading = Math.round(market.loadingCostPerQtl * qty);
    const unloading = Math.round(market.unloadingCostPerQtl * qty);
    const commission = Math.round(grossRevenue * (market.commissionPercent / 100));

    // Spoilage scales with transit time proxy (distance) and crop perishability + lower grade penalty
    const transitDays = Math.min(2.5, Math.max(0.15, distanceKm / 220));
    const gradeRisk = qualityGrade === 'C' ? 1.45 : qualityGrade === 'B' ? 1.0 : 0.72;
    const spoilagePercent = crop.perishabilityPerDayPercent * transitDays * gradeRisk;
    const spoilage = Math.round(grossRevenue * (spoilagePercent / 100));

    const other = Math.round((market.weighmentFeePerQtl + otherExpensePerQtl) * qty);
    const totalExpenses = transport + loading + unloading + commission + spoilage + other;
    const netProfit = grossRevenue - totalExpenses;
    const profitPerQtl = Math.round(netProfit / qty);

    results.push({
      marketYardId: market.id,
      marketName: market.name,
      marketCode: market.code,
      district: market.district,
      state: market.state,
      distanceKm,
      location: market.location,
      priceDate: priceRecord.date,
      sourceType: priceRecord.sourceType,
      verificationStatus: priceRecord.verificationStatus,
      demandLevel: priceRecord.demandLevel,
      supplyLevel: priceRecord.supplyLevel,
      arrivalQtyQtl: priceRecord.arrivalQtyQtl,
      minPrice: priceRecord.minPrice,
      maxPrice: priceRecord.maxPrice,
      modalPrice: priceRecord.modalPrice,
      effectiveSellingPrice,
      qualityFactor,
      grossRevenue,
      expenses: {
        transport,
        loading,
        unloading,
        commission,
        spoilage,
        other,
        total: totalExpenses,
      },
      netProfit,
      profitPerQtl,
      rank: 0,
      isBestNetProfit: false,
      isHighestModal: false,
      recommendationLabel: 'Alternative',
      recommendationNote: '',
      recommendationNoteTe: '',
    });
  }

  if (results.length === 0) return [];

  const highestModal = Math.max(...results.map((r) => r.modalPrice));
  results.sort((a, b) => b.netProfit - a.netProfit);

  const best = results[0];
  results.forEach((item, index) => {
    item.rank = index + 1;
    item.isBestNetProfit = index === 0;
    item.isHighestModal = item.modalPrice === highestModal;

    if (index === 0) {
      item.recommendationLabel = 'Best Net Return';
      if (item.isHighestModal) {
        item.recommendationNote = `Top net profit and highest modal price among reachable markets (${item.distanceKm} km away).`;
        item.recommendationNoteTe = `సమీప మార్కెట్లలో అత్యధిక నికర లాభం మరియు అత్యధిక మోడల్ ధర (${item.distanceKm} కి.మీ దూరం).`;
      } else {
        item.recommendationNote = `Beats higher-priced distant yards once transport (₹${item.expenses.transport.toLocaleString('en-IN')}) and spoilage are deducted.`;
        item.recommendationNoteTe = `రవాణా (₹${item.expenses.transport.toLocaleString('en-IN')}) మరియు నష్టం ఖర్చులు తీసివేసిన తర్వాత అత్యధిక నికర లాభం ఇచ్చే మార్కెట్.`;
      }
    } else if (item.isHighestModal) {
      const gap = best.netProfit - item.netProfit;
      item.recommendationLabel = 'Higher Price, Lower Net';
      item.recommendationNote = `Highest quoted modal price, but ₹${gap.toLocaleString('en-IN')} lower net return than ${best.marketName} due to distance & expenses.`;
      item.recommendationNoteTe = `అత్యధిక మోడల్ ధర ఉన్నప్పటికీ, రవాణా మరియు ఖర్చుల వల్ల ${best.marketName} కంటే ₹${gap.toLocaleString('en-IN')} తక్కువ నికర లాభం.`;
    } else if (item.demandLevel === 'high' && item.supplyLevel === 'tight') {
      item.recommendationLabel = 'High Demand Option';
      item.recommendationNote = `Strong buyer demand with tight arrivals. Good backup market if ${best.marketName} faces long queues.`;
      item.recommendationNoteTe = `తక్కువ రాబడులతో అధిక డిమాండ్ ఉంది. మంచి ప్రత్యామ్నాయ మార్కెట్.`;
    } else {
      const diff = best.netProfit - item.netProfit;
      item.recommendationLabel = 'Lower Return';
      item.recommendationNote = `₹${diff.toLocaleString('en-IN')} lower estimated net profit compared to ${best.marketName}.`;
      item.recommendationNoteTe = `${best.marketName} కంటే అంచనా నికర లాభం ₹${diff.toLocaleString('en-IN')} తక్కువ.`;
    }
  });

  return results;
}
