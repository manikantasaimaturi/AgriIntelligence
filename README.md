# AgriIntelligence

Location-based agricultural market intelligence, transportation-aware net profit optimization, and experimental crop price forecasting platform for **farmers**, **market yard officials**, **traders**, and **administrators**.

## Key Capabilities

1. **Multi-Role Authentication & RBAC**
   - Public registration for **Farmers**, **Market Yard Officials**, and **Traders**.
   - Market yard officials submit an authorization document (PDF/JPG/PNG, validated ≤ 5 MB) and remain **pending** until verified by an administrator.
   - Approved officials are locked strictly to their assigned market yard—server-side middleware blocks cross-yard writes and logs them to the audit trail.
   - Administrator accounts cannot be created via public signup. Use `ADMIN_EMAIL` / `ADMIN_PASSWORD` environment variables or the one-time first-run setup form on `/login` (locks permanently once claimed).
   - Passwords are hashed with `bcryptjs` and sessions use JWT tokens held in React memory (`Authorization: Bearer`).

2. **Location-Based Market Discovery & Interactive Map**
   - Supports optional browser GPS geolocation with manual State / District / Village fallback across Andhra Pradesh and Telangana.
   - Haversine distance calculation with a `1.22x` road-curvature factor.
   - Interactive coordinate-projected regional map showing distance rings (100 km / 200 km), farmer origin, best-net-return yard, and live modal prices.

3. **Net Profit Optimization Engine (`/farmer?tab=profit`)**
   - Computes:
     - `Gross Revenue = Effective Modal Price (grade adjusted) × Quantity`
     - `Total Expenses = Transport + Loading + Unloading + Commission + Estimated Spoilage + Other`
     - `Net Profit = Gross Revenue − Total Expenses`
     - `Profit per Unit = Net Profit / Quantity`
   - Highlights the highest **net return** yard and flags when a closer yard beats a higher-priced distant yard.

4. **Experimental Price Forecasting (`/farmer?tab=forecast`)**
   - Baseline **Holt double exponential smoothing + day-of-week seasonality + arrival elasticity** model.
   - Outputs 7-day forecast, expanding uncertainty band, real rolling backtest MAE/MAPE, and **Sell Now / Consider Waiting / Sell Partially** guidance weighed against daily spoilage risk.
   - Clearly labels forecasts as experimental estimates—never guaranteed prices—and reports insufficient data when history is `< 7` days.

5. **Data Provenance & Governance**
   - Separates **Government published**, **Official verified**, **Trader reported**, and **Sample data**.
   - Trader-submitted quotes never overwrite official yard modal prices.
   - Admin CSV import supports permitted Agmarknet-style datasets (`marketYardCode,cropId,date,minPrice,maxPrice,modalPrice,arrivalQtyQtl`).

6. **Bilingual Interface**
   - Toggle between **English** and **Telugu (తెలుగు)** inside the landing page hero and dashboard sidebar.

## Architecture

- **Frontend**: React 19, Vite, Tailwind CSS v4, React Router, Recharts, Axios, Lucide React.
- **Backend**: Express.js (`server.ts`), TypeScript, `bcryptjs`, `jsonwebtoken`, `zod`, `multer`, `express-rate-limit`.
- **Persistence**: Atomic JSON document store (`data/agri-intelligence.json`) organizing all 12 domain collections (`users`, `marketYards`, `crops`, `marketPrices`, `cropArrivals`, `auctionRecords`, `traderQuotes`, `pricePredictions`, `notifications`, `officialApplications`, `auditLogs`, `dataSources`). Ready to swap to MongoDB/Mongoose via `MONGODB_URI` for multi-instance production deployments.
- **Weather Integration**: Server-side proxy to Open-Meteo (`api.open-meteo.com`) with honest offline demonstration fallback.

## Environment Variables

See `.env.example`:

- `ADMIN_EMAIL` / `ADMIN_PASSWORD` *(optional)* — Seeds or updates the administrator account at startup.
- `JWT_SECRET` *(optional)* — Persistent JWT signing secret (falls back to ephemeral in-memory random key).
- `APP_URL` *(optional)* — Allowed origin for CORS.
- `MONGODB_URI` *(optional)* — Reference placeholder for external MongoDB deployments.

## Running Locally

```bash
npm install
npm run dev      # Starts Express + Vite middleware on http://localhost:3000
npm run build    # Builds production frontend assets to dist/
npm run lint     # Runs TypeScript type-checking
```
