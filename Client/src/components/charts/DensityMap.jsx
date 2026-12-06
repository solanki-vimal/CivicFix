// A density map built from many faint, overlapping circles: where reports
// cluster the colour builds up, with no extra library. The server caps the
// number of points, so this stays light.

import { useEffect } from 'react';
import { MapContainer, TileLayer, CircleMarker, Popup, useMap } from 'react-leaflet';
import { Link } from 'react-router-dom';
import 'leaflet/dist/leaflet.css';
import StatusBadge from '../StatusBadge';
import { STATUS_COLORS, STATUS_ORDER } from '../../utils/statusColors';

const NADIAD_CENTER = [22.6939, 72.8311];

function FitToPoints({ points }) {
  const map = useMap();
  useEffect(() => {
    if (points.length > 0) {
      map.fitBounds(points.map((point) => [point.lat, point.lng]), { padding: [30, 30], maxZoom: 15 });
    }
  }, [points, map]);
  return null;
}

export default function IssueLocationMap({ points }) {
  return (
    <div>
      <MapContainer center={NADIAD_CENTER} zoom={13} className="issue-location-map" scrollWheelZoom={false}>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitToPoints points={points} />
        {points.map((point, index) => (
          <CircleMarker
            key={point.issueId || `${point.lat}-${point.lng}-${index}`}
            center={[point.lat, point.lng]}
            radius={8}
            pathOptions={{ color: '#fff', weight: 2, fillColor: STATUS_COLORS[point.status] || STATUS_COLORS.pending, fillOpacity: 0.95 }}
          >
            <Popup>
              <div className="issue-location-popup">
                <StatusBadge status={point.status} />
                <p>{point.title || 'Reported issue'}</p>
                {point.issueId && <Link to={`/issues/${point.issueId}`}>View issue</Link>}
              </div>
            </Popup>
          </CircleMarker>
        ))}
      </MapContainer>
      <ul className="map-status-legend" aria-label="Issue status legend">
        {STATUS_ORDER.map((status) => (
          <li key={status}><span style={{ backgroundColor: STATUS_COLORS[status] }} />{status.replace('_', ' ')}</li>
        ))}
      </ul>
      <p className="chart-note">
        {points.length === 0
          ? 'No issue locations yet.'
          : `${points.length} ${points.length === 1 ? 'issue' : 'issues'} shown. Select a marker to view the report.`}
      </p>
    </div>
  );
}
