// src/App.jsx
// Top-level React root mounted once by Astro.
import { useEffect, useState } from "react";
import { useUserProfile, signOutAndGoHome } from "@authent/auth.js";
import RoleGate from "@/RoleGate.jsx";
import FirebaseAuth from "@authent/FirebaseAuth.jsx";
import ReflectionGroups, { StudentReflectionGroups } from "@groups/ReflectionGroups.jsx";
import InstructorSurveys from "@survey/InstructorSurveys";
import StudentSurveys from "@survey/StudentSurveys";
import InstructorHome from "@screens/InstructorHome.jsx";
import "./styles/App.css";

const NAV = {
  instructor: [
    { id: "home", label: "Home", href: "#home" },
    { id: "surveys", label: "Sent Surveys", href: "#surveys" },
    { id: "create", label: "Create Surveys", href: "#create" },
    { id: "reflection-groups", label: "Reflection Groups", href: "#reflection-groups" },
  ],
  student: [
    { id: "surveys", label: "surveys", href: "#surveys" },
    { id: "reflection-groups", label: "Reflection Groups", href: "#reflection-groups" },
  ],
};

const START = {
  instructor: "home",
  student: "surveys",
};

function useHashRoute(initialRoute = "") {
  const readHash = () => {
    if (typeof window === "undefined") return initialRoute;
    return window.location.hash.replace(/^#/, "") || initialRoute;
  };

  const [route, setRoute] = useState(readHash);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const onHashChange = () => setRoute(readHash());
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  const navigate = (nextRoute) => {
    const clean = String(nextRoute || "").replace(/^#/, "");
    if (typeof window !== "undefined") {
      window.location.hash = clean ? `#${clean}` : "";
    }
    setRoute(clean);
  };

  return [route, navigate];
}

function Notice({ children }) {
  return (
    <div className="sv-center-screen">
      <p className="sv-hint">{children}</p>
    </div>
  );
}

function screenFor(role, section, { user, profile }) {
  if (role === "instructor") {
    switch (section) {
      case "home":
        return <InstructorHome user={user} profile={profile} />;
      case "reflection-groups":
        return <ReflectionGroups key={user.uid} instructorUid={user.uid} />;
      case "surveys":
      case "create":
      case "survey":
        return <InstructorSurveys user={user} profile={profile} />;
      default:
        return null;
    }
  }

  if (role === "student") {
    switch (section) {
      case "surveys":
        return <StudentSurveys user={user} profile={profile} />;
      case "reflection-groups":
        return <StudentReflectionGroups key={user.uid} studentUid={user.uid} />;
      default:
        return null;
    }
  }

  return null;
}

export default function App() {
  const { user, profile, loading, error } = useUserProfile();
  const [route, navigate] = useHashRoute("");
  const [requestedSection] = route.split("/");
  const role = profile?.role;
  const section = role === "student" && requestedSection === "my-group"
    ? "reflection-groups"
    : requestedSection;

  const activeSection = section || (role ? START[role] : "");
  const screen = role ? screenFor(role, activeSection, { user, profile }) : null;

  useEffect(() => {
    if (!loading && !error && user && profile && role && !screen) {
      const fallback = START[role];
      if (fallback && activeSection !== fallback) {
        navigate(fallback);
      }
    }
  }, [loading, error, user, profile, role, screen, activeSection]);

  if (loading) {
    return <Notice>Loading...</Notice>;
  }

  if (error) {
    return <Notice>Could not load your account. Try refreshing.</Notice>;
  }

  if (!user || !profile) {
    return (
      <div className="sv-center-screen">
        <FirebaseAuth />
      </div>
    );
  }

  const displayName = profile.displayName || user.displayName || user.email || "Account";
  const initial = displayName.charAt(0).toUpperCase();

  return (
    <RoleGate allow={["student", "instructor"]}>
      <div className="sv-app">
        <aside className="sv-sidebar" aria-label="Sidebar">
          <div className="sv-ws-header">
            <span className="sv-ws-title">
              <span>StudyBuddies</span>
            </span>
          </div>

          <nav aria-label="Primary" className="sv-nav">
            {(NAV[role] || []).map((item) => {
              const isActive =
                activeSection === item.id ||
                (item.id === "surveys" && activeSection === "survey");
              return (
                <a
                  key={item.id}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className="sv-nav-item"
                >
                  <span className="sv-nav-link-content">
                    <span>{item.label}</span>
                  </span>
                </a>
              );
            })}
          </nav>

          <div className="sv-side-bottom">
            <button
              type="button"
              className="sv-foot-btn"
              onClick={signOutAndGoHome}
            >
              <span aria-hidden="true">↪</span>
              <span>Sign out</span>
            </button>

            <div className="sv-side-user">
              <span className="sv-avatar" aria-hidden="true">{initial}</span>
              <div className="sv-side-text">
                <p className="sv-side-name">{displayName}</p>
                <p className="sv-side-role">{role}</p>
              </div>
            </div>
          </div>
        </aside>

        <main className="sv-main">
          <div className="sv-content">
            {screen || <p className="sv-hint">Redirecting...</p>}
          </div>
        </main>
      </div>
    </RoleGate>
  );
}
