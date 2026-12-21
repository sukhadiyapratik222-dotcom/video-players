import React, { useState } from 'react';
import { useAuth } from '../AuthContext.jsx';

export default function LoginPage({ onSuccess, onGoRegister }) {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await login({ email: email.trim(), password });
      onSuccess(user);
    } catch (err) {
      setError(err.message || 'Invalid email or password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="auth-wrapper">
      <div className="auth-card">
        <div className="auth-head">
          <span className="brand-mark large" aria-hidden="true">
            ▶
          </span>
          <h1>Sign In</h1>
          <p>Sign in with your account to watch videos or manage StreamVault.</p>
        </div>

        <form onSubmit={handleSubmit} className="auth-form">
          {error && <div className="alert error" role="alert">{error}</div>}

          <div className="field">
            <label htmlFor="login-email">Email</label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="login-password">Password</label>
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              placeholder="Enter password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          <button type="submit" className="nav-btn primary full" disabled={submitting}>
            {submitting ? 'Signing in...' : 'Sign In'}
          </button>

          <button type="button" className="link-btn" onClick={onGoRegister}>
            Don&apos;t have an account? Create one
          </button>
        </form>
      </div>
    </section>
  );
}
