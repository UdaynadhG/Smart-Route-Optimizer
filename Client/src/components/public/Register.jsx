import { useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import axios from 'axios'
import { useState } from "react";

function Register() {
    const [passMismatch, setpassMismatch] = useState(false);
    const [serverError, setServerError] = useState("");
    const navigate = useNavigate();
    const {
        register,
        handleSubmit,
        formState: { errors }
    } = useForm();

    async function handleSignUp(e) {
        setServerError("");
        if(e.password !== e.Cpassword){
            setpassMismatch(true);
            setTimeout(() => setpassMismatch(false), 3000);
            return;
        }
        const user = { username: e.username, name: e.name, email: e.email, password: e.password };
        const url = "https://smart-route-optimizer-l72a.onrender.com/user-auth/create-user/";
        try {
            const response = await axios.post(url, user, {
                headers: { "Content-Type": "application/json" },
            });
            console.log(response);
            localStorage.setItem("refreshToken", response.data.refreshToken);
            sessionStorage.setItem("accessToken", response.data.accessToken);
            navigate('/dashboard')
        } catch (err) {
            console.error("Error during SignUp:", err.response?.data || err.message);
            if (err.response?.data?.message) {
                setServerError(err.response.data.message);
                setTimeout(() => setServerError(""), 4000);
            }
        }
    }
    
    return (
        <>
            <form className="form" onSubmit={handleSubmit(handleSignUp)}>
                <input type="text" placeholder="Username" {...register("username", { required: true })}/>
                <input type="text" placeholder="Name" {...register("name", { required: true })}/>
                <input type="email" placeholder="Email" {...register("email", { required: true })}/>
                <input type="password" placeholder="Password" {...register("password", { required: true })}/>
                <input type="password" placeholder="Confirm Password" {...register("Cpassword", { required: true })}/>
                <button className="submit-btn" type="submit">Create Account</button>
            </form>
            {passMismatch && <p style={{ color: '#ff3366', textAlign: 'center', padding: '12px', fontSize: '13px', margin: 0 }}>Confirm password must match password.</p>}
            {serverError && <p style={{ color: '#ff3366', textAlign: 'center', padding: '12px', fontSize: '13px', margin: 0 }}>{serverError}</p>}
        </>
    );
}

export default Register;
