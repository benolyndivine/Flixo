import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNavigate, Link } from 'react-router-dom';
import { Lock, Mail, ArrowRight, Eye, EyeOff } from 'lucide-react';
import logo from '../assets/logos/logo.png';

const Signup = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const { signup, loginWithGoogle } = useAuth();
  const navigate = useNavigate();

  const handleSignup = async (e) => {
    e.preventDefault();
    setError('');

    if (password !== confirmPassword) {
      return setError('Passwords do not match');
    }

    if (password.length < 6) {
      return setError('Password must be at least 6 characters long.');
    }

    try {
      setLoading(true);
      await signup(email, password);
      navigate('/');
    } catch (err) {
      console.error('Signup Error:', err);
      const friendlyMessage = err?.message
        ? err.message.replace('Firebase: ', '')
        : 'Failed to create an account.';
      setError(friendlyMessage);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignup = async () => {
    setError('');
    setLoading(true);

    try {
      await loginWithGoogle();
      navigate('/');
    } catch (err) {
      if (
        err?.code === 'auth/cancelled-popup-request' ||
        err?.code === 'auth/popup-closed-by-user'
      ) {
        setLoading(false);
        return;
      }
      console.error('Google Sign-Up Error:', err);
      setError('Google Sign-Up failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex flex-col justify-center min-h-[85vh] px-6 py-8 overflow-hidden z-20">
      
      {/* Background Glow */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-64 h-64 bg-red-600/20 rounded-full blur-[100px] -z-10 pointer-events-none" />

      {/* Header Section */}
      <div className="flex flex-col items-center mb-8 text-center mt-[-20px]">
        <img 
          src={logo} 
          alt="Flixo Logo" 
          className="w-16 h-16 object-contain drop-shadow-[0_0_15px_rgba(239,68,68,0.6)] mb-4" 
        />
        <h1 className="text-3xl font-black text-white tracking-wide">
          Create <span className="bg-gradient-to-r from-red-500 to-amber-500 bg-clip-text text-transparent">Account</span>
        </h1>
        <p className="text-xs text-neutral-400 mt-2 font-medium">Join Flixo to stream unlimited movies & shows</p>
      </div>

      {error && (
        <div className="bg-red-950/50 border border-red-600/50 text-red-400 text-xs p-3 rounded-xl mb-4 text-center backdrop-blur-sm">
          {error}
        </div>
      )}

      {/* Google Sign-Up Button */}
      <button
        type="button"
        onClick={handleGoogleSignup}
        disabled={loading}
        className="w-full bg-neutral-900/60 backdrop-blur-md hover:bg-neutral-800 border border-neutral-700/50 text-white font-semibold py-3.5 rounded-xl text-xs flex items-center justify-center gap-3 mb-5 active:scale-95 transition-all shadow-lg cursor-pointer disabled:opacity-50 z-30"
      >
        <svg className="w-4 h-4" viewBox="0 0 24 24">
          <path fill="#EA4335" d="M12 5c1.6 0 3 .6 4.1 1.6l3.1-3.1C17.3 1.7 14.8 1 12 1 7.5 1 3.7 3.6 1.9 7.3l3.7 2.9C6.5 7.2 9 5 12 5z" />
          <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.7l3.7 2.9c2.2-2 3.7-5 3.7-8.8z" />
          <path fill="#FBBC05" d="M5.6 14.8c-.2-.7-.4-1.5-.4-2.3s.2-1.6.4-2.3L1.9 7.3C.7 9.7 0 12.3 0 15s.7 5.3 1.9 7.7l3.7-2.9z" />
          <path fill="#34A853" d="M12 23c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3 0-5.5-2.2-6.4-5.2L1.9 16C3.7 19.7 7.5 23 12 23z" />
        </svg>
        <span>{loading ? 'Processing...' : 'Sign up with Google'}</span>
      </button>

      {/* Divider */}
      <div className="flex items-center mb-5">
        <div className="flex-1 border-t border-neutral-800" />
        <span className="px-4 text-[10px] text-neutral-500 font-bold tracking-widest">OR</span>
        <div className="flex-1 border-t border-neutral-800" />
      </div>

      {/* Form Section */}
      <form onSubmit={handleSignup} className="space-y-3.5">
        
        {/* Email Input */}
        <div className="relative flex items-center">
          <Mail className="w-4 h-4 text-neutral-400 absolute left-4 z-10 pointer-events-none" />
          <input 
            type="email" 
            placeholder="Email Address" 
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="w-full bg-neutral-900/80 border border-neutral-800 rounded-xl py-3.5 pl-12 pr-4 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600 transition-all shadow-inner"
          />
        </div>

        {/* Create Password Input */}
        <div className="relative flex items-center">
          <Lock className="w-4 h-4 text-neutral-400 absolute left-4 z-10 pointer-events-none" />
          <input 
            type={showPassword ? 'text' : 'password'} 
            placeholder="Create Password (6+ chars)" 
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            className="w-full bg-neutral-900/80 border border-neutral-800 rounded-xl py-3.5 pl-12 pr-11 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600 transition-all shadow-inner"
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            className="absolute right-4 text-neutral-400 hover:text-white transition-colors cursor-pointer z-10"
          >
            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>

        {/* Confirm Password Input */}
        <div className="relative flex items-center">
          <Lock className="w-4 h-4 text-neutral-400 absolute left-4 z-10 pointer-events-none" />
          <input 
            type={showConfirmPassword ? 'text' : 'password'} 
            placeholder="Confirm Password" 
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
            className="w-full bg-neutral-900/80 border border-neutral-800 rounded-xl py-3.5 pl-12 pr-11 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600 transition-all shadow-inner"
          />
          <button
            type="button"
            onClick={() => setShowConfirmPassword(!showConfirmPassword)}
            className="absolute right-4 text-neutral-400 hover:text-white transition-colors cursor-pointer z-10"
          >
            {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>

        <button 
          type="submit" 
          disabled={loading}
          className="w-full bg-gradient-to-r from-red-600 to-red-700 hover:from-red-500 hover:to-red-600 text-white font-bold py-3.5 rounded-xl text-xs flex items-center justify-center gap-2 active:scale-95 transition-all shadow-[0_0_20px_rgba(220,38,38,0.3)] mt-2 cursor-pointer disabled:opacity-50"
        >
          <span>{loading ? 'Creating Account...' : 'Create Flixo Account'}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </form>

      {/* Link to Switch to Login Page */}
      <div className="flex items-center justify-center gap-1.5 mt-8 text-xs text-neutral-400 z-30">
        <span>Already have an account?</span>
        <Link 
          to="/login" 
          className="text-red-500 font-bold hover:text-red-400 transition-colors cursor-pointer underline"
        >
          Sign in
        </Link>
      </div>

    </div>
  );
};

export default Signup;