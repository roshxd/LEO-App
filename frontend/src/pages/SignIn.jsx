// Parent sign in and landing screen (Report Section 7.2, Figure 7.1)
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import Icon, { GoogleMark } from '../components/Icons.jsx';
import Lion, { LeoLogo } from '../components/Lion.jsx';
import { useApp } from '../lib/context.jsx';
import { store, MODE, DEMO_EMAIL, DEMO_PASSWORD } from '../lib/store.js';

const FEATURES = [
  { icon: 'mic', title: 'Read aloud', text: 'Speech based tasks' },
  { icon: 'search', title: 'Error analysis', text: 'Reversals, sounds, order' },
  { icon: 'gamepad', title: 'Practice games', text: 'Points, stars, badges' },
];

export default function SignIn() {
  const { user } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const [mode, setMode] = useState('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState(MODE === 'local' ? DEMO_EMAIL : '');
  const [password, setPassword] = useState(MODE === 'local' ? DEMO_PASSWORD : '');
  const [consent, setConsent] = useState(MODE === 'local');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (user) navigate(location.state?.from || '/children', { replace: true });
  }, [user, navigate, location.state]);

  const switchMode = (m) => {
    setMode(m); setError('');
    if (m === 'signup') { setEmail(''); setPassword(''); setConsent(false); }
  };

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (!consent) { setError('Please tick the consent box to continue.'); return; }
    if (mode === 'signup' && password.length < 8) { setError('Use at least 8 characters for the password.'); return; }
    setBusy(true);
    try {
      if (mode === 'signin') await store.signIn(email, password);
      else await store.signUp({ name, email, password });
    } catch (err) {
      setError(err.message?.replace('Firebase: ', '') || 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function google() {
    setError('');
    if (!consent) { setError('Please tick the consent box to continue.'); return; }
    setBusy(true);
    try { await store.signInWithGoogle(); } catch (err) { setError(err.message || 'Google sign in failed.'); } finally { setBusy(false); }
  }

  return (
    <div className="min-h-full grid lg:grid-cols-[1.12fr_1fr] bg-white">
      {/* Left: what LEO does */}
      <section className="order-2 lg:order-1 relative overflow-hidden bg-gradient-to-br from-[#EAF2FB] via-[#EEF6F6] to-[#E4F2EE] px-6 sm:px-12 lg:px-14 pt-8 pb-10 lg:pb-14 flex flex-col">
        <LeoLogo size={34} />
        <div className="mt-10 lg:mt-16 max-w-[540px]">
          <h1 className="text-[30px] sm:text-[38px] lg:text-[42px] leading-[1.12] font-extrabold">
            Reading screening and <br className="hidden lg:block" />practice for children <br className="hidden lg:block" />aged 6 to 12
          </h1>
          <p className="mt-5 text-[16px] sm:text-[17px] leading-relaxed text-ink-soft max-w-[500px]">
            Your child reads a few words and sentences aloud. LEO finds the kind of mistakes made, shows you which skill
            needs work, and suggests practice games.
          </p>
          <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-[480px]">
            {FEATURES.map((f) => (
              <div key={f.title} className="rounded-2xl bg-white/90 border border-white shadow-card p-3.5">
                <span className="grid place-items-center w-9 h-9 rounded-xl bg-teal-50 text-teal-700"><Icon name={f.icon} size={18} /></span>
                <div className="mt-3 text-[14px] font-extrabold text-navy leading-tight">{f.title}</div>
                <div className="text-[12.5px] text-ink-soft mt-0.5 leading-snug">{f.text}</div>
              </div>
            ))}
          </div>
        </div>
        <p className="mt-auto pt-10 lg:pt-16 text-[12.5px] leading-relaxed text-ink-faint max-w-[300px] relative z-10">
          LEO is a screening and learning support tool. It does not replace assessment by a qualified professional.
        </p>
        <Lion size={210} className="hidden sm:block absolute -bottom-12 right-4 lg:right-10" />
      </section>

      {/* Right: sign in */}
      <section className="order-1 lg:order-2 flex items-center justify-center px-6 sm:px-12 py-10">
        <form onSubmit={submit} className="w-full max-w-[380px]" noValidate>
          <h2 className="text-[26px] font-extrabold">{mode === 'signin' ? 'Parent sign in' : 'Create a parent account'}</h2>
          <p className="text-[15px] text-ink-soft mt-1.5">
            {mode === 'signin' ? 'Sign in to manage your child’s profile and results.' : 'One account holds all your children’s profiles and results.'}
          </p>

          <div className="mt-7 space-y-4">
            {mode === 'signup' && (
              <div>
                <label className="label" htmlFor="name">Your name</label>
                <input id="name" className="field" value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" placeholder="Priya S" />
              </div>
            )}
            <div>
              <label className="label" htmlFor="email">Email</label>
              <input id="email" type="email" className="field" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" placeholder="you@example.com" />
            </div>
            <div>
              <label className="label" htmlFor="password">Password</label>
              <input id="password" type="password" className="field" value={password} onChange={(e) => setPassword(e.target.value)} required
                autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} placeholder={mode === 'signup' ? 'At least 8 characters' : ''} />
            </div>
            <label className="flex items-start gap-3 cursor-pointer select-none">
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 w-[18px] h-[18px] accent-teal shrink-0" />
              <span className="text-[13px] leading-snug text-ink-soft">
                I am the parent or guardian and I agree to LEO processing my child’s reading responses for screening and practice.
              </span>
            </label>
          </div>

          {error && <p role="alert" className="mt-4 rounded-xl bg-coral-50 text-coral px-3.5 py-2.5 text-[13.5px] font-bold">{error}</p>}

          <button type="submit" disabled={busy} className="btn-navy w-full mt-5">
            {busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : 'Create account'}
          </button>

          <div className="flex items-center gap-3 my-5 text-[12.5px] text-ink-faint">
            <span className="h-px flex-1 bg-line" /> or <span className="h-px flex-1 bg-line" />
          </div>

          <button type="button" onClick={google} disabled={busy} className="btn-ghost w-full h-11">
            <GoogleMark /> Continue with Google
          </button>

          <p className="text-center text-[14px] text-ink-soft mt-6">
            {mode === 'signin' ? (
              <>New to LEO? <button type="button" onClick={() => switchMode('signup')} className="font-extrabold text-teal-700 hover:underline">Create a parent account</button></>
            ) : (
              <>Already have an account? <button type="button" onClick={() => switchMode('signin')} className="font-extrabold text-teal-700 hover:underline">Sign in</button></>
            )}
          </p>

          {MODE === 'local' && mode === 'signin' && (
            <p className="mt-6 rounded-xl bg-canvas px-3.5 py-2.5 text-[12.5px] text-ink-soft leading-snug">
              Demo mode: the demo parent account is filled in. Data stays in this browser until Firebase is connected.
            </p>
          )}
        </form>
      </section>
    </div>
  );
}
