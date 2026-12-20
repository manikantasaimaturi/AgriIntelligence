import { useMemo, useState } from 'react';
import { GeoPoint, MarketYard } from '../types.ts';
import { formatInr } from '../lib/api.ts';

interface MarketMapProps {
  farmerLocation: GeoPoint;
  markets: MarketYard[];
  selectedMarketId?: string;
  onSelectMarket: (market: MarketYard) => void;
  bestMarketId?: string;
  pricesByMarket?: Record<string, number>;
  maxDistanceKm?: number;
}

/**
 * Interactive coordinate-projected SVG geospatial map of Andhra Pradesh & Telangana mandis.
 * Renders real lat/lng placement, distance radius circles, route vectors, and clickable yard markers
 * with zero external tile-server dependencies.
 */
export function MarketMap({
  farmerLocation,
  markets,
  selectedMarketId,
  onSelectMarket,
  bestMarketId,
  pricesByMarket = {},
  maxDistanceKm = 500,
}: MarketMapProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  // Geographic bounding box covering Telangana & Andhra Pradesh
  const bounds = {
    minLat: 15.1,
    maxLat: 20.3,
    minLng: 76.9,
    maxLng: 82.6,
  };

  const width = 760;
  const height = 460;

  const project = useMemo(() => {
    return (pt: GeoPoint) => {
      const x = ((pt.lng - bounds.minLng) / (bounds.maxLng - bounds.minLng)) * (width - 80) + 40;
      const y = height - (((pt.lat - bounds.minLat) / (bounds.maxLat - bounds.minLat)) * (height - 80) + 40);
      return { x, y };
    };
  }, []);

  // Simplified authentic silhouette polygons for Telangana (north-west) and Andhra Pradesh (south-east)
  const tgOutline = [
    { lat: 19.8, lng: 78.3 },
    { lat: 19.4, lng: 79.4 },
    { lat: 18.7, lng: 80.2 },
    { lat: 17.5, lng: 80.9 },
    { lat: 16.9, lng: 80.1 },
    { lat: 16.2, lng: 78.8 },
    { lat: 16.0, lng: 77.4 },
    { lat: 17.2, lng: 77.5 },
    { lat: 18.5, lng: 77.5 },
    { lat: 19.5, lng: 77.8 },
  ];

  const apOutline = [
    { lat: 17.5, lng: 80.9 },
    { lat: 18.3, lng: 82.3 },
    { lat: 17.2, lng: 82.4 },
    { lat: 16.3, lng: 81.2 },
    { lat: 15.3, lng: 80.1 },
    { lat: 15.2, lng: 78.2 },
    { lat: 15.5, lng: 77.1 },
    { lat: 16.0, lng: 77.4 },
    { lat: 16.2, lng: 78.8 },
    { lat: 16.9, lng: 80.1 },
  ];

  const toPath = (pts: GeoPoint[]) =>
    pts
      .map((p, i) => {
        const { x, y } = project(p);
        return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ') + ' Z';

  const farmerPt = project(farmerLocation);

  // Approximate pixels per km horizontally around 17°N
  const pxPerKm = (width - 80) / ((bounds.maxLng - bounds.minLng) * 106);

  const activeMarket = markets.find((m) => m.id === (hoveredId || selectedMarketId));

  return (
    <div className="bg-surface border border-line rounded-lg overflow-hidden">
      <div className="px-5 py-3.5 border-b border-line flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-sm font-semibold text-ink">
            Regional Market Yard Map (Telangana & Andhra Pradesh)
          </h3>
          <p className="text-xs text-ink-muted mt-0.5">
            Projected coordinates · Click any yard pin to inspect prices and road distance
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs text-ink-muted">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-forest-800 inline-block" />
            Your location
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-positive inline-block" />
            Best net return
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-caution inline-block" />
            Market yard
          </span>
        </div>
      </div>

      <div className="relative bg-[#eef2ee]">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto block select-none"
          role="img"
          aria-label="Interactive map of agricultural market yards in Telangana and Andhra Pradesh"
        >
          {/* Subtle lat/lng grid */}
          {[16, 17, 18, 19].map((lat) => {
            const { y } = project({ lat, lng: bounds.minLng });
            return (
              <g key={`lat-${lat}`}>
                <line x1={0} y1={y} x2={width} y2={y} stroke="#d4ddd6" strokeDasharray="3 5" strokeWidth={1} />
                <text x={12} y={y - 4} fontSize={10} fill="#6e7972" className="font-data">
                  {lat}°N
                </text>
              </g>
            );
          })}
          {[78, 79, 80, 81, 82].map((lng) => {
            const { x } = project({ lat: bounds.minLat, lng });
            return (
              <g key={`lng-${lng}`}>
                <line x1={x} y1={0} x2={x} y2={height} stroke="#d4ddd6" strokeDasharray="3 5" strokeWidth={1} />
                <text x={x + 4} y={height - 10} fontSize={10} fill="#6e7972" className="font-data">
                  {lng}°E
                </text>
              </g>
            );
          })}

          {/* State Silhouettes */}
          <path d={toPath(tgOutline)} fill="#f7f6f1" stroke="#b9c8be" strokeWidth={1.5} />
          <path d={toPath(apOutline)} fill="#f3f4ee" stroke="#b9c8be" strokeWidth={1.5} />

          {/* Subtle Region Labels */}
          <text
            x={project({ lat: 18.2, lng: 78.6 }).x}
            y={project({ lat: 18.2, lng: 78.6 }).y}
            fontSize={12}
            fontWeight={600}
            fill="#8b9990"
            textAnchor="middle"
          >
            Telangana
          </text>
          <text
            x={project({ lat: 16.05, lng: 79.45 }).x}
            y={project({ lat: 16.05, lng: 79.45 }).y}
            fontSize={12}
            fontWeight={600}
            fill="#8b9990"
            textAnchor="middle"
          >
            Andhra Pradesh
          </text>

          {/* Distance radius circles from farmer */}
          {[100, 200].map((km) => (
            <circle
              key={`rad-${km}`}
              cx={farmerPt.x}
              cy={farmerPt.y}
              r={km * pxPerKm}
              fill="none"
              stroke="#1b4332"
              strokeOpacity={0.18}
              strokeDasharray="4 4"
            />
          ))}

          {/* Route line to selected / best market */}
          {markets
            .filter((m) => m.id === selectedMarketId || m.id === bestMarketId)
            .map((m) => {
              const p = project(m.location);
              return (
                <line
                  key={`route-${m.id}`}
                  x1={farmerPt.x}
                  y1={farmerPt.y}
                  x2={p.x}
                  y2={p.y}
                  stroke={m.id === bestMarketId ? '#1b6b3e' : '#1b4332'}
                  strokeWidth={m.id === bestMarketId ? 2 : 1.5}
                  strokeDasharray="5 4"
                />
              );
            })}

          {/* Market yard markers */}
          {markets.map((market) => {
            const p = project(market.location);
            const inRange = (market.distanceKm ?? 0) <= maxDistanceKm;
            const isBest = market.id === bestMarketId;
            const isSelected = market.id === selectedMarketId;
            const isHovered = market.id === hoveredId;

            return (
              <g
                key={market.id}
                transform={`translate(${p.x}, ${p.y})`}
                onClick={() => onSelectMarket(market)}
                onMouseEnter={() => setHoveredId(market.id)}
                onMouseLeave={() => setHoveredId(null)}
                className="cursor-pointer"
                opacity={inRange ? 1 : 0.38}
              >
                <circle
                  r={isSelected || isHovered ? 12 : isBest ? 10 : 7.5}
                  fill={isBest ? '#1b6b3e' : isSelected ? '#1b4332' : '#9a5b08'}
                  fillOpacity={0.18}
                />
                <circle
                  r={isBest ? 6 : 5}
                  fill={isBest ? '#1b6b3e' : isSelected ? '#1b4332' : '#9a5b08'}
                  stroke="#ffffff"
                  strokeWidth={2}
                />
                <text
                  x={10}
                  y={4}
                  fontSize={11}
                  fontWeight={isBest || isSelected ? 700 : 500}
                  fill="#16201a"
                >
                  {market.district.split(' ')[0]}
                </text>
              </g>
            );
          })}

          {/* Farmer origin marker */}
          <g transform={`translate(${farmerPt.x}, ${farmerPt.y})`}>
            <circle r={11} fill="#1b4332" fillOpacity={0.22} />
            <circle r={6} fill="#1b4332" stroke="#ffffff" strokeWidth={2.5} />
            <text x={0} y={-14} fontSize={10.5} fontWeight={700} fill="#143325" textAnchor="middle">
              Your Location
            </text>
          </g>
        </svg>

        {/* Bottom Info Strip inside map container */}
        {activeMarket && (
          <div className="bg-surface/95 border-t border-line px-5 py-3 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-ink">
                {activeMarket.name}
                {activeMarket.id === bestMarketId ? ' · Best Net Return' : ''}
              </p>
              <p className="text-xs text-ink-muted">
                {activeMarket.district}, {activeMarket.state} · {activeMarket.operatingHours}
              </p>
            </div>
            <div className="flex items-center gap-6 font-data text-sm">
              {activeMarket.distanceKm !== undefined && (
                <div>
                  <span className="text-xs text-ink-muted block font-body">Road Distance</span>
                  <span className="font-semibold text-ink">{activeMarket.distanceKm} km</span>
                </div>
              )}
              {pricesByMarket[activeMarket.id] !== undefined && (
                <div>
                  <span className="text-xs text-ink-muted block font-body">Modal Price</span>
                  <span className="font-semibold text-forest-800">
                    {formatInr(pricesByMarket[activeMarket.id])}/qtl
                  </span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
