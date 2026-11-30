import { useEffect, useState } from "react";
import { initializeApp } from "firebase/app";
import { getAuth, onAuthStateChanged, signOut } from "firebase/auth";
import { doc, getFirestore, onSnapshot, serverTimestamp, setDoc } from "firebase/firestore";
import { navigate } from "@utils/ui.jsx";

const app = initializeApp({
  apiKey: import.meta.env.PUBLIC_FIREBASE_API_KEY,
  authDomain: import.meta.env.PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.PUBLIC_FIREBASE_PROJECT_ID,
  appId: import.meta.env.PUBLIC_FIREBASE_APP_ID,
});

export const auth = getAuth(app);
export const db = getFirestore(app);
export const ROLES = ["student", "instructor"];

const ERROR_MESSAGES = {
  "permission-denied": "The instructor code was not accepted.",
  "auth/invalid-credential": "Wrong email or password.",
  "auth/wrong-password": "Wrong email or password.",
  "auth/user-not-found": "Wrong email or password.",
  "auth/email-already-in-use": "An account with that email already exists.",
  "auth/weak-password": "Password must be at least 6 characters.",
};

export const friendlyError = (err) => ERROR_MESSAGES[err?.code] ?? err?.message ?? "Something went wrong.";

export async function createProfile(user, { role, displayName, instructorCode = "" }) {
  const payload = {
    email: user.email ?? "",
    displayName: displayName ?? "",
    role,
    createdAt: serverTimestamp(),
  };
  if (role === "instructor") payload.instructorCode = instructorCode.trim();
  await setDoc(doc(db, "users", user.uid), payload);
}

export async function signOutAndGoHome() {
  try {
    await signOut(auth);
  } catch (err) {
    console.error(err);
  }
  navigate.to("/");
}

const INITIAL_PROFILE_STATE = { user: null, profile: null, loading: true, error: null };

export function useUserProfile() {
  const [state, setState] = useState(INITIAL_PROFILE_STATE);

  useEffect(() => {
    let stopProfile = () => {};
    let resolved = false;

    const timer = setTimeout(() => {
      if (!resolved) {
        setState((prev) =>
          prev.loading
            ? { ...prev, loading: false, error: new Error("Timed out connecting to authentication service.") }
            : prev,
        );
      }
    }, 8000);

    const stopAuth = onAuthStateChanged(
      auth,
      (user) => {
        resolved = true;
        clearTimeout(timer);
        stopProfile();

        if (!user) {
          setState({ user: null, profile: null, loading: false, error: null });
          return;
        }

        setState({ user, profile: null, loading: true, error: null });
        stopProfile = onSnapshot(
          doc(db, "users", user.uid),
          (snap) => setState({ user, profile: snap.exists() ? snap.data() : null, loading: false, error: null }),
          (error) => {
            console.error(error);
            setState({ user, profile: null, loading: false, error });
          },
        );
      },
      (error) => {
        resolved = true;
        clearTimeout(timer);
        console.error(error);
        setState({ user: null, profile: null, loading: false, error });
      },
    );

    return () => {
      clearTimeout(timer);
      stopAuth();
      stopProfile();
    };
  }, []);

  return { ...state, role: state.profile?.role ?? null };
}
