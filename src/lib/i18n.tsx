import { createContext, ReactNode, useContext, useState } from 'react';

export type Language = 'en' | 'te';

const translations: Record<string, { en: string; te: string }> = {
  brand: { en: 'AgriIntelligence', te: 'అగ్రిఇంటెలిజెన్స్' },
  navMarkets: { en: 'Markets', te: 'మార్కెట్లు' },
  navProfit: { en: 'Profit Tool', te: 'లాభం లెక్కింపు' },
  navForecasts: { en: 'Forecasts', te: 'అంచనాలు' },
  navDashboard: { en: 'Dashboard', te: 'డాష్‌బోర్డ్' },
  navSignIn: { en: 'Sign In', te: 'లాగిన్' },
  navGetStarted: { en: 'Get Started', te: 'ప్రారంభించండి' },
  signOut: { en: 'Sign Out', te: 'లాగ్ అవుట్' },

  heroTitle: {
    en: 'Sell your harvest where net profit is highest, not just where price looks higher.',
    te: 'అత్యధిక ధర కనిపించే చోట కాదు, రవాణా ఖర్చుల తర్వాత నికర లాభం ఎక్కువగా వచ్చే మార్కెట్‌లో పంట అమ్మండి.',
  },
  heroSub: {
    en: 'AgriIntelligence compares nearby market yards across Andhra Pradesh and Telangana using real distance, transport, commission, spoilage estimates, and experimental 7-day price trends.',
    te: 'ఆంధ్రప్రదేశ్ మరియు తెలంగాణలోని సమీప మార్కెట్ యార్డులను దూరం, రవాణా, కమీషన్, నష్టం అంచనాలు మరియు 7-రోజుల ధర పోకడల ఆధారంగా పోల్చి చూపుతుంది.',
  },
  heroPrimaryCta: { en: 'Open Profit Optimizer', te: 'లాభం లెక్కింపు తెరవండి' },
  heroSecondaryCta: { en: 'Create Account', te: 'ఖాతా తెరవండి' },

  welcomeBack: { en: 'Welcome', te: 'స్వాగతం' },
  farmerDashboard: { en: 'Farmer Dashboard', te: 'రైతు డాష్‌బోర్డ్' },
  officialDashboard: { en: 'Official Yard Console', te: 'మార్కెట్ అధికారి డాష్‌బోర్డ్' },
  traderDashboard: { en: 'Trader Quotes Desk', te: 'వ్యాపారి కోట్స్ డెస్క్' },
  adminDashboard: { en: 'Platform Governance', te: 'అడ్మిన్ నిర్వహణ' },

  overview: { en: 'Overview', te: 'సారాంశం' },
  profitOptimizer: { en: 'Profit Optimizer', te: 'నికర లాభం పోలిక' },
  priceForecasts: { en: 'Price Forecasts', te: 'ధరల అంచనా' },
  nearbyMap: { en: 'Market Map', te: 'మార్కెట్ మ్యాప్' },
  traderQuotes: { en: 'Trader Quotes', te: 'వ్యాపారి ధరలు' },
  alerts: { en: 'Alerts', te: 'నోటిఫికేషన్లు' },

  bestNetMarket: { en: 'Best Net Return Market', te: 'అత్యధిక నికర లాభ మార్కెట్' },
  modalPrice: { en: 'Modal Price', te: 'మోడల్ ధర' },
  minPrice: { en: 'Min Price', te: 'కనిష్ట ధర' },
  maxPrice: { en: 'Max Price', te: 'గరిష్ట ధర' },
  arrivals: { en: 'Arrivals', te: 'రాబడులు' },
  distance: { en: 'Distance', te: 'దూరం' },
  grossRevenue: { en: 'Gross Revenue', te: 'మొత్తం ఆదాయం' },
  totalExpenses: { en: 'Est. Expenses', te: 'అంచనా ఖర్చులు' },
  netProfit: { en: 'Net Profit', te: 'నికర లాభం' },
  profitPerQtl: { en: 'Profit / qtl', te: 'క్వింటాల్‌కు లాభం' },
  recommendation: { en: 'Recommendation', te: 'సిఫార్సు' },

  sellNow: { en: 'Sell Now', te: 'ఇప్పుడే అమ్మండి' },
  wait: { en: 'Consider Waiting', te: 'వేచి ఉండండి' },
  partialSell: { en: 'Sell Partially', te: 'సగం అమ్మండి' },

  selectCrop: { en: 'Crop', te: 'పంట' },
  quantityQtl: { en: 'Quantity (quintals)', te: 'పరిమాణం (క్వింటాళ్లు)' },
  qualityGrade: { en: 'Crop Quality', te: 'పంట నాణ్యత' },
  compareMarkets: { en: 'Calculate Best Market', te: 'ఉత్తమ మార్కెట్ లెక్కించండి' },
  useGps: { en: 'Use My GPS', te: 'నా లొకేషన్ తీసుకోండి' },
  perQuintal: { en: '/ qtl', te: '/ క్విం.' },
};

interface I18nContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  t: (key: string) => string;
}

const I18nContext = createContext<I18nContextValue>({
  lang: 'en',
  setLang: () => undefined,
  t: (key) => key,
});

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Language>('en');

  const t = (key: string): string => {
    const entry = translations[key];
    if (!entry) return key;
    return entry[lang] || entry.en;
  };

  return (
    <I18nContext.Provider value={{ lang, setLang, t }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
