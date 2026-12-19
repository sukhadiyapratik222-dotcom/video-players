import React, { useEffect, useState } from 'react';
import { checkAdminSetup, createFirstAdmin, loginAdmin } from '../api.js';

export default function LoginPage({ onSuccess, onBackHome }) {
  const [checking, setChecking] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  useEffect(() => {
    let active = true;
    checkAdminSetup()
      .then((res) => {
        if (active) setNeedsSetup(Boolean(res.needs_setup));
      })
      .catch((err) => {
        if (active) {
          setError(
            err.message ||
              'Could not verify setup status. Make sure database/admin_auth.sql is imported in phpMyAdmin.'
          );
        }
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setInfo('');

    if (needsSetup) {
      if (password.length < 8) {
        setError('Password must be at least 8 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (needsSetup) {
        await createFirstAdmin(username.trim(), password);
        setNeedsSetup(false);
        setConfirmPassword('');
        setInfo('Admin account created! Signing you in...');
      }
      const session = await loginAdmin(username.trim(), password);
      onSuccess(session);
    } catch (err) {
      setError(err.message || 'Authentication failed.');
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
          <h1>{needsSetup ? 'Create Admin Account' : 'Admin Login'}</h1>
          <p>
            {needsSetup
              ? 'First-time setup: create your admin login. This setup locks permanently once created.'
              : 'Sign in to upload videos and manage folders. Sessions stay valid for 24 hours.'}
          </p>
        </div>

        {checking ? (
          <div className="auth-loading">
            <div className="spinner" />
            <span>Checking admin setup...</span>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="auth-form">
            {error && <div className="alert error">{error}</div>}
            {info && <div className="alert success">{info}</div>}

            <div className="field">
              <label htmlFor="login-username">Username</label>
              <input
                id="login-username"
                type="text"
                autoComplete="username"
                placeholder="e.g. admin"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="login-password">Password</label>
              <input
                id="login-password"
                type="password"
                autoComplete={needsSetup ? 'new-password' : 'current-password'}
                placeholder={needsSetup ? 'Minimum 8 characters' : 'Enter password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            {needsSetup && (
              <div className="field">
                <label htmlFor="login-confirm">Confirm Password</label>
                <input
                  id="login-confirm"
                  type="password"
                  autoComplete="new-password"
                  placeholder="Re-enter password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
              </div>
            )}

            <button type="submit" className="nav-btn primary full" disabled={submitting}>
              {submitting
                ? 'Please wait...'
                : needsSetup
                  ? 'Create Admin & Sign In'
                  : 'Sign In (24h Session)'}
            </button>

            <button type="button" className="link-btn" onClick={onBackHome}>
              ← Back to Video Player
            </button>
          </form>
        )}
      </div>
    </section>
  );
}
