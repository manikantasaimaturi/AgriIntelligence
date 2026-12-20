export type UserRole = 'farmer' | 'official' | 'trader' | 'admin';
export type ApprovalStatus = 'approved' | 'pending' | 'rejected' | 'suspended';
export type DataSourceType =
  | 'government_published'
  | 'official_verified'
  | 'trader_reported'
  | 'demo_sample';

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface UserProfile {
  id: string;
  fullName: string;
  mobile: string;
  email: string;
  role: UserRole;
  approvalStatus: ApprovalStatus;
  state?: string;
  district?: string;
  village?: string;
  location?: GeoPoint;
  selectedCrops?: string[];
  favoriteMarkets?: string[];
  preferredLanguage?: 'en' | 'te';
  assignedMarketYardId?: string;
  designation?: string;
  employeeId?: string;
  businessName?: string;
  licenseNumber?: string;
  createdAt: string;
}

export interface LocationPreset {
  state: 'Andhra Pradesh' | 'Telangana';
  district: string;
  villages: Array<{ name: string; lat: number; lng: number }>;
}

export interface MarketYard {
  id: string;
  name: string;
  code: string;
  state: 'Andhra Pradesh' | 'Telangana';
  district: string;
  mandal: string;
  location: GeoPoint;
  commissionPercent: number;
  loadingCostPerQtl: number;
  unloadingCostPerQtl: number;
  weighmentFeePerQtl: number;
  operatingHours: string;
  facilities: string[];
  primaryCrops: string[];
  active: boolean;
  contactPhone: string;
  distanceKm?: number;
}

export interface Crop {
  id: string;
  name: string;
  nameTe: string;
  category: 'Spice' | 'Grain' | 'Commercial' | 'Pulse' | 'Vegetable';
  unit: 'quintal';
  perishabilityPerDayPercent: number;
  storageHalfLifeDays: number;
  mspInr?: number;
  qualityFactors: {
    gradeA: number;
    gradeB: number;
    gradeC: number;
  };
  defaultTransportRatePerKmQtl: number;
  iconKey: string;
}

export interface MarketPrice {
  id: string;
  marketYardId: string;
  cropId: string;
  date: string;
  minPrice: number;
  maxPrice: number;
  modalPrice: number;
  unit: 'quintal';
  arrivalQtyQtl: number;
  demandLevel: 'high' | 'moderate' | 'low';
  supplyLevel: 'tight' | 'balanced' | 'surplus';
  sourceType: DataSourceType;
  verificationStatus: 'verified' | 'pending' | 'flagged' | 'rejected';
  submittedByUserId: string;
  submittedByName: string;
  auditNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CropArrival {
  id: string;
  marketYardId: string;
  cropId: string;
  date: string;
  quantityQtl: number;
  lotsCount: number;
  sourceType: DataSourceType;
}

export interface AuctionRecord {
  id: string;
  marketYardId: string;
  cropId: string;
  date: string;
  auctionPrice: number;
  quantitySoldQtl: number;
  lotsSold: number;
  grade: 'A' | 'B' | 'C';
}

export interface TraderQuote {
  id: string;
  marketYardId: string;
  cropId: string;
  traderUserId: string;
  traderName: string;
  businessName: string;
  quoteType: 'buying' | 'selling';
  pricePerQtl: number;
  quantityQtl: number;
  grade: 'A' | 'B' | 'C';
  validUntil: string;
  notes?: string;
  sourceType: 'trader_reported';
  status: 'active' | 'withdrawn' | 'flagged';
  createdAt: string;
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

export interface ForecastDay {
  date: string;
  dayLabel: string;
  predictedModal: number;
  lowerBound: number;
  upperBound: number;
  expectedDemand: 'high' | 'moderate' | 'low';
}

export interface PricePrediction {
  id: string;
  marketYardId: string;
  cropId: string;
  generatedAt: string;
  status: 'ready' | 'experimental' | 'insufficient_data';
  modelName: string;
  dataPointsUsed: number;
  currentModal: number | null;
  forecast7d: ForecastDay[];
  trend: 'rising' | 'stable' | 'falling';
  expectedChangePercent: number;
  recommendation: 'sell_now' | 'wait' | 'partial_sell';
  recommendationReason: string;
  recommendationReasonTe: string;
  backtestMae: number | null;
  backtestMape: number | null;
  disclaimer: string;
}

export interface WeatherSummary {
  source: string;
  isLive: boolean;
  location: GeoPoint;
  current: {
    temperatureC: number;
    humidityPercent: number;
    windKmh: number;
    weatherCode: number;
  };
  forecast: Array<{
    date: string;
    tempMaxC: number;
    tempMinC: number;
    rainChancePercent: number;
  }>;
  advisory: string;
}

export interface NotificationItem {
  id: string;
  category: 'price_rise' | 'price_drop' | 'opportunity' | 'update' | 'approval' | 'security';
  title: string;
  message: string;
  isRead: boolean;
  relatedMarketId?: string;
  relatedCropId?: string;
  createdAt: string;
}

export interface OfficialApplication {
  id: string;
  userId: string;
  fullName: string;
  email: string;
  mobile: string;
  marketYardId: string;
  marketYardName: string;
  designation: string;
  employeeId: string;
  documentOriginalName: string;
  documentMimeType: string;
  documentSizeBytes: number;
  status: 'pending' | 'approved' | 'rejected';
  reviewNotes?: string;
  createdAt: string;
  reviewedAt?: string;
}

export interface AuditLog {
  id: string;
  actorName: string;
  actorRole: string;
  action: string;
  resourceType: string;
  resourceId: string;
  marketYardId?: string;
  details: string;
  severity: 'info' | 'warning' | 'critical';
  createdAt: string;
}

export interface DataSourceRecord {
  id: string;
  name: string;
  code: string;
  type: DataSourceType;
  licensingNote: string;
  integrationMode: string;
  status: 'active' | 'manual_only' | 'planned';
  lastSyncedAt: string | null;
  recordCount: number;
}
