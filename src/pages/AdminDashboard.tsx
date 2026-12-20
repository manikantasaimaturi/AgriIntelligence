import { FormEvent, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  ClipboardCheck,
  Database,
  LayoutDashboard,
  ScrollText,
  Sprout,
  Upload,
  Users,
} from 'lucide-react';
import { DashboardShell, NavItem } from '../components/DashboardShell.tsx';
import { api, formatInr, getAuthToken, getErrorMessage } from '../lib/api.ts';
import {
  AuditLog,
  Crop,
  DataSourceRecord,
  MarketPrice,
  MarketYard,
  OfficialApplication,
  UserProfile,
} from '../types.ts';

export function AdminDashboard() {
  const [activeTab, setActiveTab] = useState('overview');

  const [stats, setStats] = useState<Record<string, number>>({});
  const [dataSources, setDataSources] = useState<DataSourceRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [applications, setApplications] = useState<OfficialApplication[]>([]);
  const [markets, setMarkets] = useState<MarketYard[]>([]);
  const [crops, setCrops] = useState<Crop[]>([]);
  const [prices, setPrices] = useState<MarketPrice[]>([]);

  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Add market yard form
  const [yardForm, setYardForm] = useState({
    name: '',
    code: '',
    state: 'Andhra Pradesh',
    district: '',
    lat: '16.5',
    lng: '80.6',
    commissionPercent: '1.5',
  });

  // Add crop form
  const [cropForm, setCropForm] = useState({
    name: '',
    nameTe: '',
    category: 'Grain',
    perishabilityPerDayPercent: '0.2',
    storageHalfLifeDays: '120',
    mspInr: '',
  });

  const [csvFile, setCsvFile] = useState<File | null>(null);

  const loadAll = async () => {
    try {
      const [ov, usr, apps, mkt, crp, prc, logs] = await Promise.all([
        api.get('/admin/overview'),
        api.get('/admin/users'),
        api.get('/admin/official-applications'),
        api.get('/markets'),
        api.get('/crops'),
        api.get('/prices', { params: { includeFlagged: 'true', limit: 60 } }),
        api.get('/admin/audit-logs'),
      ]);
      setStats(ov.data.stats || {});
      setDataSources(ov.data.dataSources || []);
      setUsers(usr.data.users || []);
      setApplications(apps.data.applications || []);
      setMarkets(mkt.data.markets || []);
      setCrops(crp.data.crops || []);
      setPrices(prc.data.prices || []);
      setAuditLogs(logs.data.logs || []);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const reviewApplication = async (id: string, decision: 'approved' | 'rejected') => {
    setError('');
    setNotice('');
    try {
      await api.post(`/admin/official-applications/${id}/review`, {
        decision,
        reviewNotes: decision === 'approved' ? 'Verified authorization document.' : 'Insufficient authorization proof.',
      });
      setNotice(`Application ${decision}.`);
      loadAll();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const viewDocument = async (appId: string, filename: string) => {
    try {
      const token = getAuthToken();
      const res = await fetch(`/api/admin/official-applications/${appId}/document`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('Unable to load document');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const verifyPrice = async (id: string, status: 'verified' | 'flagged' | 'rejected') => {
    setError('');
    setNotice('');
    try {
      await api.patch(`/admin/prices/${id}/verify`, { status });
      setNotice(`Price record updated to ${status}.`);
      loadAll();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const updateUserStatus = async (id: string, approvalStatus: string) => {
    setError('');
    try {
      await api.patch(`/admin/users/${id}/status`, { approvalStatus });
      loadAll();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const handleAddMarket = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await api.post('/admin/markets', {
        ...yardForm,
        lat: Number(yardForm.lat),
        lng: Number(yardForm.lng),
        commissionPercent: Number(yardForm.commissionPercent),
      });
      setNotice('New market yard registered.');
      setYardForm({ name: '', code: '', state: 'Andhra Pradesh', district: '', lat: '16.5', lng: '80.6', commissionPercent: '1.5' });
      loadAll();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const handleAddCrop = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await api.post('/admin/crops', {
        ...cropForm,
        perishabilityPerDayPercent: Number(cropForm.perishabilityPerDayPercent),
        storageHalfLifeDays: Number(cropForm.storageHalfLifeDays),
        mspInr: cropForm.mspInr ? Number(cropForm.mspInr) : undefined,
      });
      setNotice('New crop added to catalog.');
      setCropForm({ name: '', nameTe: '', category: 'Grain', perishabilityPerDayPercent: '0.2', storageHalfLifeDays: '120', mspInr: '' });
      loadAll();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const handleCsvImport = async (e: FormEvent) => {
    e.preventDefault();
    if (!csvFile) return;
    setError('');
    setNotice('');
    try {
      const formData = new FormData();
      formData.append('file', csvFile);
      const res = await api.post('/admin/import-csv', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setNotice(`Imported ${res.data.imported} records (${res.data.skipped?.length || 0} skipped).`);
      setCsvFile(null);
      loadAll();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const navItems: NavItem[] = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
    {
      id: 'officials',
      label: 'Official Verification',
      icon: <ClipboardCheck className="w-4 h-4" />,
      badge: stats.pendingApplications || 0,
    },
    {
      id: 'prices',
      label: 'Price Moderation',
      icon: <AlertTriangle className="w-4 h-4" />,
      badge: stats.flaggedRecords || 0,
    },
    { id: 'users', label: 'Users', icon: <Users className="w-4 h-4" /> },
    { id: 'markets', label: 'Market Yards', icon: <Building2 className="w-4 h-4" /> },
    { id: 'crops', label: 'Crops', icon: <Sprout className="w-4 h-4" /> },
    { id: 'sources', label: 'Data Sources & CSV', icon: <Database className="w-4 h-4" /> },
    { id: 'audit', label: 'Audit Logs', icon: <ScrollText className="w-4 h-4" /> },
  ];

  const flaggedPrices = prices.filter((p) => p.verificationStatus === 'flagged');

  return (
    <DashboardShell
      title="Platform Governance"
      subtitle="Administer market yards, official verification, flagged submissions, CSV feeds, and audit history"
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

      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 bg-surface border border-line rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-line">
            {[
              { label: 'Registered Farmers', val: stats.totalFarmers ?? 0 },
              { label: 'Market Officials', val: stats.totalOfficials ?? 0 },
              { label: 'Active Traders', val: stats.totalTraders ?? 0 },
              { label: 'Market Yards', val: stats.totalMarkets ?? 0 },
            ].map((k) => (
              <div key={k.label} className="p-5">
                <p className="text-xs text-ink-muted">{k.label}</p>
                <p className="font-data text-3xl font-bold text-forest-900 mt-1">{k.val}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-surface border border-line rounded-lg p-5">
              <p className="text-xs text-ink-muted">Pending Official Applications</p>
              <p className="font-data text-2xl font-bold text-caution mt-1">
                {stats.pendingApplications ?? 0}
              </p>
            </div>
            <div className="bg-surface border border-line rounded-lg p-5">
              <p className="text-xs text-ink-muted">Total Price Submissions</p>
              <p className="font-data text-2xl font-bold text-ink mt-1">
                {(stats.totalPriceRecords ?? 0).toLocaleString('en-IN')}
              </p>
            </div>
            <div className="bg-surface border border-line rounded-lg p-5">
              <p className="text-xs text-ink-muted">Flagged Price Outliers</p>
              <p className="font-data text-2xl font-bold text-danger mt-1">
                {stats.flaggedRecords ?? 0}
              </p>
            </div>
          </div>

          <div className="bg-surface border border-line rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-line">
              <h2 className="font-display text-sm font-bold text-ink">Recent Audit Events</h2>
            </div>
            <div className="divide-y divide-line">
              {auditLogs.slice(0, 8).map((log) => (
                <div key={log.id} className="px-5 py-3 flex items-start justify-between gap-4 text-xs">
                  <div>
                    <p className="font-semibold text-ink">
                      {log.action} · <span className="font-normal text-ink-muted">{log.actorName} ({log.actorRole})</span>
                    </p>
                    <p className="text-ink-muted mt-0.5">{log.details}</p>
                  </div>
                  <span className="font-data text-ink-subtle whitespace-nowrap">
                    {log.createdAt.slice(0, 16).replace('T', ' ')}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'officials' && (
        <div className="bg-surface border border-line rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-surface-muted border-b border-line text-xs text-ink-muted">
                <tr>
                  <th className="text-left font-semibold px-5 py-3">Applicant</th>
                  <th className="text-left font-semibold px-4 py-3">Market Yard</th>
                  <th className="text-left font-semibold px-4 py-3">ID / Document</th>
                  <th className="text-left font-semibold px-4 py-3">Status</th>
                  <th className="text-right font-semibold px-5 py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {applications.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-8 text-center text-ink-muted">
                      No official applications submitted yet.
                    </td>
                  </tr>
                ) : (
                  applications.map((app) => (
                    <tr key={app.id}>
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-ink">{app.fullName}</p>
                        <p className="text-xs text-ink-muted">{app.email} · {app.designation}</p>
                      </td>
                      <td className="px-4 py-3.5 text-ink">{app.marketYardName}</td>
                      <td className="px-4 py-3.5 text-xs">
                        <p className="font-data text-ink">{app.employeeId}</p>
                        <button
                          onClick={() => viewDocument(app.id, app.documentOriginalName)}
                          className="text-forest-800 underline cursor-pointer mt-0.5"
                        >
                          Download {app.documentOriginalName}
                        </button>
                      </td>
                      <td className="px-4 py-3.5 text-xs capitalize font-semibold">{app.status}</td>
                      <td className="px-5 py-3.5 text-right space-x-2 whitespace-nowrap">
                        {app.status === 'pending' && (
                          <>
                            <button
                              onClick={() => reviewApplication(app.id, 'approved')}
                              className="px-3 py-1.5 text-xs font-semibold text-white bg-positive rounded cursor-pointer"
                            >
                              Approve
                            </button>
                            <button
                              onClick={() => reviewApplication(app.id, 'rejected')}
                              className="px-3 py-1.5 text-xs font-semibold text-danger border border-line rounded cursor-pointer"
                            >
                              Reject
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'prices' && (
        <div className="bg-surface border border-line rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-line">
            <h2 className="font-display text-sm font-bold text-ink">
              Flagged & Recent Price Submissions ({flaggedPrices.length} flagged)
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-surface-muted border-b border-line text-xs text-ink-muted">
                <tr>
                  <th className="text-left font-semibold px-5 py-3">Date · Market</th>
                  <th className="text-left font-semibold px-4 py-3">Crop</th>
                  <th className="text-right font-semibold px-4 py-3">Modal Price</th>
                  <th className="text-left font-semibold px-4 py-3">Status / Note</th>
                  <th className="text-right font-semibold px-5 py-3">Review</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {[...flaggedPrices, ...prices.filter((p) => p.verificationStatus !== 'flagged').slice(0, 15)].map(
                  (p) => (
                    <tr key={p.id} className={p.verificationStatus === 'flagged' ? 'bg-[#fdf2f2]/60' : ''}>
                      <td className="px-5 py-3">
                        <p className="font-medium text-ink">
                          {markets.find((m) => m.id === p.marketYardId)?.name || p.marketYardId}
                        </p>
                        <p className="text-xs font-data text-ink-muted">{p.date}</p>
                      </td>
                      <td className="px-4 py-3">{crops.find((c) => c.id === p.cropId)?.name.split(' (')[0]}</td>
                      <td className="px-4 py-3 text-right font-data font-semibold">
                        {formatInr(p.modalPrice)}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <span
                          className={`font-semibold capitalize ${
                            p.verificationStatus === 'flagged'
                              ? 'text-danger'
                              : p.verificationStatus === 'verified'
                              ? 'text-positive'
                              : 'text-ink-muted'
                          }`}
                        >
                          {p.verificationStatus}
                        </span>
                        {p.auditNote && <p className="text-ink-muted mt-0.5 max-w-xs">{p.auditNote}</p>}
                      </td>
                      <td className="px-5 py-3 text-right space-x-2 whitespace-nowrap">
                        <button
                          onClick={() => verifyPrice(p.id, 'verified')}
                          className="text-xs font-semibold text-positive hover:underline cursor-pointer"
                        >
                          Approve
                        </button>
                        <button
                          onClick={() => verifyPrice(p.id, 'rejected')}
                          className="text-xs font-semibold text-danger hover:underline cursor-pointer"
                        >
                          Reject
                        </button>
                      </td>
                    </tr>
                  )
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'users' && (
        <div className="bg-surface border border-line rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-surface-muted border-b border-line text-xs text-ink-muted">
                <tr>
                  <th className="text-left font-semibold px-5 py-3">User</th>
                  <th className="text-left font-semibold px-4 py-3">Role</th>
                  <th className="text-left font-semibold px-4 py-3">Status</th>
                  <th className="text-right font-semibold px-5 py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-5 py-3">
                      <p className="font-semibold text-ink">{u.fullName}</p>
                      <p className="text-xs text-ink-muted">{u.email}</p>
                    </td>
                    <td className="px-4 py-3 capitalize text-ink">{u.role}</td>
                    <td className="px-4 py-3 capitalize text-xs font-semibold">{u.approvalStatus}</td>
                    <td className="px-5 py-3 text-right space-x-2">
                      {u.role !== 'admin' && (
                        <>
                          {u.approvalStatus !== 'approved' && (
                            <button
                              onClick={() => updateUserStatus(u.id, 'approved')}
                              className="text-xs font-semibold text-positive hover:underline cursor-pointer"
                            >
                              Approve
                            </button>
                          )}
                          {u.approvalStatus !== 'suspended' && (
                            <button
                              onClick={() => updateUserStatus(u.id, 'suspended')}
                              className="text-xs font-semibold text-danger hover:underline cursor-pointer"
                            >
                              Suspend
                            </button>
                          )}
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'markets' && (
        <div className="space-y-6">
          <form onSubmit={handleAddMarket} className="bg-surface border border-line rounded-lg p-6 grid sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
            <input required placeholder="Market Name" value={yardForm.name} onChange={(e) => setYardForm({ ...yardForm, name: e.target.value })} className="px-3 py-2 text-sm bg-canvas border border-line rounded-md" />
            <input required placeholder="Code (e.g. AP-ONG-05)" value={yardForm.code} onChange={(e) => setYardForm({ ...yardForm, code: e.target.value })} className="px-3 py-2 text-sm bg-canvas border border-line rounded-md" />
            <select value={yardForm.state} onChange={(e) => setYardForm({ ...yardForm, state: e.target.value })} className="px-3 py-2 text-sm bg-canvas border border-line rounded-md">
              <option value="Andhra Pradesh">Andhra Pradesh</option>
              <option value="Telangana">Telangana</option>
            </select>
            <input required placeholder="District" value={yardForm.district} onChange={(e) => setYardForm({ ...yardForm, district: e.target.value })} className="px-3 py-2 text-sm bg-canvas border border-line rounded-md" />
            <input placeholder="Latitude" value={yardForm.lat} onChange={(e) => setYardForm({ ...yardForm, lat: e.target.value })} className="px-3 py-2 text-sm font-data bg-canvas border border-line rounded-md" />
            <input placeholder="Longitude" value={yardForm.lng} onChange={(e) => setYardForm({ ...yardForm, lng: e.target.value })} className="px-3 py-2 text-sm font-data bg-canvas border border-line rounded-md" />
            <input placeholder="Commission %" value={yardForm.commissionPercent} onChange={(e) => setYardForm({ ...yardForm, commissionPercent: e.target.value })} className="px-3 py-2 text-sm font-data bg-canvas border border-line rounded-md" />
            <button type="submit" className="py-2.5 text-sm font-semibold text-white bg-forest-800 hover:bg-forest-900 rounded-md cursor-pointer">
              Add Market Yard
            </button>
          </form>

          <div className="bg-surface border border-line rounded-lg overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-surface-muted border-b border-line text-xs text-ink-muted">
                <tr>
                  <th className="text-left font-semibold px-5 py-3">Market Yard</th>
                  <th className="text-left font-semibold px-4 py-3">Code</th>
                  <th className="text-left font-semibold px-4 py-3">Location</th>
                  <th className="text-right font-semibold px-5 py-3">Commission</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {markets.map((m) => (
                  <tr key={m.id}>
                    <td className="px-5 py-3 font-medium text-ink">{m.name}</td>
                    <td className="px-4 py-3 font-data text-xs">{m.code}</td>
                    <td className="px-4 py-3 text-ink-muted">{m.district}, {m.state}</td>
                    <td className="px-5 py-3 text-right font-data">{m.commissionPercent}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'crops' && (
        <div className="space-y-6">
          <form onSubmit={handleAddCrop} className="bg-surface border border-line rounded-lg p-6 grid sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end">
            <input required placeholder="Crop Name (English)" value={cropForm.name} onChange={(e) => setCropForm({ ...cropForm, name: e.target.value })} className="px-3 py-2 text-sm bg-canvas border border-line rounded-md" />
            <input placeholder="Crop Name (Telugu)" value={cropForm.nameTe} onChange={(e) => setCropForm({ ...cropForm, nameTe: e.target.value })} className="px-3 py-2 text-sm bg-canvas border border-line rounded-md" />
            <select value={cropForm.category} onChange={(e) => setCropForm({ ...cropForm, category: e.target.value })} className="px-3 py-2 text-sm bg-canvas border border-line rounded-md">
              <option value="Grain">Grain</option>
              <option value="Spice">Spice</option>
              <option value="Commercial">Commercial</option>
              <option value="Pulse">Pulse</option>
              <option value="Vegetable">Vegetable</option>
            </select>
            <input placeholder="MSP (₹/qtl optional)" value={cropForm.mspInr} onChange={(e) => setCropForm({ ...cropForm, mspInr: e.target.value })} className="px-3 py-2 text-sm font-data bg-canvas border border-line rounded-md" />
            <button type="submit" className="py-2.5 text-sm font-semibold text-white bg-forest-800 hover:bg-forest-900 rounded-md cursor-pointer">
              Add Crop
            </button>
          </form>

          <div className="bg-surface border border-line rounded-lg overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-surface-muted border-b border-line text-xs text-ink-muted">
                <tr>
                  <th className="text-left font-semibold px-5 py-3">Crop</th>
                  <th className="text-left font-semibold px-4 py-3">Category</th>
                  <th className="text-right font-semibold px-4 py-3">Daily Spoilage Est.</th>
                  <th className="text-right font-semibold px-5 py-3">MSP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {crops.map((c) => (
                  <tr key={c.id}>
                    <td className="px-5 py-3 font-medium text-ink">
                      {c.name} <span className="text-xs text-ink-muted ml-1">({c.nameTe})</span>
                    </td>
                    <td className="px-4 py-3 text-ink-muted">{c.category}</td>
                    <td className="px-4 py-3 text-right font-data">{c.perishabilityPerDayPercent}% / day</td>
                    <td className="px-5 py-3 text-right font-data">{c.mspInr ? formatInr(c.mspInr) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'sources' && (
        <div className="space-y-6">
          <form onSubmit={handleCsvImport} className="bg-surface border border-line rounded-lg p-6 space-y-4">
            <h2 className="font-display text-base font-bold text-ink">
              Import Agmarknet / Government CSV Dataset
            </h2>
            <p className="text-xs text-ink-muted">
              Columns: <code className="font-data">marketYardCode,cropId,date,minPrice,maxPrice,modalPrice,arrivalQtyQtl</code>. Imported rows are tagged as government published.
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-2 px-4 py-2.5 border border-dashed border-forest-700/50 rounded-md bg-forest-50 text-sm text-forest-900 cursor-pointer">
                <Upload className="w-4 h-4" />
                <span>{csvFile ? csvFile.name : 'Choose CSV file'}</span>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  className="sr-only"
                  onChange={(e) => setCsvFile(e.target.files?.[0] || null)}
                />
              </label>
              <button
                type="submit"
                disabled={!csvFile}
                className="px-5 py-2.5 text-sm font-semibold text-white bg-forest-800 hover:bg-forest-900 disabled:opacity-50 rounded-md cursor-pointer"
              >
                Import Records
              </button>
            </div>
          </form>

          <div className="bg-surface border border-line rounded-lg divide-y divide-line">
            {dataSources.map((ds) => (
              <div key={ds.id} className="p-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="font-semibold text-ink">{ds.name}</p>
                  <p className="text-xs text-ink-muted mt-0.5">{ds.licensingNote}</p>
                </div>
                <div className="text-right text-xs">
                  <p className="font-data font-semibold text-forest-900">{ds.recordCount} records</p>
                  <p className="text-ink-muted capitalize">{ds.status.replace('_', ' ')}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'audit' && (
        <div className="bg-surface border border-line rounded-lg divide-y divide-line">
          {auditLogs.map((log) => (
            <div key={log.id} className="px-5 py-3.5 flex items-start justify-between gap-4 text-xs">
              <div>
                <p className="font-semibold text-ink">
                  <span
                    className={
                      log.severity === 'critical'
                        ? 'text-danger'
                        : log.severity === 'warning'
                        ? 'text-caution'
                        : 'text-forest-800'
                    }
                  >
                    {log.action}
                  </span>{' '}
                  · {log.actorName} ({log.actorRole})
                </p>
                <p className="text-ink-muted mt-0.5">{log.details}</p>
              </div>
              <span className="font-data text-ink-subtle whitespace-nowrap">
                {log.createdAt.slice(0, 19).replace('T', ' ')}
              </span>
            </div>
          ))}
        </div>
      )}
    </DashboardShell>
  );
}
