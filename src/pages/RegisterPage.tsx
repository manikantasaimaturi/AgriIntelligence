import { FormEvent, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { MapPin, Upload } from 'lucide-react';
import { TopNav } from '../components/TopNav.tsx';
import { api, getErrorMessage } from '../lib/api.ts';
import { useAuth } from '../lib/auth.tsx';
import { Crop, LocationPreset, MarketYard } from '../types.ts';

type SignupRole = 'farmer' | 'official' | 'trader';

export function RegisterPage() {
  const { loginWithSession } = useAuth();
  const navigate = useNavigate();

  const [role, setRole] = useState<SignupRole>('farmer');
  const [locations, setLocations] = useState<LocationPreset[]>([]);
  const [markets, setMarkets] = useState<MarketYard[]>([]);
  const [crops, setCrops] = useState<Crop[]>([]);

  // Shared fields
  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Location fields
  const [state, setState] = useState<'Andhra Pradesh' | 'Telangana'>('Andhra Pradesh');
  const [district, setDistrict] = useState('Guntur');
  const [village, setVillage] = useState('Tenali');
  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsNote, setGpsNote] = useState('');

  // Farmer fields
  const [selectedCrops, setSelectedCrops] = useState<string[]>(['crop-chilli', 'crop-paddy']);

  // Official fields
  const [marketYardId, setMarketYardId] = useState('');
  const [designation, setDesignation] = useState('Market Yard Supervisor');
  const [employeeId, setEmployeeId] = useState('');
  const [docFile, setDocFile] = useState<File | null>(null);

  // Trader fields
  const [businessName, setBusinessName] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([api.get('/meta/locations'), api.get('/markets'), api.get('/crops')])
      .then(([locRes, mktRes, cropRes]) => {
        setLocations(locRes.data.locations || []);
        setMarkets(mktRes.data.markets || []);
        setCrops(cropRes.data.crops || []);
        if (mktRes.data.markets?.[0]) setMarketYardId(mktRes.data.markets[0].id);
      })
      .catch(() => undefined);
  }, []);

  const stateDistricts = locations.filter((l) => l.state === state);
  const districtVillages =
    stateDistricts.find((d) => d.district === district)?.villages || [];

  const handleStateChange = (newState: 'Andhra Pradesh' | 'Telangana') => {
    setState(newState);
    const firstDist = locations.find((l) => l.state === newState);
    if (firstDist) {
      setDistrict(firstDist.district);
      setVillage(firstDist.villages[0]?.name || '');
    }
  };

  const handleDistrictChange = (newDist: string) => {
    setDistrict(newDist);
    const match = stateDistricts.find((d) => d.district === newDist);
    setVillage(match?.villages[0]?.name || '');
  };

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      setGpsNote('GPS not available in this browser. Please select your village manually.');
      return;
    }
    setGpsNote('Requesting location permission...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsCoords({
          lat: Number(pos.coords.latitude.toFixed(4)),
          lng: Number(pos.coords.longitude.toFixed(4)),
        });
        setGpsNote(
          `Location captured (${pos.coords.latitude.toFixed(3)}, ${pos.coords.longitude.toFixed(3)}).`
        );
      },
      () => {
        setGpsNote('Location permission denied. Using manual village selection instead.');
      },
      { timeout: 6000 }
    );
  };

  const toggleCrop = (cropId: string) => {
    setSelectedCrops((prev) =>
      prev.includes(cropId) ? prev.filter((id) => id !== cropId) : [...prev, cropId]
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (role === 'farmer') {
        const res = await api.post('/auth/register/farmer', {
          fullName,
          mobile,
          email,
          password,
          state,
          district,
          village,
          lat: gpsCoords?.lat,
          lng: gpsCoords?.lng,
          selectedCrops,
        });
        loginWithSession(res.data.token, res.data.user);
        navigate('/farmer');
      } else if (role === 'trader') {
        const res = await api.post('/auth/register/trader', {
          fullName,
          mobile,
          email,
          password,
          businessName,
          licenseNumber,
          state,
          district,
        });
        loginWithSession(res.data.token, res.data.user);
        navigate('/trader');
      } else {
        if (!docFile) {
          setError('Please upload your authorization document (PDF, JPG, or PNG).');
          setLoading(false);
          return;
        }
        const formData = new FormData();
        formData.append('fullName', fullName);
        formData.append('mobile', mobile);
        formData.append('email', email);
        formData.append('password', password);
        formData.append('marketYardId', marketYardId);
        formData.append('designation', designation);
        formData.append('employeeId', employeeId);
        formData.append('authorizationDocument', docFile);

        const res = await api.post('/auth/register/official', formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        loginWithSession(res.data.token, res.data.user);
        navigate('/official');
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas">
      <TopNav />
      <div className="max-w-2xl mx-auto px-6 py-10 lg:py-14">
        <div className="bg-surface border border-line rounded-xl p-6 sm:p-8">
          <h1 className="font-display text-2xl font-bold text-ink">Create your account</h1>
          <p className="text-sm text-ink-muted mt-1">
            Administrator accounts cannot be created through public registration.
          </p>

          {/* Role Selector */}
          <div className="mt-6 grid grid-cols-3 gap-1.5 p-1 bg-surface-muted rounded-lg">
            {(
              [
                { id: 'farmer', label: 'Farmer' },
                { id: 'official', label: 'Yard Official' },
                { id: 'trader', label: 'Trader' },
              ] as Array<{ id: SignupRole; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setRole(opt.id);
                  setError('');
                }}
                className={`py-2.5 text-sm font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  role === opt.id
                    ? 'bg-forest-800 text-white'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {role === 'official' && (
            <p className="mt-4 text-xs text-caution bg-[#fdf7ec] border border-[#edd5a8] rounded-md p-3">
              Market yard official registrations remain pending until an administrator reviews your uploaded authorization document. Approved officials can only edit their assigned market yard.
            </p>
          )}
          {role === 'trader' && (
            <p className="mt-4 text-xs text-ink-muted bg-surface-muted border border-line rounded-md p-3">
              Trader-submitted buying and selling quotes are always labeled as trader-reported and never automatically become verified official market prices.
            </p>
          )}

          {error && (
            <div className="mt-4 p-3.5 text-sm text-danger bg-[#fdf2f2] border border-[#f2c6c6] rounded-md">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-ink mb-1.5">Full Name</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ramesh Naidu"
                  className="w-full px-3.5 py-2.5 text-sm bg-canvas border border-line rounded-md"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-ink mb-1.5">Mobile Number</label>
                <input
                  type="tel"
                  required
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  placeholder="9876543210"
                  className="w-full px-3.5 py-2.5 text-sm bg-canvas border border-line rounded-md"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-ink mb-1.5">
                  {role === 'official' ? 'Official Email' : 'Email Address'}
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full px-3.5 py-2.5 text-sm bg-canvas border border-line rounded-md"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-ink mb-1.5">
                  Password (min 8 chars)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Create password"
                  className="w-full px-3.5 py-2.5 text-sm bg-canvas border border-line rounded-md"
                />
              </div>
            </div>

            {/* Farmer-specific fields */}
            {role === 'farmer' && (
              <>
                <div className="pt-2 border-t border-line">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-sm font-semibold text-ink">Farm Location</span>
                    <button
                      type="button"
                      onClick={handleUseGps}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-forest-800 hover:underline cursor-pointer"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      Use optional GPS
                    </button>
                  </div>
                  {gpsNote && <p className="text-xs text-ink-muted mb-3">{gpsNote}</p>}
                  <div className="grid sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-ink-muted mb-1">State</label>
                      <select
                        value={state}
                        onChange={(e) =>
                          handleStateChange(e.target.value as 'Andhra Pradesh' | 'Telangana')
                        }
                        className="w-full px-3 py-2.5 text-sm bg-canvas border border-line rounded-md"
                      >
                        <option value="Andhra Pradesh">Andhra Pradesh</option>
                        <option value="Telangana">Telangana</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-ink-muted mb-1">District</label>
                      <select
                        value={district}
                        onChange={(e) => handleDistrictChange(e.target.value)}
                        className="w-full px-3 py-2.5 text-sm bg-canvas border border-line rounded-md"
                      >
                        {stateDistricts.map((d) => (
                          <option key={d.district} value={d.district}>
                            {d.district}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-ink-muted mb-1">Village</label>
                      <select
                        value={village}
                        onChange={(e) => setVillage(e.target.value)}
                        className="w-full px-3 py-2.5 text-sm bg-canvas border border-line rounded-md"
                      >
                        {districtVillages.map((v) => (
                          <option key={v.name} value={v.name}>
                            {v.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-line">
                  <label className="block text-sm font-semibold text-ink mb-2">
                    Primary Crops (select one or more)
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {crops.map((c) => {
                      const active = selectedCrops.includes(c.id);
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => toggleCrop(c.id)}
                          className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                            active
                              ? 'bg-forest-800 text-white border-forest-800'
                              : 'bg-canvas text-ink border-line hover:bg-surface-muted'
                          }`}
                        >
                          {c.name.split(' (')[0]}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            {/* Official-specific fields */}
            {role === 'official' && (
              <div className="pt-2 border-t border-line space-y-4">
                <div>
                  <label className="block text-sm font-medium text-ink mb-1.5">
                    Assigned Market Yard
                  </label>
                  <select
                    required
                    value={marketYardId}
                    onChange={(e) => setMarketYardId(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-canvas border border-line rounded-md"
                  >
                    {markets.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} — {m.district}, {m.state} ({m.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-ink mb-1.5">Designation</label>
                    <input
                      type="text"
                      required
                      value={designation}
                      onChange={(e) => setDesignation(e.target.value)}
                      placeholder="Secretary / Yard Supervisor"
                      className="w-full px-3.5 py-2.5 text-sm bg-canvas border border-line rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-ink mb-1.5">
                      Employee / Authorization ID
                    </label>
                    <input
                      type="text"
                      required
                      value={employeeId}
                      onChange={(e) => setEmployeeId(e.target.value)}
                      placeholder="AMC-AP-2026-104"
                      className="w-full px-3.5 py-2.5 text-sm bg-canvas border border-line rounded-md"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-ink mb-1.5">
                    Authorization Document (PDF, JPG, or PNG · max 5MB)
                  </label>
                  <label className="flex items-center justify-center gap-2 px-4 py-5 border border-dashed border-forest-700/50 rounded-md bg-forest-50 text-sm text-forest-900 cursor-pointer hover:bg-forest-100 transition-colors">
                    <Upload className="w-4 h-4" />
                    <span>{docFile ? docFile.name : 'Choose authorization letter or ID card'}</span>
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png"
                      className="sr-only"
                      onChange={(e) => setDocFile(e.target.files?.[0] || null)}
                    />
                  </label>
                </div>
              </div>
            )}

            {/* Trader-specific fields */}
            {role === 'trader' && (
              <div className="pt-2 border-t border-line space-y-4">
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-ink mb-1.5">Business Name</label>
                    <input
                      type="text"
                      required
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      placeholder="Sri Lakshmi Traders"
                      className="w-full px-3.5 py-2.5 text-sm bg-canvas border border-line rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-ink mb-1.5">
                      Trader License Number
                    </label>
                    <input
                      type="text"
                      required
                      value={licenseNumber}
                      onChange={(e) => setLicenseNumber(e.target.value)}
                      placeholder="TRD-AP-8824"
                      className="w-full px-3.5 py-2.5 text-sm bg-canvas border border-line rounded-md"
                    />
                  </div>
                </div>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-ink mb-1.5">State</label>
                    <select
                      value={state}
                      onChange={(e) =>
                        handleStateChange(e.target.value as 'Andhra Pradesh' | 'Telangana')
                      }
                      className="w-full px-3.5 py-2.5 text-sm bg-canvas border border-line rounded-md"
                    >
                      <option value="Andhra Pradesh">Andhra Pradesh</option>
                      <option value="Telangana">Telangana</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-ink mb-1.5">District</label>
                    <select
                      value={district}
                      onChange={(e) => handleDistrictChange(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm bg-canvas border border-line rounded-md"
                    >
                      {stateDistricts.map((d) => (
                        <option key={d.district} value={d.district}>
                          {d.district}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 text-sm font-semibold text-white bg-forest-800 hover:bg-forest-900 disabled:opacity-60 rounded-md transition-colors cursor-pointer"
            >
              {loading
                ? 'Submitting...'
                : role === 'official'
                ? 'Submit Official Verification Request'
                : role === 'trader'
                ? 'Create Trader Account'
                : 'Create Farmer Account'}
            </button>
          </form>

          <p className="mt-6 pt-5 border-t border-line text-sm text-ink-muted">
            Already registered?{' '}
            <Link to="/login" className="font-semibold text-forest-800 hover:underline">
              Sign in here
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
