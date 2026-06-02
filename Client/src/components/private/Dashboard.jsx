import './Dashboard.css';
import { useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import axios from 'axios';

/* ─── Helpers ─── */
const VEHICLE_ICONS = {
    petrol_car: '⛽',
    diesel_car: '🛢️',
    electric_vehicle: '🔋',
    motorcycle: '🏍️',
    delivery_van: '🚐',
};

const formatDate = (dateStr) => {
    if (!dateStr) return '—';
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

const formatDuration = (minutes) => {
    if (!minutes && minutes !== 0) return '—';
    const h = Math.floor(minutes / 60);
    const m = Math.round(minutes % 60);
    if (h > 0) return `${h}h ${m}m`;
    return `${m} min`;
};

const formatCO2 = (grams) => {
    if (!grams && grams !== 0) return '—';
    if (grams >= 1000) return `${(grams / 1000).toFixed(2)} kg`;
    return `${parseFloat(grams).toFixed(0)} g`;
};

/* ═══════════════════════════════════
   Dashboard Component
   ═══════════════════════════════════ */
function Dashboard() {
    const navigate = useNavigate();
    const [routes, setRoutes] = useState([]);
    const [loading, setLoading] = useState(true);
    const [deletingId, setDeletingId] = useState(null);

    /* ─── Fetch Routes ─── */
    useEffect(() => {
        const fetchRoutes = async () => {
            const url = 'https://smart-route-optimizer-l72a.onrender.com/api/routes';
            try {
                const res = await axios.get(url, {
                    headers: { Authorization: `Bearer ${sessionStorage.getItem('accessToken')}` },
                });
                setRoutes(res.data.routes || res.data || []);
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
                        setRoutes(retryRes.data.routes || retryRes.data || []);
                        setLoading(false);
                    } catch (refreshErr) {
                        navigate('/auth?mode=login');
                    }
                } else {
                    console.error(err);
                    setLoading(false);
                }
            }
        };
        fetchRoutes();
    }, [navigate]);

    /* ─── Delete Route ─── */
    const handleDelete = async (routeId) => {
        setDeletingId(routeId);
        try {
            await axios.delete(`https://smart-route-optimizer-l72a.onrender.com/api/routes/${routeId}`, {
                headers: { Authorization: `Bearer ${sessionStorage.getItem('accessToken')}` },
            });
            setRoutes(prev => prev.filter(r => (r._id || r.id) !== routeId));
        } catch (err) {
            if (err.response?.status === 401 || err.response?.status === 403) {
                try {
                    const refreshToken = localStorage.getItem('refreshToken');
                    const refreshRes = await axios.post('https://smart-route-optimizer-l72a.onrender.com/user-auth/token', { token: refreshToken });
                    sessionStorage.setItem('accessToken', refreshRes.data.accessToken);
                    await axios.delete(`https://smart-route-optimizer-l72a.onrender.com/api/routes/${routeId}`, {
                        headers: { Authorization: `Bearer ${refreshRes.data.accessToken}` },
                    });
                    setRoutes(prev => prev.filter(r => (r._id || r.id) !== routeId));
                } catch (refreshErr) {
                    navigate('/auth?mode=login');
                }
            } else {
                console.error(err);
            }
        } finally {
            setDeletingId(null);
        }
    };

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

    /* ─── Derive stats from route data ─── */
    const getRouteStats = (route) => {
        if (route.fastestTotalTime !== undefined && route.fastestTotalTime !== null) {
            return { time: Math.round(route.fastestTotalTime / 60), co2: null };
        }
        const result = route.result || {};
        const fastest = result.fastest;
        if (fastest && fastest.routes && fastest.routes.length > 0) {
            const totalTime = fastest.routes.reduce((sum, r) => sum + (r.totalTime || 0), 0);
            const totalCO2 = fastest.routes.reduce((sum, r) => sum + (r.co2 || 0), 0);
            return { time: Math.round(totalTime / 60), co2: totalCO2 };
        }
        return { time: null, co2: null };
    };

    return (
        <div className="dash-page">
            {/* ─── Header ─── */}
            <header className="dash-header">
                <div className="dash-logo" onClick={() => navigate('/')}>
                    <span style={{ width: 10, height: 10, background: '#00ff88', borderRadius: '50%', display: 'inline-block', boxShadow: '0 0 8px #00ff88' }}></span>
                    <span>SmartRoute</span>
                </div>
                <div className="dash-header-actions">
                    <button className="dash-btn-primary" onClick={() => navigate('/route-builder')}>+ New Route</button>
                    <button className="dash-btn-logout" onClick={handleLogOut}>LogOut</button>
                </div>
            </header>

            <div className="dash-content">
                <div className="dash-title-section">
                    <h1 className="dash-title">Your Routes</h1>
                    <p className="dash-subtitle">Manage and view all your optimized routes</p>
                </div>

                {/* ─── Routes List ─── */}
                {loading ? (
                    <div className="dash-loading">
                        <div className="dash-loading-spinner"></div>
                        <p>Loading your routes...</p>
                    </div>
                ) : routes.length === 0 ? (
                    <div className="dash-empty">
                        <div className="dash-empty-icon">🗺️</div>
                        <h3>No routes yet!</h3>
                        <p>Create your first route and start optimizing your journeys.</p>
                        <button className="dash-btn-primary" onClick={() => navigate('/route-builder')}>
                            Create Your First Route
                        </button>
                    </div>
                ) : (
                    <div className="dash-routes">
                        {routes.map((route, idx) => {
                            const routeId = route._id || route.id;
                            const stats = getRouteStats(route);
                            const stopCount = route.stopsCount || route.stops?.length || 0;
                            const sourceName = route.sourceName || route.source?.name || 'Unknown';
                            const mode = route.mode || 'single';
                            const vehicleType = route.vehicleType || 'petrol_car';
                            const dateStr = route.createdAt || route.date;

                            return (
                                <div
                                    key={routeId}
                                    className="dash-route-card"
                                    onClick={() => navigate(`/route-results/${routeId}`)}
                                    style={{ animationDelay: `${idx * 0.05}s` }}
                                >
                                    <div className="dash-route-number">{idx + 1}</div>
                                    <div className="dash-route-info">
                                        <div className="dash-route-source">{sourceName}</div>
                                        <div className="dash-route-meta">
                                            <span className="dash-route-tag">{stopCount} stop{stopCount !== 1 ? 's' : ''}</span>
                                            <span className="dash-route-tag">{mode === 'multi' ? '👥 Multi' : '👤 Single'}</span>
                                            <span className="dash-route-tag">{VEHICLE_ICONS[vehicleType] || '🚗'}</span>
                                            <span className="dash-route-tag">{formatDate(dateStr)}</span>
                                        </div>
                                    </div>
                                    <div className="dash-route-stats">
                                        <div className="dash-stat">
                                            <span className="dash-stat-label">Time</span>
                                            <span className="dash-stat-value">{formatDuration(stats.time)}</span>
                                        </div>
                                        {stats.co2 !== null && (
                                            <div className="dash-stat">
                                                <span className="dash-stat-label">CO₂</span>
                                                <span className="dash-stat-value">{formatCO2(stats.co2)}</span>
                                            </div>
                                        )}
                                    </div>
                                    <div className="dash-route-actions">
                                        <button
                                            className="dash-btn-delete"
                                            onClick={(e) => { e.stopPropagation(); handleDelete(routeId); }}
                                            disabled={deletingId === routeId}
                                        >
                                            {deletingId === routeId ? '...' : '✕'}
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
}

export default Dashboard;
