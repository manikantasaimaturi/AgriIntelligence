import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import type {
  AuctionRecord,
  Crop,
  CropArrival,
  DataSourceRecord,
  DatabaseSchema,
  MarketPrice,
  MarketYard,
  NotificationItem,
  TraderQuote,
} from './types.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'agri-intelligence.json');
export const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');

// Deterministic pseudo-random helper so demonstration seed data is consistent and realistic
function seededNoise(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function daysAgo(days: number): string {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

function buildSeedDatabase(): DatabaseSchema {
  const nowIso = new Date().toISOString();

  const crops: Crop[] = [
    {
      id: 'crop-chilli',
      name: 'Red Chilli (Teja / Guntur)',
      nameTe: 'ఎర్ర మిర్చి (తేజ)',
      category: 'Spice',
      unit: 'quintal',
      perishabilityPerDayPercent: 0.25,
      storageHalfLifeDays: 120,
      mspInr: undefined,
      qualityFactors: { gradeA: 1.12, gradeB: 1.0, gradeC: 0.84 },
      defaultTransportRatePerKmQtl: 1.35,
      iconKey: 'flame',
    },
    {
      id: 'crop-paddy',
      name: 'Paddy (Sona Masoori)',
      nameTe: 'వరి (సోనా మసూరి)',
      category: 'Grain',
      unit: 'quintal',
      perishabilityPerDayPercent: 0.15,
      storageHalfLifeDays: 180,
      mspInr: 2300,
      qualityFactors: { gradeA: 1.08, gradeB: 1.0, gradeC: 0.88 },
      defaultTransportRatePerKmQtl: 1.1,
      iconKey: 'wheat',
    },
    {
      id: 'crop-cotton',
      name: 'Cotton (Long Staple)',
      nameTe: 'పత్తి',
      category: 'Commercial',
      unit: 'quintal',
      perishabilityPerDayPercent: 0.18,
      storageHalfLifeDays: 150,
      mspInr: 7521,
      qualityFactors: { gradeA: 1.07, gradeB: 1.0, gradeC: 0.86 },
      defaultTransportRatePerKmQtl: 1.4,
      iconKey: 'cloud',
    },
    {
      id: 'crop-turmeric',
      name: 'Turmeric (Finger)',
      nameTe: 'పసుపు',
      category: 'Spice',
      unit: 'quintal',
      perishabilityPerDayPercent: 0.12,
      storageHalfLifeDays: 240,
      mspInr: undefined,
      qualityFactors: { gradeA: 1.14, gradeB: 1.0, gradeC: 0.82 },
      defaultTransportRatePerKmQtl: 1.25,
      iconKey: 'sun',
    },
    {
      id: 'crop-maize',
      name: 'Maize (Yellow Hybrid)',
      nameTe: 'మొక్కజొన్న',
      category: 'Grain',
      unit: 'quintal',
      perishabilityPerDayPercent: 0.22,
      storageHalfLifeDays: 90,
      mspInr: 2225,
      qualityFactors: { gradeA: 1.05, gradeB: 1.0, gradeC: 0.89 },
      defaultTransportRatePerKmQtl: 1.05,
      iconKey: 'sprout',
    },
    {
      id: 'crop-gram',
      name: 'Bengal Gram (Chana)',
      nameTe: 'శనగలు',
      category: 'Pulse',
      unit: 'quintal',
      perishabilityPerDayPercent: 0.14,
      storageHalfLifeDays: 160,
      mspInr: 5650,
      qualityFactors: { gradeA: 1.09, gradeB: 1.0, gradeC: 0.87 },
      defaultTransportRatePerKmQtl: 1.15,
      iconKey: 'bean',
    },
    {
      id: 'crop-onion',
      name: 'Onion (Red Bulb)',
      nameTe: 'ఉల్లిపాయలు',
      category: 'Vegetable',
      unit: 'quintal',
      perishabilityPerDayPercent: 1.15,
      storageHalfLifeDays: 25,
      mspInr: undefined,
      qualityFactors: { gradeA: 1.15, gradeB: 1.0, gradeC: 0.78 },
      defaultTransportRatePerKmQtl: 1.25,
      iconKey: 'circle',
    },
    {
      id: 'crop-tomato',
      name: 'Tomato (Hybrid)',
      nameTe: 'టమాటా',
      category: 'Vegetable',
      unit: 'quintal',
      perishabilityPerDayPercent: 3.4,
      storageHalfLifeDays: 4,
      mspInr: undefined,
      qualityFactors: { gradeA: 1.22, gradeB: 1.0, gradeC: 0.72 },
      defaultTransportRatePerKmQtl: 1.75,
      iconKey: 'apple',
    },
  ];

  const marketYards: MarketYard[] = [
    {
      id: 'yard-guntur',
      name: 'Guntur Mirchi Yard',
      code: 'AP-GNT-01',
      state: 'Andhra Pradesh',
      district: 'Guntur',
      mandal: 'Guntur Urban',
      location: { lat: 16.3067, lng: 80.4365 },
      commissionPercent: 1.5,
      loadingCostPerQtl: 22,
      unloadingCostPerQtl: 20,
      weighmentFeePerQtl: 8,
      operatingHours: '06:00 AM – 04:00 PM',
      facilities: ['Cold Storage', 'Electronic Weighing', 'eNAM Desk', 'Moisture Lab'],
      primaryCrops: ['crop-chilli', 'crop-cotton', 'crop-paddy', 'crop-turmeric'],
      active: true,
      contactPhone: '+91 863 222 1044',
      createdAt: nowIso,
    },
    {
      id: 'yard-vijayawada',
      name: 'Gollapudi Market Yard',
      code: 'AP-NTR-02',
      state: 'Andhra Pradesh',
      district: 'NTR (Vijayawada)',
      mandal: 'Vijayawada Rural',
      location: { lat: 16.5361, lng: 80.5818 },
      commissionPercent: 1.25,
      loadingCostPerQtl: 18,
      unloadingCostPerQtl: 18,
      weighmentFeePerQtl: 7,
      operatingHours: '05:30 AM – 03:00 PM',
      facilities: ['Electronic Weighing', 'Covered Auction Shed', 'Grading Unit'],
      primaryCrops: ['crop-paddy', 'crop-maize', 'crop-onion', 'crop-tomato'],
      active: true,
      contactPhone: '+91 866 241 3390',
      createdAt: nowIso,
    },
    {
      id: 'yard-warangal',
      name: 'Enumamula Market Yard',
      code: 'TS-WGL-01',
      state: 'Telangana',
      district: 'Warangal',
      mandal: 'Warangal',
      location: { lat: 17.9943, lng: 79.6226 },
      commissionPercent: 1.5,
      loadingCostPerQtl: 20,
      unloadingCostPerQtl: 18,
      weighmentFeePerQtl: 6,
      operatingHours: '06:00 AM – 05:00 PM',
      facilities: ['Cotton Ginning Hub', 'eNAM Desk', 'Cold Storage', 'Truck Parking'],
      primaryCrops: ['crop-chilli', 'crop-cotton', 'crop-turmeric', 'crop-maize'],
      active: true,
      contactPhone: '+91 870 245 7711',
      createdAt: nowIso,
    },
    {
      id: 'yard-khammam',
      name: 'Khammam Agricultural Yard',
      code: 'TS-KHM-02',
      state: 'Telangana',
      district: 'Khammam',
      mandal: 'Khammam Urban',
      location: { lat: 17.2473, lng: 80.1514 },
      commissionPercent: 1.35,
      loadingCostPerQtl: 19,
      unloadingCostPerQtl: 17,
      weighmentFeePerQtl: 6,
      operatingHours: '06:00 AM – 03:30 PM',
      facilities: ['Covered Auction Shed', 'Electronic Weighing', 'Moisture Lab'],
      primaryCrops: ['crop-chilli', 'crop-cotton', 'crop-paddy', 'crop-maize'],
      active: true,
      contactPhone: '+91 8742 230 198',
      createdAt: nowIso,
    },
    {
      id: 'yard-kurnool',
      name: 'Kurnool Market Yard',
      code: 'AP-KNL-03',
      state: 'Andhra Pradesh',
      district: 'Kurnool',
      mandal: 'Kurnool Urban',
      location: { lat: 15.8281, lng: 78.0373 },
      commissionPercent: 1.4,
      loadingCostPerQtl: 16,
      unloadingCostPerQtl: 15,
      weighmentFeePerQtl: 6,
      operatingHours: '06:00 AM – 04:00 PM',
      facilities: ['Onion Storage Shed', 'Electronic Weighing', 'eNAM Desk'],
      primaryCrops: ['crop-onion', 'crop-gram', 'crop-cotton', 'crop-tomato'],
      active: true,
      contactPhone: '+91 8518 225 409',
      createdAt: nowIso,
    },
    {
      id: 'yard-nizamabad',
      name: 'Nizamabad Mandi Yard',
      code: 'TS-NZB-03',
      state: 'Telangana',
      district: 'Nizamabad',
      mandal: 'Nizamabad North',
      location: { lat: 18.6725, lng: 78.0941 },
      commissionPercent: 1.45,
      loadingCostPerQtl: 18,
      unloadingCostPerQtl: 16,
      weighmentFeePerQtl: 7,
      operatingHours: '06:30 AM – 04:30 PM',
      facilities: ['Turmeric Auction Platform', 'Moisture Lab', 'eNAM Desk'],
      primaryCrops: ['crop-turmeric', 'crop-maize', 'crop-paddy', 'crop-gram'],
      active: true,
      contactPhone: '+91 8462 228 914',
      createdAt: nowIso,
    },
    {
      id: 'yard-rajahmundry',
      name: 'Rajahmundry Market Yard',
      code: 'AP-EGD-04',
      state: 'Andhra Pradesh',
      district: 'East Godavari',
      mandal: 'Rajamahendravaram',
      location: { lat: 17.0005, lng: 81.804 },
      commissionPercent: 1.2,
      loadingCostPerQtl: 17,
      unloadingCostPerQtl: 16,
      weighmentFeePerQtl: 6,
      operatingHours: '06:00 AM – 03:00 PM',
      facilities: ['Paddy Moisture Lab', 'Covered Shed', 'Electronic Weighing'],
      primaryCrops: ['crop-paddy', 'crop-maize', 'crop-tomato', 'crop-onion'],
      active: true,
      contactPhone: '+91 883 246 8821',
      createdAt: nowIso,
    },
    {
      id: 'yard-adilabad',
      name: 'Adilabad Cotton Yard',
      code: 'TS-ADB-04',
      state: 'Telangana',
      district: 'Adilabad',
      mandal: 'Adilabad Urban',
      location: { lat: 19.6641, lng: 78.532 },
      commissionPercent: 1.3,
      loadingCostPerQtl: 18,
      unloadingCostPerQtl: 16,
      weighmentFeePerQtl: 6,
      operatingHours: '07:00 AM – 04:30 PM',
      facilities: ['Cotton Grading Lab', 'CCI Procurement Desk', 'Truck Parking'],
      primaryCrops: ['crop-cotton', 'crop-gram', 'crop-turmeric', 'crop-maize'],
      active: true,
      contactPhone: '+91 8732 226 117',
      createdAt: nowIso,
    },
  ];

  // Realistic base prices (INR per quintal) and trend drifts per crop
  const cropBase: Record<string, { price: number; arrival: number; driftPerDay: number; vol: number }> = {
    'crop-chilli': { price: 16800, arrival: 4200, driftPerDay: 24, vol: 0.032 },
    'crop-paddy': { price: 2480, arrival: 6800, driftPerDay: 3.8, vol: 0.018 },
    'crop-cotton': { price: 7620, arrival: 3100, driftPerDay: -8.5, vol: 0.022 },
    'crop-turmeric': { price: 12950, arrival: 1950, driftPerDay: 29, vol: 0.028 },
    'crop-maize': { price: 2340, arrival: 3700, driftPerDay: 2.1, vol: 0.02 },
    'crop-gram': { price: 5880, arrival: 1400, driftPerDay: -4.2, vol: 0.021 },
    'crop-onion': { price: 2650, arrival: 2900, driftPerDay: -14, vol: 0.055 },
    'crop-tomato': { price: 1920, arrival: 2200, driftPerDay: 11, vol: 0.075 },
  };

  // Market price premiums create interesting net-profit tradeoffs (distant higher price vs closer lower transport)
  const yardPremium: Record<string, number> = {
    'yard-guntur': 1.032,
    'yard-vijayawada': 0.992,
    'yard-warangal': 1.045,
    'yard-khammam': 1.015,
    'yard-kurnool': 0.985,
    'yard-nizamabad': 1.028,
    'yard-rajahmundry': 1.005,
    'yard-adilabad': 1.018,
  };

  const marketPrices: MarketPrice[] = [];
  const cropArrivals: CropArrival[] = [];
  const auctionRecords: AuctionRecord[] = [];
  const historyDays = 35;

  marketYards.forEach((yard, yi) => {
    crops.forEach((crop, ci) => {
      const cfg = cropBase[crop.id];
      const premium = yardPremium[yard.id] ?? 1.0;

      for (let d = historyDays - 1; d >= 0; d--) {
        const date = daysAgo(d);
        const seed = yi * 1000 + ci * 100 + d;
        const n1 = seededNoise(seed) - 0.5;
        const n2 = seededNoise(seed + 17) - 0.5;
        const seasonalWave = Math.sin((historyDays - d) / 6.5 + yi * 0.4) * cfg.vol * 0.6;
        const trendShift = (historyDays - d) * cfg.driftPerDay;

        // Specific crop-yard synergy adjustments so different markets win per crop
        let synergy = 0;
        if (yard.id === 'yard-guntur' && crop.id === 'crop-chilli') synergy = 0.035;
        if (yard.id === 'yard-nizamabad' && crop.id === 'crop-turmeric') synergy = 0.055;
        if (yard.id === 'yard-adilabad' && crop.id === 'crop-cotton') synergy = 0.045;
        if (yard.id === 'yard-kurnool' && crop.id === 'crop-onion') synergy = 0.06;
        if (yard.id === 'yard-rajahmundry' && crop.id === 'crop-paddy') synergy = 0.032;

        const modalPrice = Math.max(
          500,
          Math.round((cfg.price * (premium + synergy) + trendShift) * (1 + seasonalWave + n1 * cfg.vol))
        );
        const spread = Math.max(80, Math.round(modalPrice * (0.045 + seededNoise(seed + 3) * 0.035)));
        const minPrice = Math.max(350, modalPrice - Math.round(spread * 0.9));
        const maxPrice = modalPrice + spread;

        const arrivalQtyQtl = Math.max(
          180,
          Math.round(cfg.arrival * (0.65 + seededNoise(seed + 51) * 0.7) * (yard.primaryCrops.includes(crop.id) ? 1.2 : 0.45))
        );

        const demandRatio = arrivalQtyQtl / cfg.arrival;
        const demandLevel: 'high' | 'moderate' | 'low' =
          demandRatio < 0.78 ? 'high' : demandRatio > 1.15 ? 'low' : 'moderate';
        const supplyLevel: 'tight' | 'balanced' | 'surplus' =
          demandRatio < 0.78 ? 'tight' : demandRatio > 1.15 ? 'surplus' : 'balanced';

        const sourceType = d % 3 === 0 ? 'official_verified' : d % 2 === 0 ? 'government_published' : 'demo_sample';
        const verificationStatus = 'verified';

        marketPrices.push({
          id: `mp_${yard.id}_${crop.id}_${date}`,
          marketYardId: yard.id,
          cropId: crop.id,
          date,
          minPrice,
          maxPrice,
          modalPrice,
          unit: 'quintal',
          arrivalQtyQtl,
          demandLevel,
          supplyLevel,
          sourceType,
          verificationStatus,
          submittedByUserId: 'seed-system',
          submittedByName: sourceType === 'government_published' ? 'Agmarknet Sample Feed' : 'Yard Demo Official',
          createdAt: `${date}T08:30:00.000Z`,
          updatedAt: `${date}T08:30:00.000Z`,
        });

        // Store recent 7 days of crop arrivals & auction records for analytics
        if (d < 7 && yard.primaryCrops.includes(crop.id)) {
          cropArrivals.push({
            id: `arr_${yard.id}_${crop.id}_${date}`,
            marketYardId: yard.id,
            cropId: crop.id,
            date,
            quantityQtl: arrivalQtyQtl,
            lotsCount: Math.max(8, Math.round(arrivalQtyQtl / 18)),
            sourceType,
            submittedByUserId: 'seed-system',
            createdAt: `${date}T09:00:00.000Z`,
          });

          auctionRecords.push({
            id: `auc_${yard.id}_${crop.id}_${date}`,
            marketYardId: yard.id,
            cropId: crop.id,
            date,
            auctionPrice: Math.round(modalPrice * (1 + n2 * 0.025)),
            quantitySoldQtl: Math.round(arrivalQtyQtl * (0.82 + seededNoise(seed + 71) * 0.14)),
            lotsSold: Math.max(6, Math.round(arrivalQtyQtl / 21)),
            grade: d % 2 === 0 ? 'A' : 'B',
            submittedByUserId: 'seed-system',
            createdAt: `${date}T13:15:00.000Z`,
          });
        }
      }
    });
  });

  // Add one flagged suspicious submission for admin review demo
  marketPrices.push({
    id: 'mp_flagged_demo_1',
    marketYardId: 'yard-khammam',
    cropId: 'crop-chilli',
    date: daysAgo(0),
    minPrice: 28900,
    maxPrice: 31500,
    modalPrice: 29800,
    unit: 'quintal',
    arrivalQtyQtl: 95,
    demandLevel: 'high',
    supplyLevel: 'tight',
    sourceType: 'demo_sample',
    verificationStatus: 'flagged',
    submittedByUserId: 'seed-outlier',
    submittedByName: 'Sample Outlier Check',
    auditNote: 'Flagged automatically: modal price exceeds 30-day rolling mean by > 70%. Requires admin review.',
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  const traderQuotes: TraderQuote[] = [
    {
      id: 'tq-1',
      marketYardId: 'yard-guntur',
      cropId: 'crop-chilli',
      traderUserId: 'seed-trader-1',
      traderName: 'Srinivas Rao (Sample)',
      businessName: 'Sri Lakshmi Spice Traders',
      quoteType: 'buying',
      pricePerQtl: 17450,
      quantityQtl: 85,
      grade: 'A',
      validUntil: daysAgo(-3),
      notes: 'Sun-dried Teja lots, moisture below 11%. Spot payment at yard.',
      sourceType: 'trader_reported',
      status: 'active',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'tq-2',
      marketYardId: 'yard-warangal',
      cropId: 'crop-cotton',
      traderUserId: 'seed-trader-2',
      traderName: 'Mahesh Reddy (Sample)',
      businessName: 'Deccan Fibre Corp',
      quoteType: 'buying',
      pricePerQtl: 7710,
      quantityQtl: 120,
      grade: 'A',
      validUntil: daysAgo(-2),
      notes: 'Long staple preferred. Weighing at Enumamula yard gate 2.',
      sourceType: 'trader_reported',
      status: 'active',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'tq-3',
      marketYardId: 'yard-vijayawada',
      cropId: 'crop-paddy',
      traderUserId: 'seed-trader-3',
      traderName: 'Venkatesh P. (Sample)',
      businessName: 'Krishna Rice Mills',
      quoteType: 'buying',
      pricePerQtl: 2540,
      quantityQtl: 200,
      grade: 'A',
      validUntil: daysAgo(-4),
      notes: 'Direct mill gate unloading available near Gollapudi.',
      sourceType: 'trader_reported',
      status: 'active',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'tq-4',
      marketYardId: 'yard-nizamabad',
      cropId: 'crop-turmeric',
      traderUserId: 'seed-trader-1',
      traderName: 'Srinivas Rao (Sample)',
      businessName: 'Sri Lakshmi Spice Traders',
      quoteType: 'buying',
      pricePerQtl: 13850,
      quantityQtl: 60,
      grade: 'A',
      validUntil: daysAgo(-5),
      notes: 'Polished finger turmeric, bright curcumin color.',
      sourceType: 'trader_reported',
      status: 'active',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  const dataSources: DataSourceRecord[] = [
    {
      id: 'ds-agmarknet',
      name: 'Agmarknet Daily Mandi Prices (CSV Import)',
      code: 'AGMARKNET',
      type: 'government_published',
      licensingNote: 'Open Government Data India license. Permitted manual CSV import or approved API key.',
      integrationMode: 'csv_import',
      status: 'manual_only',
      lastSyncedAt: nowIso,
      recordCount: marketPrices.filter((p) => p.sourceType === 'government_published').length,
    },
    {
      id: 'ds-official',
      name: 'Approved Market Yard Officials',
      code: 'OFFICIAL_YARD',
      type: 'official_verified',
      licensingNote: 'Submitted by admin-approved market yard officials locked to their assigned yard.',
      integrationMode: 'official_entry',
      status: 'active',
      lastSyncedAt: nowIso,
      recordCount: marketPrices.filter((p) => p.sourceType === 'official_verified').length,
    },
    {
      id: 'ds-trader',
      name: 'Trader Reported Quotes',
      code: 'TRADER_FEED',
      type: 'trader_reported',
      licensingNote: 'Self-reported buying/selling quotes. Never promoted automatically to official prices.',
      integrationMode: 'trader_feed',
      status: 'active',
      lastSyncedAt: nowIso,
      recordCount: traderQuotes.length,
    },
    {
      id: 'ds-sample',
      name: 'AgriIntelligence Demonstration Dataset',
      code: 'DEMO_SEED',
      type: 'demo_sample',
      licensingNote: 'Synthetic historical sample records generated for demonstration and model testing.',
      integrationMode: 'sample_seed',
      status: 'active',
      lastSyncedAt: nowIso,
      recordCount: marketPrices.filter((p) => p.sourceType === 'demo_sample').length,
    },
    {
      id: 'ds-enam',
      name: 'eNAM Portal Connector',
      code: 'ENAM',
      type: 'government_published',
      licensingNote: 'Requires institutional API registration. No unauthorized scraping performed.',
      integrationMode: 'api_connector',
      status: 'planned',
      lastSyncedAt: null,
      recordCount: 0,
    },
  ];

  const notifications: NotificationItem[] = [
    {
      id: 'notif-1',
      targetRole: 'farmer',
      category: 'price_rise',
      title: 'Turmeric prices trending up in Nizamabad',
      message: 'Recent finger turmeric lots are trading above 30-day average with tighter arrivals. Check net profit after transport.',
      readBy: [],
      relatedMarketId: 'yard-nizamabad',
      relatedCropId: 'crop-turmeric',
      createdAt: nowIso,
    },
    {
      id: 'notif-2',
      targetRole: 'farmer',
      category: 'opportunity',
      title: 'Closer market beat distant top price on Paddy',
      message: 'Check the Profit Optimizer before travelling—transport and spoilage often favor nearby Gollapudi or Rajahmundry yards.',
      readBy: [],
      relatedMarketId: 'yard-vijayawada',
      relatedCropId: 'crop-paddy',
      createdAt: nowIso,
    },
    {
      id: 'notif-3',
      targetRole: 'admin',
      category: 'security',
      title: '1 flagged outlier price awaiting review',
      message: 'A Red Chilli sample record at Khammam yard exceeded 70% above the 30-day modal average.',
      readBy: [],
      relatedMarketId: 'yard-khammam',
      relatedCropId: 'crop-chilli',
      createdAt: nowIso,
    },
  ];

  return {
    users: [],
    marketYards,
    crops,
    marketPrices,
    cropArrivals,
    auctionRecords,
    traderQuotes,
    pricePredictions: [],
    notifications,
    officialApplications: [],
    auditLogs: [
      {
        id: 'audit-init',
        actorUserId: 'system',
        actorName: 'System Bootstrap',
        actorRole: 'system',
        action: 'DATABASE_INITIALIZED',
        resourceType: 'Database',
        resourceId: 'agri-intelligence',
        details: 'Initialized 8 market yards, 8 crops, and 35 days of clearly labeled demonstration price history.',
        severity: 'info',
        createdAt: nowIso,
      },
    ],
    dataSources,
    meta: {
      seedVersion: 1,
      adminClaimed: false,
      initializedAt: nowIso,
    },
  };
}

let cachedDb: DatabaseSchema | null = null;

function ensureDirectories(): void {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

export async function initDatabase(): Promise<DatabaseSchema> {
  ensureDirectories();

  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      cachedDb = JSON.parse(raw) as DatabaseSchema;
    } catch {
      cachedDb = buildSeedDatabase();
      saveDatabase(cachedDb);
    }
  } else {
    cachedDb = buildSeedDatabase();
    saveDatabase(cachedDb);
  }

  // Sync optional ADMIN_EMAIL & ADMIN_PASSWORD from environment (never hardcoded)
  const envAdminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const envAdminPassword = process.env.ADMIN_PASSWORD;

  if (envAdminEmail && envAdminPassword && envAdminPassword.length >= 8) {
    const existing = cachedDb.users.find((u) => u.email === envAdminEmail && u.role === 'admin');
    const passwordHash = await bcrypt.hash(envAdminPassword, 10);
    if (!existing) {
      cachedDb.users.push({
        id: `usr_admin_${crypto.randomUUID().slice(0, 8)}`,
        fullName: 'Platform Administrator',
        mobile: '',
        email: envAdminEmail,
        passwordHash,
        role: 'admin',
        approvalStatus: 'approved',
        preferredLanguage: 'en',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    } else {
      existing.passwordHash = passwordHash;
      existing.updatedAt = new Date().toISOString();
    }
    cachedDb.meta.adminClaimed = true;
    saveDatabase(cachedDb);
  }

  return cachedDb;
}

export function getDb(): DatabaseSchema {
  if (!cachedDb) {
    ensureDirectories();
    cachedDb = buildSeedDatabase();
    saveDatabase(cachedDb);
  }
  return cachedDb;
}

export function saveDatabase(db: DatabaseSchema): void {
  ensureDirectories();
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf-8');
  fs.renameSync(tmpFile, DB_FILE);
  cachedDb = db;
}

export function getLatestPricesForCrop(db: DatabaseSchema, cropId: string): Map<string, MarketPrice> {
  const map = new Map<string, MarketPrice>();
  for (const p of db.marketPrices) {
    if (p.cropId !== cropId) continue;
    if (p.verificationStatus === 'rejected' || p.verificationStatus === 'flagged') continue;
    const prev = map.get(p.marketYardId);
    if (!prev || p.date > prev.date || (p.date === prev.date && p.updatedAt > prev.updatedAt)) {
      map.set(p.marketYardId, p);
    }
  }
  return map;
}

export function refreshDataSourceCounts(db: DatabaseSchema): void {
  const counts: Record<string, number> = {
    government_published: db.marketPrices.filter((p) => p.sourceType === 'government_published').length,
    official_verified: db.marketPrices.filter((p) => p.sourceType === 'official_verified').length,
    demo_sample: db.marketPrices.filter((p) => p.sourceType === 'demo_sample').length,
    trader_reported: db.traderQuotes.length,
  };
  for (const ds of db.dataSources) {
    if (ds.code === 'ENAM') continue;
    ds.recordCount = counts[ds.type] ?? 0;
  }
}
