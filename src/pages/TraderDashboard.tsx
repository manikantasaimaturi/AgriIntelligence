import { FormEvent, useEffect, useState } from 'react';
import { Store, Trash2 } from 'lucide-react';
import { DashboardShell, NavItem } from '../components/DashboardShell.tsx';
import { api, formatInr, getErrorMessage } from '../lib/api.ts';
import { useAuth } from '../lib/auth.tsx';
import { Crop, MarketYard, TraderQuote } from '../types.ts';

export function TraderDashboard() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('quotes');
  const [crops, setCrops] = useState<Crop[]>([]);
  const [markets, setMarkets] = useState<MarketYard[]>([]);
  const [myQuotes, setMyQuotes] = useState<TraderQuote[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const defaultValid = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
  const [form, setForm] = useState({
    marketYardId: 'yard-guntur',
    cropId: 'crop-chilli',
    quoteType: 'buying',
    pricePerQtl: '',
    quantityQtl: '',
    grade: 'A',
    validUntil: defaultValid,
    notes: '',
  });

  const loadData = async () => {
    try {
      const [cRes, mRes, qRes] = await Promise.all([
        api.get('/crops'),
        api.get('/markets'),
        api.get('/trader/quotes'),
      ]);
      setCrops(cRes.data.crops || []);
      setMarkets(mRes.data.markets || []);
      setMyQuotes(qRes.data.quotes || []);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await api.post('/trader/quotes', {
        ...form,
        pricePerQtl: Number(form.pricePerQtl),
        quantityQtl: Number(form.quantityQtl),
      });
      setNotice('Quote published and labeled as trader-reported.');
      setForm((prev) => ({ ...prev, pricePerQtl: '', quantityQtl: '', notes: '' }));
      loadData();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.delete(`/trader/quotes/${id}`);
      loadData();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const navItems: NavItem[] = [
    { id: 'quotes', label: 'My Trader Quotes', icon: <Store className="w-4 h-4" /> },
  ];

  return (
    <DashboardShell
      title={user?.businessName || 'Trader Quotes Desk'}
      subtitle="Self-reported buying and selling quotes · Always separated from verified official yard prices"
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={setActiveTab}
    >
      <div className="mb-5 p-3.5 text-xs text-caution bg-[#fdf7ec] border border-[#edd5a8] rounded-md">
        Quotes posted here are publicly labeled as <strong>trader-reported</strong> and never overwrite verified market yard modal prices.
      </div>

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

      <form onSubmit={handleSubmit} className="bg-surface border border-line rounded-lg p-6 space-y-4 mb-6">
        <h2 className="font-display text-base font-bold text-ink">Post New Quote</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium text-ink-muted mb-1">Market Yard</label>
            <select
              value={form.marketYardId}
              onChange={(e) => setForm({ ...form, marketYardId: e.target.value })}
              className="w-full px-3 py-2 text-sm bg-canvas border border-line rounded-md"
            >
              {markets.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-ink-muted mb-1">Crop</label>
            <select
              value={form.cropId}
              onChange={(e) => setForm({ ...form, cropId: e.target.value })}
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
            <label className="block text-xs font-medium text-ink-muted mb-1">Quote Type</label>
            <select
              value={form.quoteType}
              onChange={(e) => setForm({ ...form, quoteType: e.target.value })}
              className="w-full px-3 py-2 text-sm bg-canvas border border-line rounded-md"
            >
              <option value="buying">Buying Offer</option>
              <option value="selling">Selling Offer</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-ink-muted mb-1">Grade</label>
            <select
              value={form.grade}
              onChange={(e) => setForm({ ...form, grade: e.target.value })}
              className="w-full px-3 py-2 text-sm bg-canvas border border-line rounded-md"
            >
              <option value="A">Grade A</option>
              <option value="B">Grade B</option>
              <option value="C">Grade C</option>
            </select>
          </div>
        </div>

        <div className="grid sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-ink-muted mb-1">Price (₹/qtl)</label>
            <input
              type="number"
              required
              min={1}
              value={form.pricePerQtl}
              onChange={(e) => setForm({ ...form, pricePerQtl: e.target.value })}
              className="w-full px-3 py-2 text-sm font-data bg-canvas border border-line rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-ink-muted mb-1">Quantity (qtl)</label>
            <input
              type="number"
              required
              min={1}
              value={form.quantityQtl}
              onChange={(e) => setForm({ ...form, quantityQtl: e.target.value })}
              className="w-full px-3 py-2 text-sm font-data bg-canvas border border-line rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-ink-muted mb-1">Valid Until</label>
            <input
              type="date"
              required
              value={form.validUntil}
              onChange={(e) => setForm({ ...form, validUntil: e.target.value })}
              className="w-full px-3 py-2 text-sm bg-canvas border border-line rounded-md"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <input
            type="text"
            placeholder="Terms / moisture note"
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            className="flex-1 min-w-[220px] px-3 py-2 text-sm bg-canvas border border-line rounded-md"
          />
          <button
            type="submit"
            className="px-5 py-2.5 text-sm font-semibold text-white bg-forest-800 hover:bg-forest-900 rounded-md cursor-pointer"
          >
            Publish Trader Quote
          </button>
        </div>
      </form>

      <div className="bg-surface border border-line rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-surface-muted border-b border-line text-xs text-ink-muted">
              <tr>
                <th className="text-left font-semibold px-5 py-3">Market Yard</th>
                <th className="text-left font-semibold px-4 py-3">Crop</th>
                <th className="text-right font-semibold px-4 py-3">Price</th>
                <th className="text-right font-semibold px-4 py-3">Quantity</th>
                <th className="text-left font-semibold px-4 py-3">Type · Valid</th>
                <th className="text-right font-semibold px-5 py-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {myQuotes.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-ink-muted">
                    You have not posted any quotes yet.
                  </td>
                </tr>
              ) : (
                myQuotes.map((q) => (
                  <tr key={q.id}>
                    <td className="px-5 py-3 font-medium text-ink">
                      {markets.find((m) => m.id === q.marketYardId)?.name || q.marketYardId}
                    </td>
                    <td className="px-4 py-3">{crops.find((c) => c.id === q.cropId)?.name.split(' (')[0]}</td>
                    <td className="px-4 py-3 text-right font-data font-semibold text-forest-900">
                      {formatInr(q.pricePerQtl)}
                    </td>
                    <td className="px-4 py-3 text-right font-data">{q.quantityQtl} qtl</td>
                    <td className="px-4 py-3 text-xs text-ink-muted capitalize">
                      {q.quoteType} · Grade {q.grade} · {q.validUntil}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <button
                        onClick={() => handleDelete(q.id)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-danger hover:underline cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Remove
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </DashboardShell>
  );
}
