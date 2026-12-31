import { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { login } from '../../services/authentication/authApiClient';
import { isAuthNetworkError } from '../../services/http/apiResponse';
import { startSession } from '../../services/authentication/sessionState';
import { loginReturnTo } from '../../services/authentication/authRedirect';
import { useSessionGuard } from '../../hooks/authentication/useSession';
import AuthForm, { AuthField, AuthLink } from '../../components/app-core/AuthForm';

export default function Login({ showSnackbar }) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const navigate = useNavigate();
  const isCurrentSession = useSessionGuard({ trackLocation: true });
  const location = useLocation();
  const returnTo = loginReturnTo(new URLSearchParams(location.search).get('next'));

  useEffect(() => {
    const raw = sessionStorage.getItem('pendingSnackbar');
    if (!raw) return;

    sessionStorage.removeItem('pendingSnackbar');

    if (typeof showSnackbar !== 'function') return;

    try {
      const payload = JSON.parse(raw);
      const severity = payload?.severity || 'error';
      const message = payload?.message || 'Please sign in again.';
      showSnackbar(severity, message);
    } catch (_err) {
      showSnackbar('error', 'Please sign in again.');
    }
  }, [showSnackbar]);

  const handleLogin = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    let acceptedResponse = false;
    try {
      const data = await login({ email: email.trim(), password });
      if (!isCurrentSession()) return;
      acceptedResponse = true;
      startSession(data);

      const welcomeName =
        data?.username ||
        data?.email?.split?.('@')?.[0] ||
        email.trim().split?.('@')?.[0] ||
        'there';
      showSnackbar('success', `Welcome ${welcomeName}!`);

      navigate(returnTo || '/', { replace: true });
    } catch (err) {
      // A session storage failure can also advance the session version.
      if (!acceptedResponse && !isCurrentSession()) return;
      showSnackbar('error', isAuthNetworkError(err) ? 'Network error :(' : 'Sign-in failed.');
      console.error(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthForm
      ruled
      title="Sign in"
      onSubmit={handleLogin}
      isSubmitting={isSubmitting}
      submitLabel={isSubmitting ? 'Signing in…' : 'Sign in'}
      footer={
        <>
          <AuthLink to="/forgot-password">Forgot password?</AuthLink>
          {' | '}
          <AuthLink to="/register">Create account</AuthLink>
        </>
      }
    >
      <AuthField
        label="Email"
        type="email"
        name="email"
        autoComplete="username"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      <AuthField
        label="Password"
        type="password"
        name="password"
        autoComplete="current-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
    </AuthForm>
  );
}
