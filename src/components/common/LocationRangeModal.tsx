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
      <div className="w-full max-w-2xl rounded-3xl bg-white p-5 sm:p-6 shadow-2xl border border-zinc-200 max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold text-zinc-900 flex items-center gap-2">
              <MapPin className="h-5 w-5 text-[#F97316]" />
              Delivery Location &amp; Nearby Range
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Pin your location on the map and choose how far (in km) stores and products should appear.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <div className="rounded-2xl bg-orange-50/70 border border-orange-200 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <span className="text-xs font-bold uppercase tracking-wide text-zinc-800 flex items-center gap-1.5">
                <SlidersHorizontal className="h-4 w-4 text-[#F97316]" />
                Search Distance Preference
              </span>
              <span className="rounded-full bg-[#F97316] px-3 py-0.5 text-xs font-bold text-white">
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
              className="w-full accent-[#F97316] cursor-pointer"
            />

            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {RANGE_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setDraftRange(preset)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                    draftRange === preset
                      ? 'bg-[#18181B] text-white'
                      : 'bg-white text-zinc-700 border border-zinc-200 hover:border-[#F97316]'
                  }`}
                >
                  {preset === 0 ? 'Show All' : `${preset} km`}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1">
              Pinned Location Label
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={draftLabel}
                onChange={(e) => setDraftLabel(e.target.value)}
                placeholder="e.g., Mati City Center, Brgy. Central"
                className="flex-1 rounded-xl border border-zinc-300 px-3 py-2 text-sm focus:border-[#F97316] focus:outline-none"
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
                className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 px-3 py-2 text-xs font-semibold text-white hover:bg-zinc-800 cursor-pointer disabled:opacity-60"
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
            className="rounded-xl border border-zinc-300 px-4 py-2 text-sm font-semibold text-zinc-700 hover:bg-zinc-100 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="rounded-xl bg-[#F97316] px-5 py-2 text-sm font-bold text-white hover:bg-orange-600 transition cursor-pointer"
          >
            {saving ? 'Applying...' : 'Apply Location & Range'}
          </button>
        </div>
      </div>
    </div>
  );
}
