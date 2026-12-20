export type UserRole = 'farmer' | 'official' | 'trader' | 'admin';

export type ApprovalStatus = 'approved' | 'pending' | 'rejected' | 'suspended';

export type DataSourceType =
  | 'government_published'
  | 'official_verified'
  | 'trader_reported'
  | 'demo_sample';

export type VerificationStatus = 'verified' | 'pending' | 'flagged' | 'rejected';

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface User {
  id: string;
  fullName: string;
  mobile: string;
  email: string;
  passwordHash: string;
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
  updatedAt: string;
}

export interface PublicUser {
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
  createdAt: string;
}

export interface Crop {
  id: string;
  name: string;
  nameTe: string;
  category: 'Spice' | 'Grain' | 'Commercial' | 'Pulse' | 'Vegetable';
  unit: 'quintal';
  perishabilityPerDayPercent: number; // Estimated spoilage/weight loss per day stored or in transit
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
  date: string; // YYYY-MM-DD
  minPrice: number;
  maxPrice: number;
  modalPrice: number;
  unit: 'quintal';
  arrivalQtyQtl: number;
  demandLevel: 'high' | 'moderate' | 'low';
  supplyLevel: 'tight' | 'balanced' | 'surplus';
  sourceType: DataSourceType;
  verificationStatus: VerificationStatus;
  submittedByUserId: string;
  submittedByName: string;
  verifiedByUserId?: string;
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
  submittedByUserId: string;
  createdAt: string;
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
  submittedByUserId: string;
  createdAt: string;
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
  updatedAt: string;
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

export interface NotificationItem {
  id: string;
  userId?: string; // undefined => broadcast to targetRole
  targetRole?: UserRole | 'all';
  category: 'price_rise' | 'price_drop' | 'opportunity' | 'update' | 'approval' | 'security';
  title: string;
  message: string;
  readBy: string[];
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
  documentStoredPath: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewerUserId?: string;
  reviewNotes?: string;
  createdAt: string;
  reviewedAt?: string;
}

export interface AuditLog {
  id: string;
  actorUserId: string;
  actorName: string;
  actorRole: UserRole | 'system';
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
  integrationMode: 'api_connector' | 'csv_import' | 'official_entry' | 'trader_feed' | 'sample_seed';
  status: 'active' | 'manual_only' | 'planned';
  lastSyncedAt: string | null;
  recordCount: number;
}

export interface DatabaseSchema {
  users: User[];
  marketYards: MarketYard[];
  crops: Crop[];
  marketPrices: MarketPrice[];
  cropArrivals: CropArrival[];
  auctionRecords: AuctionRecord[];
  traderQuotes: TraderQuote[];
  pricePredictions: PricePrediction[];
  notifications: NotificationItem[];
  officialApplications: OfficialApplication[];
  auditLogs: AuditLog[];
  dataSources: DataSourceRecord[];
  meta: {
    seedVersion: number;
    adminClaimed: boolean;
    initializedAt: string;
  };
}
