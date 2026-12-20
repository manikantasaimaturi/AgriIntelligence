import { FormEvent, useEffect, useState } from 'react';
import { BarChart3, Gavel, IndianRupee, PackagePlus } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DashboardShell, NavItem } from '../components/DashboardShell.tsx';
import { api, formatInr, getErrorMessage } from '../lib/api.ts';
import { useAuth } from '../lib/auth.tsx';
import { AuctionRecord, Crop, CropArrival, MarketPrice, MarketYard } from '../types.ts';

export function OfficialDashboard() {
  const { user, refreshUser } = useAuth();
  const [activeTab, setActiveTab] = useState('prices');

  const [crops, setCrops] = useState<Crop[]>([]);
  const [marketYard, setMarketYard] = useState<MarketYard | null>(null);
  const [prices, setPrices] = useState<MarketPrice[]>([]);
  const [arrivals, setArrivals] = useState<CropArrival[]>([]);
  const [auctions, setAuctions] = useState<AuctionRecord[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const today = new Date().toISOString().slice(0, 10);

  // Price entry form
  const [priceForm, setPriceForm] = useState({
    cropId: 'crop-chilli',
    date: today,
    minPrice: '',
    modalPrice: '',
    maxPrice: '',
    arrivalQtyQtl: '',
    demandLevel: 'moderate',
    supplyLevel: 'balanced',
    auditNote: '',
  });

  // Arrival form
  const [arrivalForm, setArrivalForm] = useState({
    cropId: 'crop-chilli',
    date: today,
    quantityQtl: '',
    lotsCount: '',
  });

  // Auction form
  const [auctionForm, setAuctionForm] = useState({
    cropId: 'crop-chilli',
    date: today,
    auctionPrice: '',
    quantitySoldQtl: '',
    lotsSold: '',
    grade: 'A',
  });

  const loadDashboard = async () => {
    setError('');
    try {
      const [cRes, dRes] = await Promise.all([api.get('/crops'), api.get('/official/dashboard')]);
      setCrops(cRes.data.crops || []);
      setMarketYard(dRes.data.marketYard || null);
      setPrices(dRes.data.prices || []);
      setArrivals(dRes.data.arrivals || []);
      setAuctions(dRes.data.auctions || []);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  useEffect(() => {
    if (user?.approvalStatus === 'approved') {
      loadDashboard();
    } else {
      api.get('/crops').then((r) => setCrops(r.data.crops || [])).catch(() => undefined);
    }
  }, [user?.approvalStatus]);

  const handlePriceSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      const res = await api.post('/official/prices', {
        cropId: priceForm.cropId,
        date: priceForm.date,
        minPrice: Number(priceForm.minPrice),
        modalPrice: Number(priceForm.modalPrice),
        maxPrice: Number(priceForm.maxPrice),
        arrivalQtyQtl: Number(priceForm.arrivalQtyQtl || 0),
        demandLevel: priceForm.demandLevel,
        supplyLevel: priceForm.supplyLevel,
        auditNote: priceForm.auditNote,
      });
      const flagged = res.data.price?.verificationStatus === 'flagged';
      setNotice(
        flagged
          ? 'Price recorded, but auto-flagged for admin review because it deviates sharply from the recent yard average.'
          : 'Verified official price entry saved and logged to the audit trail.'
      );
      setPriceForm((prev) => ({ ...prev, minPrice: '', modalPrice: '', maxPrice: '', arrivalQtyQtl: '', auditNote: '' }));
      loadDashboard();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const handleArrivalSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await api.post('/official/arrivals', {
        cropId: arrivalForm.cropId,
        date: arrivalForm.date,
        quantityQtl: Number(arrivalForm.quantityQtl),
        lotsCount: Number(arrivalForm.lotsCount),
      });
      setNotice('Crop arrival batch recorded.');
      setArrivalForm((prev) => ({ ...prev, quantityQtl: '', lotsCount: '' }));
      loadDashboard();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const handleAuctionSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await api.post('/official/auctions', {
        cropId: auctionForm.cropId,
        date: auctionForm.date,
        auctionPrice: Number(auctionForm.auctionPrice),
        quantitySoldQtl: Number(auctionForm.quantitySoldQtl),
        lotsSold: Number(auctionForm.lotsSold),
        grade: auctionForm.grade,
      });
      setNotice('Auction clearing record saved.');
      setAuctionForm((prev) => ({ ...prev, auctionPrice: '', quantitySoldQtl: '', lotsSold: '' }));
      loadDashboard();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const navItems: NavItem[] = [
    { id: 'prices', label: 'Daily Price Entry', icon: <IndianRupee className="w-4 h-4" /> },
    { id: 'arrivals', label: 'Crop Arrivals', icon: <PackagePlus className="w-4 h-4" /> },
    { id: 'auctions', label: 'Auction Updates', icon: <Gavel className="w-4 h-4" /> },
    { id: 'analytics', label: 'Yard Analytics', icon: <BarChart3 className="w-4 h-4" /> },
  ];

  // Pending / Rejected Official View
  if (user?.approvalStatus !== 'approved') {
    return (
      <DashboardShell
        title="Official Yard Console"
        subtitle="Account verification required before official data entry unlocks"
        navItems={navItems}
        activeTab={activeTab}
        onTabChange={setActiveTab}
      >
        <div className="max-w-xl bg-surface border border-line rounded-xl p-8">
          <p className="text-xs font-semibold text-caution">
            Status: {user?.approvalStatus === 'rejected' ? 'Rejected' : 'Pending Administrator Approval'}
          </p>
          <h2 className="font-display text-xl font-bold text-ink mt-2">
            {user?.approvalStatus === 'rejected'
              ? 'Your official verification request was rejected'
              : 'Your authorization document is awaiting verification'}
          </h2>
          <p className="text-sm text-ink-muted mt-2 leading-relaxed">
            An administrator must inspect your uploaded authorization letter and confirm your assigned market yard before daily price, arrival, and auction tools unlock.
          </p>
          <div className="mt-5 pt-4 border-t border-line text-xs text-ink-muted space-y-1">
            <p>Applicant: {user?.fullName}</p>
            <p>Designation: {user?.designation || '—'}</p>
            <p>Employee ID: {user?.employeeId || '—'}</p>
          </div>
          <button
            onClick={refreshUser}
            className="mt-6 px-4 py-2 text-sm font-semibold text-white bg-forest-800 hover:bg-forest-900 rounded-md cursor-pointer"
          >
            Check Approval Status
          </button>
        </div>
      </DashboardShell>
    );
  }

  const arrivalChart = arrivals
    .slice(0, 10)
    .reverse()
    .map((a) => ({ date: a.date.slice(5), qty: a.quantityQtl }));

  return (
    <DashboardShell
      title={marketYard ? marketYard.name : 'Official Yard Console'}
      subtitle={`Locked to assigned yard ${marketYard?.code || ''} · ${marketYard?.district || ''}, ${marketYard?.state || ''}`}
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={setActiveTab}
    >
      {error && (
        <div className="mb-5 p-3.5 text-sm text-danger bg-[#fdf2f2] border border-[#f2c6c6] rounded-md">
          {error}
        </div>
      )}
      {notice && (
        <div className="mb-5 p-3.5 text-sm text-positive bg-forest-50 border border-[#b7dcc6] rounded-md">
          {notice}
        </div>
      )}

      {activeTab === 'prices' && (
        <div className="space-y-6">
          <form onSubmit={handlePriceSubmit} className="bg-surface border border-line rounded-lg p-6 space-y-4">
            <h2 className="font-display text-base font-bold text-ink">Submit Daily Market Price</h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-medium text-ink-muted mb-1">Crop</label>
                <select
                  value={priceForm.cropId}
                  onChange={(e) => setPriceForm({ ...priceForm, cropId: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-canvas border border-line rounded-md"
                >
                  {crops.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-ink-muted mb-1">Date</label>
                <input
                  type="date"
                  required
                  value={priceForm.date}
                  onChange={(e) => setPriceForm({ ...priceForm, date: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-canvas border border-line rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-ink-muted mb-1">Demand</label>
                <select
                  value={priceForm.demandLevel}
                  onChange={(e) => setPriceForm({ ...priceForm, demandLevel: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-canvas border border-line rounded-md"
                >
                  <option value="high">High</option>
                  <option value="moderate">Moderate</option>
                  <option value="low">Low</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-ink-muted mb-1">Supply</label>
                <select
                  value={priceForm.supplyLevel}
                  onChange={(e) => setPriceForm({ ...priceForm, supplyLevel: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-canvas border border-line rounded-md"
                >
                  <option value="tight">Tight</option>
                  <option value="balanced">Balanced</option>
                  <option value="surplus">Surplus</option>
                </select>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-medium text-ink-muted mb-1">Min Price (₹/qtl)</label>
                <input
                  type="number"
                  required
                  min={1}
                  value={priceForm.minPrice}
                  onChange={(e) => setPriceForm({ ...priceForm, minPrice: e.target.value })}
                  className="w-full px-3 py-2 text-sm font-data bg-canvas border border-line rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-ink-muted mb-1">Modal Price (₹/qtl)</label>
                <input
                  type="number"
                  required
                  min={1}
                  value={priceForm.modalPrice}
                  onChange={(e) => setPriceForm({ ...priceForm, modalPrice: e.target.value })}
                  className="w-full px-3 py-2 text-sm font-data bg-canvas border border-line rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-ink-muted mb-1">Max Price (₹/qtl)</label>
                <input
                  type="number"
                  required
                  min={1}
                  value={priceForm.maxPrice}
                  onChange={(e) => setPriceForm({ ...priceForm, maxPrice: e.target.value })}
                  className="w-full px-3 py-2 text-sm font-data bg-canvas border border-line rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-ink-muted mb-1">Arrivals (qtl)</label>
                <input
                  type="number"
                  min={0}
                  value={priceForm.arrivalQtyQtl}
                  onChange={(e) => setPriceForm({ ...priceForm, arrivalQtyQtl: e.target.value })}
                  className="w-full px-3 py-2 text-sm font-data bg-canvas border border-line rounded-md"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
              <input
                type="text"
                placeholder="Optional note (e.g., high moisture lots discounted)"
                value={priceForm.auditNote}
                onChange={(e) => setPriceForm({ ...priceForm, auditNote: e.target.value })}
                className="flex-1 min-w-[240px] px-3 py-2 text-sm bg-canvas border border-line rounded-md"
              />
              <button
                type="submit"
                className="px-5 py-2.5 text-sm font-semibold text-white bg-forest-800 hover:bg-forest-900 rounded-md cursor-pointer"
              >
                Publish Verified Price
              </button>
            </div>
          </form>

          <div className="bg-surface border border-line rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-line">
              <h3 className="font-display text-sm font-semibold text-ink">
                Recent Price Entries for {marketYard?.name}
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-surface-muted border-b border-line text-xs text-ink-muted">
                  <tr>
                    <th className="text-left font-semibold px-5 py-3">Date</th>
                    <th className="text-left font-semibold px-4 py-3">Crop</th>
                    <th className="text-right font-semibold px-4 py-3">Min / Modal / Max</th>
                    <th className="text-right font-semibold px-4 py-3">Arrivals</th>
                    <th className="text-left font-semibold px-5 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {prices.slice(0, 15).map((p) => (
                    <tr key={p.id}>
                      <td className="px-5 py-3 font-data text-xs text-ink-muted">{p.date}</td>
                      <td className="px-4 py-3 font-medium text-ink">
                        {crops.find((c) => c.id === p.cropId)?.name.split(' (')[0] || p.cropId}
                      </td>
                      <td className="px-4 py-3 text-right font-data text-ink">
                        {formatInr(p.minPrice)} / <strong>{formatInr(p.modalPrice)}</strong> / {formatInr(p.maxPrice)}
                      </td>
                      <td className="px-4 py-3 text-right font-data text-ink-muted">{p.arrivalQtyQtl} qtl</td>
                      <td className="px-5 py-3 text-xs capitalize">
                        <span
                          className={
                            p.verificationStatus === 'flagged'
                              ? 'text-danger font-semibold'
                              : 'text-positive font-medium'
                          }
                        >
                          {p.verificationStatus}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'arrivals' && (
        <div className="space-y-6">
          <form onSubmit={handleArrivalSubmit} className="bg-surface border border-line rounded-lg p-6 grid sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end">
            <div>
              <label className="block text-xs font-medium text-ink-muted mb-1">Crop</label>
              <select
                value={arrivalForm.cropId}
                onChange={(e) => setArrivalForm({ ...arrivalForm, cropId: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-canvas border border-line rounded-md"
              >
                {crops.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name.split(' (')[0]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-muted mb-1">Date</label>
              <input
                type="date"
                required
                value={arrivalForm.date}
                onChange={(e) => setArrivalForm({ ...arrivalForm, date: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-canvas border border-line rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-muted mb-1">Quantity (qtl)</label>
              <input
                type="number"
                required
                min={1}
                value={arrivalForm.quantityQtl}
                onChange={(e) => setArrivalForm({ ...arrivalForm, quantityQtl: e.target.value })}
                className="w-full px-3 py-2 text-sm font-data bg-canvas border border-line rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-muted mb-1">Lots Count</label>
              <input
                type="number"
                required
                min={1}
                value={arrivalForm.lotsCount}
                onChange={(e) => setArrivalForm({ ...arrivalForm, lotsCount: e.target.value })}
                className="w-full px-3 py-2 text-sm font-data bg-canvas border border-line rounded-md"
              />
            </div>
            <button
              type="submit"
              className="py-2.5 text-sm font-semibold text-white bg-forest-800 hover:bg-forest-900 rounded-md cursor-pointer"
            >
              Log Arrival
            </button>
          </form>

          <div className="bg-surface border border-line rounded-lg overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-surface-muted border-b border-line text-xs text-ink-muted">
                <tr>
                  <th className="text-left font-semibold px-5 py-3">Date</th>
                  <th className="text-left font-semibold px-4 py-3">Crop</th>
                  <th className="text-right font-semibold px-4 py-3">Quantity</th>
                  <th className="text-right font-semibold px-5 py-3">Lots</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {arrivals.slice(0, 15).map((a) => (
                  <tr key={a.id}>
                    <td className="px-5 py-3 font-data text-xs">{a.date}</td>
                    <td className="px-4 py-3">{crops.find((c) => c.id === a.cropId)?.name.split(' (')[0]}</td>
                    <td className="px-4 py-3 text-right font-data">{a.quantityQtl.toLocaleString('en-IN')} qtl</td>
                    <td className="px-5 py-3 text-right font-data text-ink-muted">{a.lotsCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'auctions' && (
        <div className="space-y-6">
          <form onSubmit={handleAuctionSubmit} className="bg-surface border border-line rounded-lg p-6 grid sm:grid-cols-2 lg:grid-cols-6 gap-4 items-end">
            <div>
              <label className="block text-xs font-medium text-ink-muted mb-1">Crop</label>
              <select
                value={auctionForm.cropId}
                onChange={(e) => setAuctionForm({ ...auctionForm, cropId: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-canvas border border-line rounded-md"
              >
                {crops.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name.split(' (')[0]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-muted mb-1">Date</label>
              <input
                type="date"
                required
                value={auctionForm.date}
                onChange={(e) => setAuctionForm({ ...auctionForm, date: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-canvas border border-line rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-muted mb-1">Price (₹/qtl)</label>
              <input
                type="number"
                required
                min={1}
                value={auctionForm.auctionPrice}
                onChange={(e) => setAuctionForm({ ...auctionForm, auctionPrice: e.target.value })}
                className="w-full px-3 py-2 text-sm font-data bg-canvas border border-line rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-muted mb-1">Sold (qtl)</label>
              <input
                type="number"
                required
                min={1}
                value={auctionForm.quantitySoldQtl}
                onChange={(e) => setAuctionForm({ ...auctionForm, quantitySoldQtl: e.target.value })}
                className="w-full px-3 py-2 text-sm font-data bg-canvas border border-line rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-muted mb-1">Lots / Grade</label>
              <div className="flex gap-1.5">
                <input
                  type="number"
                  required
                  min={1}
                  placeholder="Lots"
                  value={auctionForm.lotsSold}
                  onChange={(e) => setAuctionForm({ ...auctionForm, lotsSold: e.target.value })}
                  className="w-full px-2 py-2 text-sm font-data bg-canvas border border-line rounded-md"
                />
                <select
                  value={auctionForm.grade}
                  onChange={(e) => setAuctionForm({ ...auctionForm, grade: e.target.value })}
                  className="px-2 py-2 text-xs bg-canvas border border-line rounded-md"
                >
                  <option value="A">A</option>
                  <option value="B">B</option>
                  <option value="C">C</option>
                </select>
              </div>
            </div>
            <button
              type="submit"
              className="py-2.5 text-sm font-semibold text-white bg-forest-800 hover:bg-forest-900 rounded-md cursor-pointer"
            >
              Log Auction
            </button>
          </form>

          <div className="bg-surface border border-line rounded-lg overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-surface-muted border-b border-line text-xs text-ink-muted">
                <tr>
                  <th className="text-left font-semibold px-5 py-3">Date</th>
                  <th className="text-left font-semibold px-4 py-3">Crop</th>
                  <th className="text-right font-semibold px-4 py-3">Auction Price</th>
                  <th className="text-right font-semibold px-4 py-3">Sold</th>
                  <th className="text-left font-semibold px-5 py-3">Grade / Lots</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {auctions.slice(0, 15).map((a) => (
                  <tr key={a.id}>
                    <td className="px-5 py-3 font-data text-xs">{a.date}</td>
                    <td className="px-4 py-3">{crops.find((c) => c.id === a.cropId)?.name.split(' (')[0]}</td>
                    <td className="px-4 py-3 text-right font-data font-semibold">{formatInr(a.auctionPrice)}</td>
                    <td className="px-4 py-3 text-right font-data">{a.quantitySoldQtl} qtl</td>
                    <td className="px-5 py-3 text-xs text-ink-muted">Grade {a.grade} · {a.lotsSold} lots</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'analytics' && (
        <div className="bg-surface border border-line rounded-lg p-6">
          <h2 className="font-display text-sm font-bold text-ink mb-4">
            Recent Arrival Volume (quintals) — {marketYard?.name}
          </h2>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={arrivalChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2dfd5" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#515d56' }} />
                <YAxis tick={{ fontSize: 11, fill: '#515d56' }} />
                <Tooltip contentStyle={{ borderRadius: 6, border: '1px solid #e2dfd5', fontSize: 12 }} />
                <Bar dataKey="qty" name="Arrival (qtl)" fill="#1b4332" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
