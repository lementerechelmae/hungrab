import { MapPin, Navigation, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLocationPreference } from '../../context/LocationContext';
import { getCurrentGpsWithAddress, type LatLng } from '../../lib/geo';
import { MapPinPicker } from './MapPinPicker';

interface LocationRangeModalProps {
  open: boolean;
  onClose: () => void;
}

const RANGE_PRESETS = [2, 5, 10, 15, 25, 50, 0];

export function LocationRangeModal({ open, onClose }: LocationRangeModalProps) {
  const { location, setPinnedLocation, setRangeKm, gpsError } =
    useLocationPreference();

  const [draftCoords, setDraftCoords] = useState<LatLng>(location.coords);
  const [draftLabel, setDraftLabel] = useState<string>(location.label);
  const [draftRange, setDraftRange] = useState<number>(location.rangeKm);
  const [locatingNow, setLocatingNow] = useState(false);
  const [localGpsError, setLocalGpsError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setDraftCoords(location.coords);
      setDraftLabel(location.label);
      setDraftRange(location.rangeKm);
      setLocalGpsError(null);
    }
  }, [open, location.coords, location.label, location.rangeKm]);

  if (!open) return null;

  const handleSave = async () => {
    setSaving(true);
    try {
      await setPinnedLocation(draftCoords, draftLabel || 'Pinned Location', true);
      await setRangeKm(draftRange, true);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-2xl rounded-t-3xl sm:rounded-3xl bg-white p-5 sm:p-6 hg-warm-shadow border border-[#E7E5E4] max-h-[92vh] overflow-y-auto pb-safe">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-display font-extrabold text-[#1C1917] flex items-center gap-2">
              <MapPin className="h-5 w-5 text-[#FF6B00]" />
              Delivery Location &amp; Nearby Range
            </h2>
            <p className="text-xs text-[#6B7280] mt-0.5">
              Pin your location on the map and choose how far (in km) stores and products should appear.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#6B7280] hover:bg-[#FFF4ED] hover:text-[#1C1917] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <div className="rounded-2xl bg-[#FFF4ED] border border-[#FF6B00]/25 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <span className="text-xs font-bold uppercase tracking-wide text-[#1C1917] flex items-center gap-1.5">
                <SlidersHorizontal className="h-4 w-4 text-[#FF6B00]" />
                Search Distance Preference
              </span>
              <span className="rounded-full bg-[#FF6B00] px-3 py-0.5 text-xs font-bold text-white">
                {draftRange === 0 ? 'All Distances' : `Within ${draftRange} km`}
              </span>
            </div>

            <input
              type="range"
              min={1}
              max={50}
              step={1}
              value={draftRange === 0 ? 50 : draftRange}
              onChange={(e) => setDraftRange(Number(e.target.value))}
              className="w-full accent-[#FF6B00] cursor-pointer"
            />

            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {RANGE_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setDraftRange(preset)}
                  className={`min-h-[38px] rounded-lg px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                    draftRange === preset
                      ? 'bg-[#1C1917] text-white'
                      : 'bg-white text-[#1C1917] border border-[#E7E5E4] hover:border-[#FF6B00]'
                  }`}
                >
                  {preset === 0 ? 'Show All' : `${preset} km`}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#1C1917] mb-1">
              Pinned Location Label
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={draftLabel}
                onChange={(e) => setDraftLabel(e.target.value)}
                placeholder="e.g., Mati City Center, Brgy. Central"
                className="flex-1 rounded-xl border border-[#E7E5E4] px-3 py-2 min-h-[44px] text-sm focus:border-[#FF6B00] focus:outline-none"
              />
              <button
                type="button"
                onClick={async () => {
                  setLocalGpsError(null);
                  setLocatingNow(true);
                  try {
                    const res = await getCurrentGpsWithAddress();
                    setDraftCoords(res.coords);
                    setDraftLabel(
                      res.address?.completeAddress
                        ? res.address.completeAddress.split(',').slice(0, 3).join(', ')
                        : 'Current GPS Location'
                    );
                  } catch (err) {
                    setLocalGpsError(
                      err instanceof Error
                        ? err.message
                        : 'Unable to detect your GPS location.'
                    );
                  } finally {
                    setLocatingNow(false);
                  }
                }}
                disabled={locatingNow}
                className="inline-flex items-center gap-1.5 min-h-[44px] rounded-xl bg-[#1C1917] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1C1917]/90 cursor-pointer disabled:opacity-60"
              >
                <Navigation className="h-3.5 w-3.5" />
                {locatingNow ? 'Detecting...' : 'GPS'}
              </button>
            </div>
            {(localGpsError || gpsError) && (
              <p className="text-xs text-red-600 mt-1">{localGpsError || gpsError}</p>
            )}
          </div>

          <MapPinPicker
            value={draftCoords}
            radiusKm={draftRange > 0 ? draftRange : undefined}
            pinLabel="Your Location"
            heightClass="h-64"
            onChange={(coords, resolved) => {
              setDraftCoords(coords);
              if (resolved) setDraftLabel(resolved.split(',').slice(0, 3).join(', '));
            }}
          />
        </div>

        <div className="mt-5 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl border border-[#E7E5E4] px-4 py-2 text-sm font-semibold text-[#1C1917] hover:bg-[#FCFBF9] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="min-h-[44px] rounded-xl bg-[#FF6B00] px-5 py-2 text-sm font-bold text-white hover:bg-[#E55D00] transition cursor-pointer shadow-lg shadow-[#FF6B00]/20"
          >
            {saving ? 'Applying...' : 'Apply Location & Range'}
          </button>
        </div>
      </div>
    </div>
  );
}
