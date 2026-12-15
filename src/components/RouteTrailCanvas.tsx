import React from 'react';
import type { GeoWaypoint } from '../domain/types';

interface RouteTrailCanvasProps {
  waypoints: GeoWaypoint[];
  heightClass?: string;
  label?: string;
}

export const RouteTrailCanvas: React.FC<RouteTrailCanvasProps> = ({
  waypoints,
  heightClass = 'h-48',
  label = 'GPS route trail',
}) => {
  if (waypoints.length === 0) {
    return (
      <div
        className={`${heightClass} w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900/70 flex flex-col items-center justify-center p-4 text-center`}
      >
        <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
          Waiting for GPS waypoints
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Start tracking or enable route simulation to plot live coordinates.
        </p>
      </div>
    );
  }

  const lats = waypoints.map((w) => w.lat);
  const lngs = waypoints.map((w) => w.lng);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);

  const latSpan = Math.max(0.0005, maxLat - minLat);
  const lngSpan = Math.max(0.0005, maxLng - minLng);

  const width = 320;
  const height = 160;
  const pad = 20;

  const project = (pt: GeoWaypoint) => {
    const x = pad + ((pt.lng - minLng) / lngSpan) * (width - pad * 2);
    const y = height - pad - ((pt.lat - minLat) / latSpan) * (height - pad * 2);
    return { x, y };
  };

  const coords = waypoints.map(project);
  const pathData = coords
    .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ');
  const start = coords[0];
  const end = coords[coords.length - 1];

  return (
    <div
      className={`${heightClass} w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-900 dark:bg-slate-950 overflow-hidden relative`}
    >
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-full"
        role="img"
        aria-label={label}
      >
        <defs>
          <pattern id="route-grid" width="24" height="24" patternUnits="userSpaceOnUse">
            <path d="M 24 0 L 0 0 0 24" fill="none" stroke="rgba(148,163,184,0.12)" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width={width} height={height} fill="url(#route-grid)" />
        {coords.length > 1 && (
          <path
            d={pathData}
            fill="none"
            stroke="#EA580C"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
        <circle cx={start.x} cy={start.y} r="4.5" fill="#10B981" stroke="#0F172A" strokeWidth="1.5" />
        <circle cx={end.x} cy={end.y} r="5.5" fill="#F97316" stroke="#FFFFFF" strokeWidth="2" />
      </svg>
      <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-300">
        <span>{waypoints.length} pts</span>
        <span>
          {waypoints[waypoints.length - 1].lat.toFixed(4)}, {waypoints[waypoints.length - 1].lng.toFixed(4)}
        </span>
      </div>
    </div>
  );
};
