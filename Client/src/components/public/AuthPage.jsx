import { useState, useEffect } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import Login from "./Login";
import Register from "./Register";
import { DijkstraCanvas } from "./Home";
import './Login.css'

function AuthPage() {
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();

    const mode = searchParams.get("mode");
    const [isLogin, setIsLogin] = useState(mode !== "register");

    useEffect(() => {
        setIsLogin(mode !== "register");
    }, [mode]);

    return (
        <div className="container-login">
            {/* Blurred Dijkstra Background */}
            <div style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', zIndex: 0, filter: 'blur(10px)', opacity: 0.7, pointerEvents: 'none' }}>
                <DijkstraCanvas />
            </div>

            {/* LOGO */}
            <div
                className="logo-section"
                onClick={() => navigate("/")}
                style={{ cursor: "pointer", zIndex: 10, position: 'relative' }}
            >
                <span style={{ width: 10, height: 10, background: '#00ff88', borderRadius: '50%', display: 'inline-block', boxShadow: '0 0 8px #00ff88' }}></span>
                <span className="app-name">SmartRoute</span>
            </div>

            <div className="box" style={{ position: 'relative', zIndex: 10 }}>
                <div className="head">
                    <button
                        className={isLogin ? "tab active" : "tab"}
                        onClick={() => navigate("/auth?mode=login")}
                    >
                        LOGIN
                    </button>

                    <button
                        className={!isLogin ? "tab active" : "tab"}
                        onClick={() => navigate("/auth?mode=register")}
                    >
                        SIGN UP
                    </button>
                </div>

                {isLogin ? <Login /> : <Register />}
            </div>
        </div>
    );
}

export default AuthPage;