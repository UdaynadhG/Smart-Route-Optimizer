import { useNavigate } from 'react-router-dom';
import { useRef, useEffect, useState } from 'react';
import './Home.css';

/* ─── Dijkstra Canvas Animation ─── */
export function DijkstraCanvas() {
    const canvasRef = useRef(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        let animationId;
        let nodes = [];
        let edges = [];
        let visited = new Set();
        let queue = [];
        let currentPath = [];
        let shortestPath = [];
        let sourceNode = 0;
        let targetNode = 0;
        let phase = 'exploring'; // exploring, found, reset
        let frameCount = 0;
        let pauseFrames = 0;

        const resize = () => {
            canvas.width = window.innerWidth;
            canvas.height = window.innerHeight;
            generateGraph();
        };

        const generateGraph = () => {
            const w = canvas.width;
            const h = canvas.height;
            const count = Math.floor((w * h) / 25000) + 20;
            nodes = [];
            edges = [];
            visited = new Set();
            queue = [];
            currentPath = [];
            shortestPath = [];
            phase = 'exploring';
            frameCount = 0;
            pauseFrames = 0;

            // Generate random nodes
            for (let i = 0; i < count; i++) {
                nodes.push({
                    x: 60 + Math.random() * (w - 120),
                    y: 60 + Math.random() * (h - 120),
                    dist: Infinity,
                    prev: -1,
                });
            }

            // Generate edges (connect nearby nodes)
            for (let i = 0; i < nodes.length; i++) {
                let connections = 0;
                const sorted = nodes.map((n, idx) => ({
                    idx,
                    d: Math.hypot(n.x - nodes[i].x, n.y - nodes[i].y),
                })).filter(e => e.idx !== i).sort((a, b) => a.d - b.d);

                for (const s of sorted) {
                    if (connections >= 3) break;
                    if (s.d < 250) {
                        const exists = edges.find(e =>
                            (e.from === i && e.to === s.idx) || (e.from === s.idx && e.to === i)
                        );
                        if (!exists) {
                            edges.push({ from: i, to: s.idx, weight: s.d });
                            connections++;
                        }
                    }
                }
            }

            // Pick source and target (far apart)
            sourceNode = 0;
            let maxDist = 0;
            for (let i = 1; i < nodes.length; i++) {
                const d = Math.hypot(nodes[i].x - nodes[0].x, nodes[i].y - nodes[0].y);
                if (d > maxDist) { maxDist = d; targetNode = i; }
            }

            // Init Dijkstra
            nodes[sourceNode].dist = 0;
            queue = [sourceNode];
        };

        const stepDijkstra = () => {
            if (queue.length === 0) { phase = 'found'; return; }
            queue.sort((a, b) => nodes[a].dist - nodes[b].dist);
            const u = queue.shift();
            if (visited.has(u)) return;
            visited.add(u);

            if (u === targetNode) {
                // Reconstruct path
                let cur = targetNode;
                shortestPath = [];
                while (cur !== -1) {
                    shortestPath.unshift(cur);
                    cur = nodes[cur].prev;
                }
                phase = 'found';
                return;
            }

            for (const edge of edges) {
                let neighbor = -1;
                if (edge.from === u) neighbor = edge.to;
                else if (edge.to === u) neighbor = edge.from;
                if (neighbor === -1 || visited.has(neighbor)) continue;

                const alt = nodes[u].dist + edge.weight;
                if (alt < nodes[neighbor].dist) {
                    nodes[neighbor].dist = alt;
                    nodes[neighbor].prev = u;
                    queue.push(neighbor);
                }
            }
        };

        const draw = () => {
            ctx.fillStyle = '#000000';
            ctx.fillRect(0, 0, canvas.width, canvas.height);

            // Draw edges
            for (const edge of edges) {
                const a = nodes[edge.from];
                const b = nodes[edge.to];
                const aVisited = visited.has(edge.from);
                const bVisited = visited.has(edge.to);

                ctx.beginPath();
                ctx.moveTo(a.x, a.y);
                ctx.lineTo(b.x, b.y);

                if (aVisited && bVisited) {
                    ctx.strokeStyle = 'rgba(0, 255, 136, 0.15)';
                    ctx.lineWidth = 1.5;
                } else {
                    ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
                    ctx.lineWidth = 0.5;
                }
                ctx.stroke();
            }

            // Draw shortest path
            if (shortestPath.length > 1) {
                ctx.beginPath();
                ctx.moveTo(nodes[shortestPath[0]].x, nodes[shortestPath[0]].y);
                for (let i = 1; i < shortestPath.length; i++) {
                    ctx.lineTo(nodes[shortestPath[i]].x, nodes[shortestPath[i]].y);
                }
                ctx.strokeStyle = '#00ff88';
                ctx.lineWidth = 3;
                ctx.shadowColor = '#00ff88';
                ctx.shadowBlur = 15;
                ctx.stroke();
                ctx.shadowBlur = 0;
            }

            // Draw nodes
            for (let i = 0; i < nodes.length; i++) {
                const n = nodes[i];
                const isSource = i === sourceNode;
                const isTarget = i === targetNode;
                const isVisited = visited.has(i);
                const isOnPath = shortestPath.includes(i);

                ctx.beginPath();
                const radius = isSource || isTarget ? 6 : isOnPath ? 5 : 3;
                ctx.arc(n.x, n.y, radius, 0, Math.PI * 2);

                if (isSource) {
                    ctx.fillStyle = '#00ff88';
                    ctx.shadowColor = '#00ff88';
                    ctx.shadowBlur = 12;
                } else if (isTarget) {
                    ctx.fillStyle = '#ff3366';
                    ctx.shadowColor = '#ff3366';
                    ctx.shadowBlur = 12;
                } else if (isOnPath) {
                    ctx.fillStyle = '#00ff88';
                    ctx.shadowBlur = 8;
                    ctx.shadowColor = '#00ff88';
                } else if (isVisited) {
                    ctx.fillStyle = 'rgba(0, 255, 136, 0.4)';
                    ctx.shadowBlur = 0;
                } else {
                    ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
                    ctx.shadowBlur = 0;
                }
                ctx.fill();
                ctx.shadowBlur = 0;
            }
        };

        const animate = () => {
            frameCount++;

            if (phase === 'exploring') {
                if (frameCount % 2 === 0) stepDijkstra();
            } else if (phase === 'found') {
                pauseFrames++;
                if (pauseFrames > 180) { // 3 seconds at 60fps
                    generateGraph();
                }
            }

            draw();
            animationId = requestAnimationFrame(animate);
        };

        resize();
        window.addEventListener('resize', resize);
        animate();

        return () => {
            window.removeEventListener('resize', resize);
            cancelAnimationFrame(animationId);
        };
    }, []);

    return <canvas ref={canvasRef} className="dijkstra-canvas" />;
}

/* ─── Home Component ─── */
function Home() {
    const navigate = useNavigate();
    const [isLoggedIn, setIsLoggedIn] = useState(false);

    useEffect(() => {
        const token = sessionStorage.getItem('accessToken') || localStorage.getItem('refreshToken');
        if (token) setIsLoggedIn(true);
    }, []);

    const handleLogout = () => {
        sessionStorage.removeItem('accessToken');
        localStorage.removeItem('refreshToken');
        setIsLoggedIn(false);
    };

    return (
        <div className="home-page">
            <DijkstraCanvas />

            <div className="home-overlay">
                {/* Header */}
                <header className="home-header">
                    <div className="home-logo">
                        <span className="logo-dot"></span>
                        <span className="logo-text">SmartRoute</span>
                    </div>
                    <div className="home-nav">
                        {isLoggedIn ? (
                            <>
                                <button className="nav-btn" onClick={() => navigate('/dashboard')}>Dashboard</button>
                                <button className="nav-btn nav-btn-primary" onClick={handleLogout} style={{ background: '#ff3366', color: '#fff', borderColor: '#ff3366' }}>Log Out</button>
                            </>
                        ) : (
                            <>
                                <button className="nav-btn" onClick={() => navigate('/auth?mode=login')}>Login</button>
                                <button className="nav-btn nav-btn-primary" onClick={() => navigate('/auth?mode=register')}>Sign Up</button>
                            </>
                        )}
                    </div>
                </header>

                {/* Hero */}
                <div className="home-hero">
                    <p className="hero-tag">INTELLIGENT ROUTE OPTIMIZATION</p>
                    <h1 className="hero-title">Routes that<br/><span className="hero-accent">think for you.</span></h1>
                    <p className="hero-desc">
                        Auto-prioritizes stops using deadlines and place categories.
                        Splits routes across drivers. Compares carbon footprint.
                        No manual priority setting required.
                    </p>
                    <div className="hero-actions">
                        {isLoggedIn ? (
                            <button className="btn-primary" onClick={() => navigate('/dashboard')}>Go to Dashboard</button>
                        ) : (
                            <>
                                <button className="btn-primary" onClick={() => navigate('/auth?mode=register')}>Get Started</button>
                                <button className="btn-outline" onClick={() => navigate('/auth?mode=login')}>Login →</button>
                            </>
                        )}
                    </div>
                </div>

                {/* Features */}
                <div className="home-features">
                    <div className="feature">
                        <div className="feature-indicator"></div>
                        <h3>Auto-Priority</h3>
                        <p>System determines visit order from deadlines, categories, and travel time.</p>
                    </div>
                    <div className="feature">
                        <div className="feature-indicator"></div>
                        <h3>Multi-Driver</h3>
                        <p>K-Means clustering splits stops across your team geographically.</p>
                    </div>
                    <div className="feature">
                        <div className="feature-indicator"></div>
                        <h3>Carbon Aware</h3>
                        <p>Compare fastest vs greenest route with real CO₂ + elevation data.</p>
                    </div>
                </div>
            </div>
        </div>
    );
}

export default Home;
