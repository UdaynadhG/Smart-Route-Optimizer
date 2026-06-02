import './RouteBuilder.css';
import { useNavigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import axios from 'axios';

/* ─── Category Helpers ─── */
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

const getCategoryColor = (categoryClass) => {
    const colors = {
        amenity: '#00ff88',
        healthcare: '#ff3366',
        education: '#00cc6a',
        office: '#ffaa00',
        leisure: '#00ff88',
        aeroway: '#00cc6a',
        shop: '#ff3366',
        place: '#888',
    };
    return colors[categoryClass] || '#888';
};

/* ─── Vehicle Options ─── */
const VEHICLE_TYPES = [
    { value: 'petrol_car', label: 'Petrol Car', icon: '⛽' },
    { value: 'diesel_car', label: 'Diesel Car', icon: '🛢️' },
    { value: 'electric_vehicle', label: 'Electric Vehicle', icon: '🔋' },
    { value: 'motorcycle', label: 'Motorcycle', icon: '🏍️' },
    { value: 'delivery_van', label: 'Delivery Van', icon: '🚐' },
];

/* ─── AddressAutocomplete ─── */
const AddressAutocomplete = ({ placeholder, value, onChange, onSelect, inputClass }) => {
    const [suggestions, setSuggestions] = useState([]);
    const [showDropdown, setShowDropdown] = useState(false);

    useEffect(() => {
        const timer = setTimeout(async () => {
            if (value.length > 2 && showDropdown) {
                try {
                    const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(value)}&addressdetails=1`;
                    const res = await axios.get(url);
                    setSuggestions(res.data);
                } catch (err) {
                    console.error('Geocoding error:', err);
                }
            } else {
                setSuggestions([]);
            }
        }, 500);
        return () => clearTimeout(timer);
    }, [value, showDropdown]);

    const handleSelect = (place) => {
        onSelect({
            name: place.display_name.split(',')[0],
            lat: parseFloat(place.lat),
            lng: parseFloat(place.lon),
            category: place.type || 'general',
            categoryClass: place.class || 'place',
        });
        setSuggestions([]);
        setShowDropdown(false);
    };

    return (
        <div className="autocomplete-wrapper">
            <input
                className={`rb-input ${inputClass || ''}`}
                type="text"
                placeholder={placeholder}
                value={value}
                onChange={(e) => {
                    onChange(e.target.value);
                    setShowDropdown(true);
                }}
                onFocus={() => setShowDropdown(true)}
                autoComplete="off"
            />
            {suggestions.length > 0 && showDropdown && (
                <ul className="autocomplete-dropdown">
                    {suggestions.map((place) => (
                        <li
                            key={place.place_id}
                            className="autocomplete-item"
                            onClick={() => handleSelect(place)}
                        >
                            <span className="autocomplete-icon">{getCategoryIcon(place.type)}</span>
                            <span className="autocomplete-text">{place.display_name}</span>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
};

/* ─── RouteBuilder Component ─── */
function RouteBuilder() {
    const navigate = useNavigate();

    /* Step tracking: 1=Mode+Drivers, 2=Stops, 3=Vehicle+Optimize */
    const [currentStep, setCurrentStep] = useState(1);

    /* Step 1: Mode + Drivers (Source included here) */
    const [driverMode, setDriverMode] = useState('single');
    const [driverCount, setDriverCount] = useState(2);
    const [drivers, setDrivers] = useState([]);
    
    // Single driver source
    const [startPoint, setStartPoint] = useState('');
    const [startCoords, setStartCoords] = useState({ lat: null, lng: null });

    /* Step 2: Stops */
    const [stopPoint, setStopPoint] = useState('');
    const [stopCoords, setStopCoords] = useState({ lat: null, lng: null });
    const [stopCategory, setStopCategory] = useState('general');
    const [stopCategoryClass, setStopCategoryClass] = useState('place');
    const [stopDeadline, setStopDeadline] = useState('');
    const [stops, setStops] = useState([]);

    /* Step 3: Vehicle & Optimization */
    const [vehicleType, setVehicleType] = useState('petrol_car');
    const [optimizeFor, setOptimizeFor] = useState('compare');

    /* UI state */
    const [isOptimizing, setIsOptimizing] = useState(false);
    const [error, setError] = useState('');

    /* Initialize driver array when count changes */
    useEffect(() => {
        if (driverMode === 'multi') {
            setDrivers(prev => {
                const arr = [];
                for (let i = 0; i < driverCount; i++) {
                    arr.push(prev[i] || { name: `Driver ${i + 1}`, locationText: '', startLat: null, startLng: null });
                }
                return arr;
            });
        }
    }, [driverCount, driverMode]);

    /* ─── Handlers ─── */
    const handleSourceSelect = (data) => {
        setStartPoint(data.name);
        setStartCoords({ lat: data.lat, lng: data.lng });
    };

    const handleStopSelect = (data) => {
        setStopPoint(data.name);
        setStopCoords({ lat: data.lat, lng: data.lng });
        setStopCategory(data.category);
        setStopCategoryClass(data.categoryClass);
    };

    const addStop = () => {
        if (!stopPoint || !stopCoords.lat) {
            setError('Please select a valid stop from the suggestions.');
            return;
        }
        const duplicate = stops.find(s => s.name === stopPoint);
        if (duplicate) {
            setError('This stop has already been added.');
            return;
        }
        const id = Date.now().toString(36) + Math.random().toString(36).substring(2, 8);
        const newStop = {
            id,
            name: stopPoint,
            lat: stopCoords.lat,
            lng: stopCoords.lng,
            category: stopCategory,
            categoryClass: stopCategoryClass,
            deadline: stopDeadline || null,
        };
        setStops(prev => [...prev, newStop]);
        setStopPoint('');
        setStopCoords({ lat: null, lng: null });
        setStopCategory('general');
        setStopCategoryClass('place');
        setStopDeadline('');
        setError('');
    };

    const removeStop = (id) => {
        setStops(prev => prev.filter(s => s.id !== id));
    };

    const updateDriverLocation = (index, data) => {
        setDrivers(prev => {
            const arr = [...prev];
            arr[index] = {
                ...arr[index],
                locationText: data.name,
                startLat: data.lat,
                startLng: data.lng,
            };
            return arr;
        });
    };

    const canProceedStep1 = () => {
        if (driverMode === 'single') {
            return startCoords.lat !== null;
        }
        return drivers.every(d => d.startLat !== null);
    };

    const canProceedStep2 = () => {
        return stops.length > 0;
    };

    const handleOptimize = async () => {
        /* Validation */
        if (driverMode === 'single' && !startCoords.lat) {
            setError('Please set a starting point first.');
            setCurrentStep(1);
            return;
        }
        if (driverMode === 'multi' && drivers.some(d => !d.startLat)) {
            setError('Please set a starting location for every driver.');
            setCurrentStep(1);
            return;
        }
        if (stops.length === 0) {
            setError('Please add at least one stop.');
            setCurrentStep(2);
            return;
        }

        setError('');
        setIsOptimizing(true);

        const payload = {
            // For single driver, we pass the single source. 
            // For multi-driver, the backend routeService handles driver start locations.
            // We pass the first driver's location as 'source' to satisfy schema if needed.
            source: driverMode === 'single' 
                ? { name: startPoint, lat: startCoords.lat, lng: startCoords.lng }
                : { name: drivers[0].locationText, lat: drivers[0].startLat, lng: drivers[0].startLng },
            stops: stops.map(s => ({
                name: s.name,
                lat: s.lat,
                lng: s.lng,
                category: s.category,
                categoryClass: s.categoryClass,
                deadline: s.deadline,
            })),
            mode: driverMode,
            driverCount: driverMode === 'single' ? 1 : driverCount,
            drivers: driverMode === 'single'
                ? [{ name: startPoint, startLat: startCoords.lat, startLng: startCoords.lng }]
                : drivers.map(d => ({ name: d.locationText || d.name, startLat: d.startLat, startLng: d.startLng })),
            vehicleType,
            optimizeFor,
        };

        const url = 'https://smart-route-optimizer-l72a.onrender.com/api/routes/optimize';

        try {
            const response = await axios.post(url, payload, {
                headers: {
                    Authorization: `Bearer ${sessionStorage.getItem('accessToken')}`,
                    'Content-Type': 'application/json',
                },
            });
            if (response.data.routeId) {
                navigate(`/route-results/${response.data.routeId}`);
            }
        } catch (err) {
            if (err.response?.status === 401 || err.response?.status === 403) {
                try {
                    const refreshToken = localStorage.getItem('refreshToken');
                    if (!refreshToken) {
                        navigate('/auth?mode=login');
                        return;
                    }
                    const refreshRes = await axios.post('https://smart-route-optimizer-l72a.onrender.com/user-auth/token', { token: refreshToken });
                    sessionStorage.setItem('accessToken', refreshRes.data.accessToken);

                    const retryRes = await axios.post(url, payload, {
                        headers: {
                            Authorization: `Bearer ${refreshRes.data.accessToken}`,
                            'Content-Type': 'application/json',
                        },
                    });
                    if (retryRes.data.routeId) {
                        navigate(`/route-results/${retryRes.data.routeId}`);
                    }
                } catch (refreshErr) {
                    navigate('/auth?mode=login');
                    alert('Session expired. Please login again.');
                }
            } else {
                setError(err.response?.data?.message || 'Optimization failed. Please try again.');
                console.error(err);
            }
        } finally {
            setIsOptimizing(false);
        }
    };

    const handleLogOut = async () => {
        const refreshToken = localStorage.getItem('refreshToken');
        try {
            await axios.delete('https://smart-route-optimizer-l72a.onrender.com/user-auth/logout', {
                data: { token: refreshToken },
            });
            localStorage.removeItem('refreshToken');
            sessionStorage.removeItem('accessToken');
            navigate('/');
        } catch (err) {
            console.error('Logout failed:', err.response?.data || err.message);
        }
    };

    const stepTitles = ['Mode', 'Stops', 'Optimize'];

    return (
        <div className="rb-page">
            {/* ─── Header ─── */}
            <header className="rb-header">
                <div className="rb-logo" onClick={() => navigate('/')}>
                    <span style={{ width: 10, height: 10, background: '#00ff88', borderRadius: '50%', display: 'inline-block', boxShadow: '0 0 8px #00ff88' }}></span>
                    <span>SmartRoute</span>
                </div>
                <div className="rb-header-actions">
                    <button className="rb-btn-ghost" onClick={() => navigate('/dashboard')}>Dashboard</button>
                    <button className="rb-btn-logout" onClick={handleLogOut}>LogOut</button>
                </div>
            </header>

            {/* ─── Step Indicators ─── */}
            <div className="rb-steps">
                {stepTitles.map((title, i) => (
                    <div key={i} className="rb-step-item">
                        <div
                            className={`rb-step-circle ${currentStep > i + 1 ? 'completed' : ''} ${currentStep === i + 1 ? 'active' : ''}`}
                            onClick={() => {
                                if (i + 1 <= currentStep) setCurrentStep(i + 1);
                            }}
                        >
                            {currentStep > i + 1 ? '✓' : i + 1}
                        </div>
                        <span className={`rb-step-label ${currentStep === i + 1 ? 'active' : ''}`}>{title}</span>
                        {i < stepTitles.length - 1 && <div className={`rb-step-line ${currentStep > i + 1 ? 'completed' : ''}`} />}
                    </div>
                ))}
            </div>

            {/* ─── Main Content ─── */}
            <div className="rb-content">
                {error && (
                    <div className="rb-error">
                        <span>⚠️</span> {error}
                    </div>
                )}

                {/* ═══ Step 1: Mode + Drivers ═══ */}
                {currentStep === 1 && (
                    <div className="rb-card fade-in">
                        <div className="rb-card-header">
                            <span className="rb-card-icon">🚗</span>
                            <h2>Driver Mode & Starting Locations</h2>
                        </div>
                        <p className="rb-card-desc">Choose single or multi-driver route splitting and set starting points.</p>

                        <div className="rb-card-body">
                            <div className="rb-driver-toggle">
                                <button
                                    className={`rb-toggle-btn ${driverMode === 'single' ? 'active' : ''}`}
                                    onClick={() => setDriverMode('single')}
                                >
                                    👤 Single Driver
                                </button>
                                <button
                                    className={`rb-toggle-btn ${driverMode === 'multi' ? 'active' : ''}`}
                                    onClick={() => setDriverMode('multi')}
                                >
                                    👥 Multi-Driver
                                </button>
                            </div>

                            {driverMode === 'single' && (
                                <div className="rb-single-driver-section slide-in-down" style={{ marginTop: '24px' }}>
                                    <label className="rb-label">Starting Point</label>
                                    <AddressAutocomplete
                                        placeholder="Search for your starting location..."
                                        value={startPoint}
                                        onChange={(val) => setStartPoint(val)}
                                        onSelect={handleSourceSelect}
                                    />
                                    {startCoords.lat && (
                                        <div className="rb-coords-badge">
                                            📌 {startCoords.lat.toFixed(4)}, {startCoords.lng.toFixed(4)}
                                        </div>
                                    )}
                                </div>
                            )}

                            {driverMode === 'multi' && (
                                <div className="rb-multi-driver-section slide-in-down" style={{ marginTop: '24px' }}>
                                    <div className="rb-driver-count">
                                        <label className="rb-label">Number of Drivers</label>
                                        <div className="rb-count-selector">
                                            {[2, 3, 4, 5].map(n => (
                                                <button
                                                    key={n}
                                                    className={`rb-count-btn ${driverCount === n ? 'active' : ''}`}
                                                    onClick={() => setDriverCount(n)}
                                                >
                                                    {n}
                                                </button>
                                            ))}
                                        </div>
                                    </div>

                                    {drivers.map((driver, i) => (
                                        <div key={i} className="rb-driver-input-card">
                                            <div className="rb-driver-label">
                                                <span className="rb-driver-avatar" style={{ background: ['#00ff88', '#ff3366', '#ffaa00', '#00cc6a', '#ff6644'][i] }}>
                                                    {i + 1}
                                                </span>
                                                <span>{driver.name}</span>
                                            </div>
                                            <AddressAutocomplete
                                                placeholder={`Starting location for ${driver.name}...`}
                                                value={driver.locationText || ''}
                                                onChange={(val) => {
                                                    setDrivers(prev => {
                                                        const arr = [...prev];
                                                        arr[i] = { ...arr[i], locationText: val };
                                                        return arr;
                                                    });
                                                }}
                                                onSelect={(data) => updateDriverLocation(i, data)}
                                            />
                                            {driver.startLat && (
                                                <div className="rb-coords-badge small">
                                                    📌 {driver.startLat.toFixed(4)}, {driver.startLng.toFixed(4)}
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}

                            <div className="rb-nav-buttons">
                                <div></div>
                                <button
                                    className="rb-btn-primary"
                                    onClick={() => { setError(''); setCurrentStep(2); }}
                                    disabled={!canProceedStep1()}
                                >
                                    Continue to Stops →
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* ═══ Step 2: Stops ═══ */}
                {currentStep === 2 && (
                    <div className="rb-card fade-in">
                        <div className="rb-card-header">
                            <span className="rb-card-icon">📍</span>
                            <h2>Add Stops</h2>
                        </div>
                        <p className="rb-card-desc">Add destinations to visit.</p>

                        <div className="rb-card-body">
                            {/* Add Stops */}
                            <label className="rb-label">Search Stop</label>
                            <AddressAutocomplete
                                placeholder="Search for a stop..."
                                value={stopPoint}
                                onChange={(val) => setStopPoint(val)}
                                onSelect={handleStopSelect}
                            />

                            {stopCoords.lat && (
                                <div className="rb-stop-meta">
                                    <span className="rb-category-badge" style={{ background: getCategoryColor(stopCategoryClass) }}>
                                        {getCategoryIcon(stopCategory)} {getCategoryLabel(stopCategory)}
                                    </span>
                                </div>
                            )}

                            <div className="rb-deadline-row">
                                <label className="rb-label">Must arrive by (optional)</label>
                                <input
                                    type="datetime-local"
                                    className="rb-input rb-datetime"
                                    value={stopDeadline}
                                    onChange={(e) => setStopDeadline(e.target.value)}
                                />
                            </div>

                            <button className="rb-btn-secondary" onClick={addStop}>
                                + Add Stop
                            </button>

                            {/* Added Stops List */}
                            {stops.length > 0 && (
                                <div className="rb-stops-list">
                                    <h4 className="rb-stops-title">Added Stops ({stops.length})</h4>
                                    {stops.map((stop, idx) => (
                                        <div key={stop.id} className="rb-stop-card">
                                            <div className="rb-stop-number">{idx + 1}</div>
                                            <div className="rb-stop-details">
                                                <div className="rb-stop-name">{stop.name}</div>
                                                <div className="rb-stop-badges">
                                                    <span className="rb-category-badge-sm" style={{ background: getCategoryColor(stop.categoryClass) }}>
                                                        {getCategoryIcon(stop.category)} {getCategoryLabel(stop.category)}
                                                    </span>
                                                    {stop.deadline && (
                                                        <span className="rb-deadline-badge">
                                                            🕐 {new Date(stop.deadline).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                            <button className="rb-btn-remove" onClick={() => removeStop(stop.id)}>✕</button>
                                        </div>
                                    ))}
                                </div>
                            )}

                            <div className="rb-nav-buttons">
                                <button className="rb-btn-ghost" onClick={() => setCurrentStep(1)}>← Back</button>
                                <button className="rb-btn-primary" onClick={() => setCurrentStep(3)} disabled={!canProceedStep2()}>
                                    Continue to Optimize →
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* ═══ Step 3: Vehicle & Optimization ═══ */}
                {currentStep === 3 && (
                    <div className="rb-card fade-in">
                        <div className="rb-card-header">
                            <span className="rb-card-icon">⚙️</span>
                            <h2>Vehicle & Optimization</h2>
                        </div>
                        <p className="rb-card-desc">Select your vehicle and optimization preference.</p>

                        <div className="rb-card-body">
                            {/* Vehicle Type */}
                            <div className="rb-section">
                                <label className="rb-label">Vehicle Type</label>
                                <div className="rb-vehicle-grid">
                                    {VEHICLE_TYPES.map(v => (
                                        <button
                                            key={v.value}
                                            className={`rb-vehicle-card ${vehicleType === v.value ? 'active' : ''}`}
                                            onClick={() => setVehicleType(v.value)}
                                        >
                                            <span className="rb-vehicle-icon">{v.icon}</span>
                                            <span className="rb-vehicle-label">{v.label}</span>
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Optimization Mode */}
                            <div className="rb-section">
                                <label className="rb-label">Optimization Mode</label>
                                <div className="rb-optimize-grid">
                                    <button
                                        className={`rb-opt-card ${optimizeFor === 'fastest' ? 'active' : ''}`}
                                        onClick={() => setOptimizeFor('fastest')}
                                    >
                                        <span className="rb-opt-icon">⚡</span>
                                        <span className="rb-opt-title">Fastest</span>
                                        <span className="rb-opt-desc">Minimize time</span>
                                    </button>
                                    <button
                                        className={`rb-opt-card ${optimizeFor === 'greenest' ? 'active' : ''}`}
                                        onClick={() => setOptimizeFor('greenest')}
                                    >
                                        <span className="rb-opt-icon">🌱</span>
                                        <span className="rb-opt-title">Greenest</span>
                                        <span className="rb-opt-desc">Minimize CO₂</span>
                                    </button>
                                    <button
                                        className={`rb-opt-card ${optimizeFor === 'compare' ? 'active' : ''}`}
                                        onClick={() => setOptimizeFor('compare')}
                                    >
                                        <span className="rb-opt-icon">🔀</span>
                                        <span className="rb-opt-title">Compare</span>
                                        <span className="rb-opt-desc">Both routes</span>
                                    </button>
                                </div>
                            </div>

                            {/* Summary */}
                            <div className="rb-summary">
                                <h4>Route Summary</h4>
                                <div className="rb-summary-grid">
                                    <div className="rb-summary-item">
                                        <span className="rb-summary-label">Mode</span>
                                        <span className="rb-summary-value">{driverMode === 'single' ? 'Single Driver' : `Multi (${driverCount} Drivers)`}</span>
                                    </div>
                                    <div className="rb-summary-item">
                                        <span className="rb-summary-label">Stops</span>
                                        <span className="rb-summary-value">{stops.length}</span>
                                    </div>
                                    <div className="rb-summary-item">
                                        <span className="rb-summary-label">Vehicle</span>
                                        <span className="rb-summary-value">{VEHICLE_TYPES.find(v => v.value === vehicleType)?.icon} {VEHICLE_TYPES.find(v => v.value === vehicleType)?.label}</span>
                                    </div>
                                </div>
                            </div>

                            <div className="rb-nav-buttons">
                                <button className="rb-btn-ghost" onClick={() => setCurrentStep(2)}>← Back</button>
                                <button
                                    className="rb-btn-optimize"
                                    onClick={handleOptimize}
                                    disabled={isOptimizing}
                                >
                                    {isOptimizing ? (
                                        <span className="rb-spinner-text">
                                            <span className="rb-spinner"></span> Optimizing...
                                        </span>
                                    ) : (
                                        '🚀 Optimize Route'
                                    )}
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}

export default RouteBuilder;
