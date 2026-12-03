import { useCallback, useEffect, useState } from "react";

export const navigate = { to: (path) => window.location.assign(path) };

const readHash = () => (typeof window === "undefined" ? "" : window.location.hash.replace(/^#/, ""));

export function useHashRoute(defaultRoute = "") {
  const [route, setRoute] = useState(() => readHash() || defaultRoute);

  useEffect(() => {
    const sync = () => setRoute(readHash() || defaultRoute);
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, [defaultRoute]);

  const go = useCallback((next) => {
    window.location.hash = next;
  }, []);

  return [route, go];
}

export default function AppShell({ children }) {
  return <div className="sv-main-content">{children}</div>;
}

export function Page({ footer, children }) {
  return (
    <>
      <div style={{ paddingBottom: "2rem" }}>{children}</div>
      {footer}
    </>
  );
}

export function ActionBar({ note, children }) {
  return (
    <div className="sv-footer">
      <div className="sv-footer-inner">
        {note && <p className="sv-footer-note">{note}</p>}
        {children}
      </div>
    </div>
  );
}

export function Breadcrumb({ steps, current, onSelect, label = "Progress" }) {
  return (
    <nav aria-label={label}>
      <ol className="sv-crumbs">
        {steps.map((step, i) => (
          <li key={step} aria-current={i === current ? "step" : undefined}>
            {onSelect && i < current ? (
              <button type="button" className="sv-link-btn" onClick={() => onSelect(i)}>
                {step}
              </button>
            ) : (
              step
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function LockIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true">
      <rect x="4" y="9" width="12" height="8" rx="2" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M7 9V6.5a3 3 0 016 0V9" fill="none" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}
