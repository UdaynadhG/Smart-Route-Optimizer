import './RouteResults.css';
import { useNavigate, useParams } from 'react-router-dom';
import { useEffect, useState } from 'react';
import axios from 'axios';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet';
import L from 'leaflet';

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
    iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
    iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
    shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png'
});

/* ─── Helpers ─── */
const CATEGORY_ICONS = {
    hospital: '🏥', clinic: '🏥', doctors: '🏥',
    pharmacy: '💊',
    school: '🎓', university: '🎓', college: '🎓',
    office: '🏢', commercial: '🏢',
    restaurant: '🍽️', cafe: '🍽️', fast_food: '🍽️',
    park: '🌳', garden: '🌳', playground: '🌳',
    bus_station: '🚉', train_station: '🚉',
    airport: '✈️',
    bank: '🏦', atm: '🏦',
    supermarket: '🛒', marketplace: '🛒',
    police: '🚔',
    fire_station: '🚒',
};
const getCategoryIcon = (type) => CATEGORY_ICONS[type] || '📍';
const getCategoryLabel = (type) => {
    if (!type || type === 'general') return 'General';
    return type.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
};

// Use dark unique colors for map visibility
const DRIVER_COLORS = ['#1D4ED8', '#B91C1C', '#15803D', '#C2410C', '#6D28D9'];

const formatDuration = (minutes) => {
    if (!minutes && minutes !== 0) return '—';
    const h = Math.floor(minutes / 60);
    const m = Math.round(minutes % 60);
    if (h > 0) return `${h}h ${m}m`;
    return `${m} min`;
};

const formatDistance = (km) => {
    if (!km && km !== 0) return '—';
    return `${parseFloat(km).toFixed(1)} km`;
};

const formatCO2 = (grams) => {
    if (!grams && grams !== 0) return '—';
    if (grams >= 1000) return `${(grams / 1000).toFixed(2)} kg`;
    return `${parseFloat(grams).toFixed(0)} g`;
};

/* ─── Map Fitter ─── */
function FitBounds({ positions }) {
    const map = useMap();
    useEffect(() => {
        if (positions.length > 0) {
            const bounds = L.latLngBounds(positions);
            map.fitBounds(bounds, { padding: [50, 50] });
        }
    }, [positions, map]);
    return null;
}

/* ─── Create Source Marker Icon ─── */
const sourceIcon = L.divIcon({
    className: 'custom-source-marker',
    html: '<div style="background:#22c55e;width:16px;height:16px;border-radius:50%;border:3px solid #fff;box-shadow:0 0 10px rgba(34,197,94,0.5);"></div>',
    iconSize: [22, 22],
    iconAnchor: [11, 11],
});

/* ═══════════════════════════════════════
   RouteResults Component
   ═══════════════════════════════════════ */
function RouteResults() {
    const { id } = useParams();
    const navigate = useNavigate();

    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [activeView, setActiveView] = useState('fastest');
    const [roadPaths, setRoadPaths] = useState({});

    /* ─── Fetch Route Data ─── */
    useEffect(() => {
        const fetchRoute = async () => {
            const url = `https://smart-route-optimizer-l72a.onrender.com/api/routes/${id}`;
            try {
                const res = await axios.get(url, {
                    headers: { Authorization: `Bearer ${sessionStorage.getItem('accessToken')}` },
                });
                setData(res.data.route || res.data);
                setLoading(false);
            } catch (err) {
                if (err.response?.status === 401 || err.response?.status === 403) {
                    try {
                        const refreshToken = localStorage.getItem('refreshToken');
                        if (!refreshToken) { navigate('/auth?mode=login'); return; }
                        const refreshRes = await axios.post('https://smart-route-optimizer-l72a.onrender.com/user-auth/token', { token: refreshToken });
                        sessionStorage.setItem('accessToken', refreshRes.data.accessToken);
                        const retryRes = await axios.get(url, {
                            headers: { Authorization: `Bearer ${refreshRes.data.accessToken}` },
                        });
                        setData(retryRes.data.route || retryRes.data);
                        setLoading(false);
                    } catch (refreshErr) {
                        navigate('/auth?mode=login');
                    }
                } else {
                    setError(err.message);
                    setLoading(false);
                }
            }
        };
        fetchRoute();
    }, [id, navigate]);

    /* ─── Normalize backend data ─── */
    const normalizeRouteData = (routeResult) => {
        if (!routeResult || !routeResult.routes || routeResult.routes.length === 0) return null;
        const routes = routeResult.routes;
        const totalTime = routes.reduce((sum, r) => sum + (r.totalTime || 0), 0);
        const totalDistance = routes.reduce((sum, r) => sum + (r.totalDistance || 0), 0);
        const totalCO2 = routes.reduce((sum, r) => sum + (r.co2 || 0), 0);

        const allStopNames = [];
        const allExplanations = [];
        routes.forEach(r => {
            if (r.orderedStops) {
                r.orderedStops.forEach(s => {
                    const name = typeof s === 'string' ? s : s.name;
                    allStopNames.push(name);
                    allExplanations.push(typeof s === 'object' ? (s.explanation || '') : '');
                });
            }
        });

        return {
            totalTime: Math.round(totalTime / 60),
            totalDistance,
            totalCO2,
            orderedStops: allStopNames,
            explanations: allExplanations,
            drivers: routes.map((r, i) => ({
                name: r.driverName || `Driver ${i + 1}`,
                startLat: r.startLocation?.lat,
                startLng: r.startLocation?.lng,
                startName: r.startLocation?.name || `Driver ${i + 1} Start`,
                stops: r.orderedStops ? r.orderedStops.map(s => typeof s === 'string' ? s : s.name) : [],
                time: Math.round((r.totalTime || 0) / 60),
                co2: r.co2 || 0,
                orderedStops: r.orderedStops || [],
            })),
            routes,
        };
    };

    const result = data?.result || {};
    const normalizedFastest = normalizeRouteData(result.fastest);
    const normalizedGreenest = normalizeRouteData(result.greenest);
    const hasComparison = !!(normalizedFastest && normalizedGreenest);
    const isMultiDriver = data?.mode === 'multi';

    const currentRoute = hasComparison
        ? (activeView === 'fastest' ? normalizedFastest : normalizedGreenest)
        : (normalizedFastest || normalizedGreenest);

    /* ─── OSRM Road Paths ─── */
    useEffect(() => {
        if (!data || !currentRoute) return;

        const fetchRoads = async () => {
            const coordMap = new Map();
            if (data.source) coordMap.set(data.source.name, [data.source.lat, data.source.lng]);
            if (data.stops) data.stops.forEach(s => coordMap.set(s.name, [s.lat, s.lng]));

            if (isMultiDriver && currentRoute.drivers) {
                const paths = {};
                for (let i = 0; i < currentRoute.drivers.length; i++) {
                    const driver = currentRoute.drivers[i];
                    const waypoints = [];
                    if (driver.startLat && driver.startLng) {
                        waypoints.push([driver.startLat, driver.startLng]);
                    }
                    if (driver.stops) {
                        driver.stops.forEach(stopName => {
                            const c = coordMap.get(stopName);
                            if (c) waypoints.push(c);
                        });
                    }
                    if (waypoints.length >= 2) {
                        try {
                            const coordStr = waypoints.map(pt => `${pt[1]},${pt[0]}`).join(';');
                            const url = `https://router.project-osrm.org/route/v1/driving/${coordStr}?overview=full&geometries=geojson`;
                            const res = await axios.get(url);
                            if (res.data.routes?.length > 0) {
                                paths[`driver_${i}`] = res.data.routes[0].geometry.coordinates.map(c => [c[1], c[0]]);
                            } else {
                                paths[`driver_${i}`] = waypoints;
                            }
                        } catch {
                            paths[`driver_${i}`] = waypoints;
                        }
                    }
                }
                setRoadPaths(paths);
            } else {
                const routeOrder = currentRoute.route || currentRoute.orderedStops || [];
                const waypoints = [];
                if (data.source) waypoints.push([data.source.lat, data.source.lng]);
                routeOrder.forEach(name => {
                    const c = coordMap.get(name);
                    if (c) waypoints.push(c);
                });

                if (waypoints.length >= 2) {
                    try {
                        const coordStr = waypoints.map(pt => `${pt[1]},${pt[0]}`).join(';');
                        const url = `https://router.project-osrm.org/route/v1/driving/${coordStr}?overview=full&geometries=geojson`;
                        const res = await axios.get(url);
                        if (res.data.routes?.length > 0) {
                            setRoadPaths({ main: res.data.routes[0].geometry.coordinates.map(c => [c[1], c[0]]) });
                        } else {
                            setRoadPaths({ main: waypoints });
                        }
                    } catch {
                        setRoadPaths({ main: waypoints });
                    }
                }
            }
        };

        fetchRoads();
    }, [data, currentRoute, isMultiDriver, activeView]);

    /* ─── Logout ─── */
    const handleLogOut = async () => {
        const refreshToken = localStorage.getItem('refreshToken');
        try {
            await axios.delete('https://smart-route-optimizer-l72a.onrender.com/user-auth/logout', { data: { token: refreshToken } });
            localStorage.removeItem('refreshToken');
            sessionStorage.removeItem('accessToken');
            navigate('/');
        } catch (err) {
            console.error('Logout failed:', err.response?.data || err.message);
        }
    };

    const getAllPositions = () => {
        const positions = [];
        if (data?.source) positions.push([data.source.lat, data.source.lng]);
        if (data?.stops) data.stops.forEach(s => positions.push([s.lat, s.lng]));
        if (isMultiDriver && currentRoute?.drivers) {
            currentRoute.drivers.forEach(d => {
                if (d.startLat) positions.push([d.startLat, d.startLng]);
            });
        }
        return positions;
    };

    const getExplanationSteps = () => {
        if (!currentRoute) return [];
        const explanations = currentRoute.explanations || [];
        const routeOrder = currentRoute.route || currentRoute.orderedStops || [];
        const stopsMap = new Map();
        if (data?.stops) data.stops.forEach(s => stopsMap.set(s.name, s));

        return routeOrder.map((name, idx) => {
            const stop = stopsMap.get(name) || {};
            const explanation = explanations[idx] || '';
            return {
                position: idx + 1,
                name,
                category: stop.category || 'general',
                categoryClass: stop.categoryClass || 'place',
                deadline: stop.deadline || null,
                explanation,
            };
        });
    };

    /* ─── Loading / Error ─── */
    if (loading) {
        return (
            <div className="rr-page">
                <div className="rr-loading">
                    <div className="rr-loading-spinner"></div>
                    <p>Loading route results...</p>
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div className="rr-page">
                <div className="rr-error-page">
                    <h2>❌ Error Loading Route</h2>
                    <p>{error}</p>
                    <button className="rr-btn-ghost" onClick={() => navigate('/dashboard')}>Go to Dashboard</button>
                </div>
            </div>
        );
    }

    if (!data) {
        return (
            <div className="rr-page">
                <div className="rr-error-page">
                    <h2>No data found</h2>
                    <button className="rr-btn-ghost" onClick={() => navigate('/dashboard')}>Go to Dashboard</button>
                </div>
            </div>
        );
    }

    const steps = getExplanationSteps();
    const positions = getAllPositions();
    const center = data.source ? [data.source.lat, data.source.lng] : [17.385, 78.4867];

    const carbonSavings = hasComparison && normalizedFastest?.totalCO2 && normalizedGreenest?.totalCO2
        ? ((1 - normalizedGreenest.totalCO2 / normalizedFastest.totalCO2) * 100).toFixed(1)
        : null;

    return (
        <div className="rr-page">
            {/* ─── Header ─── */}
            <header className="rr-header">
                <div className="rr-logo" onClick={() => navigate('/')}>
                    <span style={{ width: 10, height: 10, background: '#00ff88', borderRadius: '50%', display: 'inline-block', boxShadow: '0 0 8px #00ff88' }}></span>
                    <span>SmartRoute</span>
                </div>
                <div className="rr-header-actions">
                    <button className="rr-btn-ghost" onClick={() => navigate('/route-builder')}>← Builder</button>
                    <button className="rr-btn-ghost" onClick={() => navigate('/dashboard')}>Dashboard</button>
                    <button className="rr-btn-logout" onClick={handleLogOut}>LogOut</button>
                </div>
            </header>

            <div className="rr-content">
                {/* ─── Comparison Stats ─── */}
                {hasComparison && (
                    <div className="rr-comparison fade-in">
                        <div
                            className={`rr-stat-card fastest ${activeView === 'fastest' ? 'active' : ''}`}
                            onClick={() => setActiveView('fastest')}
                        >
                            <div className="rr-stat-badge">⚡ Fastest</div>
                            <div className="rr-stat-row">
                                <div className="rr-stat">
                                    <span className="rr-stat-label">Time</span>
                                    <span className="rr-stat-value">{formatDuration(normalizedFastest.totalTime)}</span>
                                </div>
                                <div className="rr-stat">
                                    <span className="rr-stat-label">Distance</span>
                                    <span className="rr-stat-value">{formatDistance(normalizedFastest.totalDistance)}</span>
                                </div>
                                <div className="rr-stat">
                                    <span className="rr-stat-label">CO₂</span>
                                    <span className="rr-stat-value">{formatCO2(normalizedFastest.totalCO2)}</span>
                                </div>
                            </div>
                        </div>

                        <div
                            className={`rr-stat-card greenest ${activeView === 'greenest' ? 'active' : ''}`}
                            onClick={() => setActiveView('greenest')}
                        >
                            <div className="rr-stat-badge green">🌱 Greenest</div>
                            <div className="rr-stat-row">
                                <div className="rr-stat">
                                    <span className="rr-stat-label">Time</span>
                                    <span className="rr-stat-value">{formatDuration(normalizedGreenest.totalTime)}</span>
                                </div>
                                <div className="rr-stat">
                                    <span className="rr-stat-label">Distance</span>
                                    <span className="rr-stat-value">{formatDistance(normalizedGreenest.totalDistance)}</span>
                                </div>
                                <div className="rr-stat">
                                    <span className="rr-stat-label">CO₂</span>
                                    <span className="rr-stat-value">{formatCO2(normalizedGreenest.totalCO2)}</span>
                                </div>
                            </div>
                            {carbonSavings && parseFloat(carbonSavings) > 0 && (
                                <div className="rr-carbon-savings">🌿 Saves {carbonSavings}% carbon!</div>
                            )}
                        </div>
                    </div>
                )}

                {/* Single mode stats */}
                {!hasComparison && currentRoute && (
                    <div className="rr-single-stats fade-in">
                        <div className="rr-stat-card single active">
                            <div className="rr-stat-badge">{normalizedFastest ? '⚡ Fastest' : '🌱 Greenest'} Route</div>
                            <div className="rr-stat-row">
                                <div className="rr-stat">
                                    <span className="rr-stat-label">Time</span>
                                    <span className="rr-stat-value">{formatDuration(currentRoute.totalTime)}</span>
                                </div>
                                <div className="rr-stat">
                                    <span className="rr-stat-label">Distance</span>
                                    <span className="rr-stat-value">{formatDistance(currentRoute.totalDistance)}</span>
                                </div>
                                <div className="rr-stat">
                                    <span className="rr-stat-label">CO₂</span>
                                    <span className="rr-stat-value">{formatCO2(currentRoute.totalCO2)}</span>
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* ─── Route Explanation Timeline ─── */}
                {isMultiDriver && currentRoute?.drivers ? (
                    <div className="rr-timeline-section fade-in">
                        <h3 className="rr-timeline-title">Route Breakdown by Driver</h3>
                        <div className="rr-multi-timeline">
                            {currentRoute.drivers.map((driver, dIdx) => (
                                <div key={dIdx} className="rr-driver-timeline-group" style={{ marginBottom: '30px' }}>
                                    <h4 style={{ color: DRIVER_COLORS[dIdx], marginBottom: '12px', fontSize: '15px' }}>
                                        Driver {dIdx + 1}
                                    </h4>
                                    <div className="rr-timeline">
                                        {/* Driver Start Location */}
                                        <div className="rr-timeline-item" style={{ animationDelay: '0s' }}>
                                            <div className="rr-timeline-line">
                                                <div className="rr-timeline-dot" style={{ background: DRIVER_COLORS[dIdx] }}></div>
                                                {driver.orderedStops && driver.orderedStops.length > 0 && <div className="rr-timeline-connector"></div>}
                                            </div>
                                            <div className="rr-timeline-content">
                                                <div className="rr-timeline-name">Start: {driver.startName}</div>
                                                <div className="rr-timeline-badges">
                                                    <span className="rr-timeline-badge" style={{ color: DRIVER_COLORS[dIdx] }}>🏁 Driver {dIdx + 1} Start</span>
                                                </div>
                                            </div>
                                        </div>
                                        
                                        {driver.orderedStops && driver.orderedStops.map((stopItem, sIdx) => {
                                            const stopName = typeof stopItem === 'string' ? stopItem : stopItem.name;
                                            const stopObj = data.stops?.find(s => s.name === stopName) || {};
                                            const explanation = typeof stopItem === 'object' ? stopItem.explanation : '';
                                            return (
                                                <div key={sIdx} className="rr-timeline-item" style={{ animationDelay: `${sIdx * 0.08}s` }}>
                                                    <div className="rr-timeline-line">
                                                        <div className="rr-timeline-dot" style={{ background: DRIVER_COLORS[dIdx] }}></div>
                                                        {sIdx < driver.orderedStops.length - 1 && <div className="rr-timeline-connector"></div>}
                                                    </div>
                                                    <div className="rr-timeline-content">
                                                        <div className="rr-timeline-name">{sIdx + 1}. {stopName}</div>
                                                        {explanation && <div className="rr-timeline-explanation">{explanation}</div>}
                                                        <div className="rr-timeline-badges">
                                                            <span className="rr-timeline-badge">
                                                                {getCategoryIcon(stopObj.category)} {getCategoryLabel(stopObj.category)}
                                                            </span>
                                                            {stopObj.deadline && (
                                                                <span className="rr-timeline-badge deadline">
                                                                    🕐 Due: {new Date(stopObj.deadline).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                ) : (
                    steps.length > 0 && (
                        <div className="rr-timeline-section fade-in">
                            <h3 className="rr-timeline-title">Route Breakdown</h3>
                            <div className="rr-timeline">
                                {/* Single Mode Start Location */}
                                {data.source && (
                                    <div className="rr-timeline-item" style={{ animationDelay: '0s' }}>
                                        <div className="rr-timeline-line">
                                            <div className="rr-timeline-dot" style={{ background: '#1D4ED8' }}></div>
                                            {steps.length > 0 && <div className="rr-timeline-connector"></div>}
                                        </div>
                                        <div className="rr-timeline-content">
                                            <div className="rr-timeline-name">Start: {data.source.name}</div>
                                            <div className="rr-timeline-badges">
                                                <span className="rr-timeline-badge">🟢 Starting Point</span>
                                            </div>
                                        </div>
                                    </div>
                                )}
                                
                                {steps.map((step, idx) => (
                                    <div key={idx} className="rr-timeline-item" style={{ animationDelay: `${idx * 0.08}s` }}>
                                        <div className="rr-timeline-line">
                                            <div className="rr-timeline-dot"></div>
                                            {idx < steps.length - 1 && <div className="rr-timeline-connector"></div>}
                                        </div>
                                        <div className="rr-timeline-content">
                                            <div className="rr-timeline-name">{idx + 1}. {step.name}</div>
                                            {step.explanation && (
                                                <div className="rr-timeline-explanation">{step.explanation}</div>
                                            )}
                                            <div className="rr-timeline-badges">
                                                <span className="rr-timeline-badge">
                                                    {getCategoryIcon(step.category)} {getCategoryLabel(step.category)}
                                                </span>
                                                {step.deadline && (
                                                    <span className="rr-timeline-badge deadline">
                                                        🕐 Due: {new Date(step.deadline).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )
                )}

                {/* ─── Multi-Driver Stats ─── */}
                {isMultiDriver && currentRoute?.drivers && (
                    <div className="rr-drivers-section fade-in">
                        <h3 className="rr-drivers-title">Driver Assignments</h3>
                        <div className="rr-drivers-grid">
                            {currentRoute.drivers.map((driver, idx) => (
                                <div key={idx} className="rr-driver-card">
                                    <div className="rr-driver-name">
                                        <div className="rr-driver-dot" style={{ background: DRIVER_COLORS[idx] }} />
                                        <span>{driver.name || `Driver ${idx + 1}`}</span>
                                    </div>
                                    <div className="rr-driver-stats">
                                        <div className="rr-stat">
                                            <span className="rr-driver-stat-label">Stops</span>
                                            <span className="rr-driver-stat-value">{driver.stops?.length || 0}</span>
                                        </div>
                                        <div className="rr-stat">
                                            <span className="rr-driver-stat-label">Time</span>
                                            <span className="rr-driver-stat-value">{formatDuration(driver.time)}</span>
                                        </div>
                                        <div className="rr-stat">
                                            <span className="rr-driver-stat-label">CO₂</span>
                                            <span className="rr-driver-stat-value">{formatCO2(driver.co2)}</span>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* ─── Map ─── */}
                <div className="rr-map-section fade-in">
                    <h3 className="rr-timeline-title">Route Map</h3>
                    <div className="rr-map-container">
                        <MapContainer center={center} zoom={13} style={{ height: '400px', width: '100%' }}>
                            <FitBounds positions={positions} />

                            <TileLayer
                                attribution='&copy; OpenStreetMap contributors'
                                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                            />

                            {/* Source Marker (Single Mode) */}
                            {!isMultiDriver && data.source && (
                                <Marker position={[data.source.lat, data.source.lng]} icon={sourceIcon}>
                                    <Popup><b>🟢 Start:</b> {data.source.name}</Popup>
                                </Marker>
                            )}

                            {/* Driver Start Markers (Multi Mode) */}
                            {isMultiDriver && currentRoute?.drivers && currentRoute.drivers.map((driver, idx) => {
                                if (!driver.startLat || !driver.startLng) return null;
                                const color = DRIVER_COLORS[idx];
                                const icon = L.divIcon({
                                    className: 'custom-driver-source-marker',
                                    html: `<div style="background:${color};width:16px;height:16px;border-radius:50%;border:3px solid #fff;box-shadow:0 0 8px ${color}88;"></div>`,
                                    iconSize: [22, 22],
                                    iconAnchor: [11, 11],
                                });
                                return (
                                    <Marker key={`driver-start-${idx}`} position={[driver.startLat, driver.startLng]} icon={icon}>
                                        <Popup><b>🏁 Driver {idx + 1} Start:</b> {driver.startName}</Popup>
                                    </Marker>
                                );
                            })}

                            {/* Ordered Stop Markers */}
                            {isMultiDriver && currentRoute?.drivers ? (
                                currentRoute.drivers.map((driver, dIdx) => (
                                    driver.stops.map((stopName, sIdx) => {
                                        const stop = data.stops?.find(s => s.name === stopName);
                                        if (!stop) return null;
                                        const color = DRIVER_COLORS[dIdx];
                                        const icon = L.divIcon({
                                            className: 'custom-stop-marker',
                                            html: `<div style="background:#fff;width:24px;height:24px;border-radius:50%;border:2px solid ${color};color:${color};font-size:12px;font-weight:bold;display:flex;align-items:center;justify-content:center;box-shadow:0 0 6px rgba(0,0,0,0.3);">${sIdx + 1}</div>`,
                                            iconSize: [24, 24],
                                            iconAnchor: [12, 12],
                                        });
                                        return (
                                            <Marker key={`stop-${dIdx}-${sIdx}`} position={[stop.lat, stop.lng]} icon={icon}>
                                                <Popup>
                                                    <b style={{color}}>{driver.name || `Driver ${dIdx + 1}`} - Stop {sIdx + 1}</b><br />
                                                    <b>{getCategoryIcon(stop.category)} {stop.name}</b><br />
                                                    Category: {getCategoryLabel(stop.category)}
                                                </Popup>
                                            </Marker>
                                        );
                                    })
                                ))
                            ) : (
                                currentRoute?.orderedStops && currentRoute.orderedStops.map((stopName, sIdx) => {
                                    const stop = data.stops?.find(s => s.name === stopName);
                                    if (!stop) return null;
                                    const color = '#1D4ED8'; // default dark blue for single driver
                                    const icon = L.divIcon({
                                        className: 'custom-stop-marker',
                                        html: `<div style="background:#fff;width:24px;height:24px;border-radius:50%;border:2px solid ${color};color:${color};font-size:12px;font-weight:bold;display:flex;align-items:center;justify-content:center;box-shadow:0 0 6px rgba(0,0,0,0.3);">${sIdx + 1}</div>`,
                                        iconSize: [24, 24],
                                        iconAnchor: [12, 12],
                                    });
                                    return (
                                        <Marker key={`stop-${sIdx}`} position={[stop.lat, stop.lng]} icon={icon}>
                                            <Popup>
                                                <b style={{color}}>Stop {sIdx + 1}</b><br />
                                                <b>{getCategoryIcon(stop.category)} {stop.name}</b><br />
                                                Category: {getCategoryLabel(stop.category)}
                                            </Popup>
                                        </Marker>
                                    );
                                })
                            )}

                            {/* Road Paths */}
                            {isMultiDriver && currentRoute?.drivers ? (
                                currentRoute.drivers.map((_, idx) => (
                                    roadPaths[`driver_${idx}`] && (
                                        <Polyline
                                            key={`driver_${idx}`}
                                            positions={roadPaths[`driver_${idx}`]}
                                            color={DRIVER_COLORS[idx]}
                                            weight={5}
                                            opacity={0.85}
                                        />
                                    )
                                ))
                            ) : (
                                roadPaths.main && (
                                    <Polyline positions={roadPaths.main} color="#1D4ED8" weight={5} opacity={0.85} />
                                )
                            )}
                        </MapContainer>
                    </div>

                    {/* Map Legend */}
                    {isMultiDriver && currentRoute?.drivers && (
                        <div className="rr-map-legend" style={{ display: 'flex', gap: '16px', marginTop: '10px' }}>
                            {currentRoute.drivers.map((driver, idx) => (
                                <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    <div style={{ width: '10px', height: '10px', borderRadius: '50%', background: DRIVER_COLORS[idx] }} />
                                    <span style={{ fontSize: '12px', color: '#888' }}>{driver.name || `Driver ${idx + 1}`}</span>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                <div style={{ display: 'flex', gap: '10px', marginTop: '30px' }} className="fade-in">
                    <button className="rr-btn-ghost" onClick={() => navigate('/route-builder')}>
                        ← Back to Builder
                    </button>
                    <button className="rr-btn-ghost" onClick={() => navigate('/dashboard')}>
                        📋 Dashboard
                    </button>
                </div>
            </div>
        </div>
    );
}

export default RouteResults;
