import { useState } from "react";
import { signInWithEmailAndPassword } from "firebase/auth";
import { auth, friendlyError } from "@authent/auth.js";
import { authStyles as s } from "../../styles/themeStyles.js";
import {
  AuthCard,
  FinishSetup,
  GoogleButton,
  OrDivider,
  TextField,
  signInWithGoogle,
  useRedirectWhenSignedIn,
} from "@authent/authShared.jsx";

export default function SignInScreen() {
  const { user, profile, loading } = useRedirectWhenSignedIn();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleGoogle() {
    setError("");
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(friendlyError(err));
    }
  }

  if (user && (loading || profile)) return <AuthCard title="Signing you in…" />;
  if (user) {
    return (
      <AuthCard title="Finish setting up" subtitle="Choose your role to continue">
        <FinishSetup />
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Welcome back" subtitle="Sign in to your account">
      <form style={s.form} onSubmit={handleSubmit}>
        <GoogleButton onClick={handleGoogle} />
        <OrDivider />
        <TextField id="signin-email" label="Email" type="email" value={email} onChange={setEmail} autoComplete="email" />
        <TextField id="signin-password" label="Password" type="password" value={password} onChange={setPassword} autoComplete="current-password" />
        {error && <p role="alert" style={s.errorText}>{error}</p>}
        <button type="submit" className="auth-btn" style={s.submitButton} disabled={busy}>
          {busy ? "Signing in..." : "Sign in"}
        </button>
      </form>
      <p style={s.altLine}>
        New here? <a href="/signup" className="auth-link" style={s.textLink}>Sign up</a>
      </p>
    </AuthCard>
  );
}
