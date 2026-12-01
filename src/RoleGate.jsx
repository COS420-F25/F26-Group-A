import { useUserProfile } from "@authent/auth.js";

function Notice({ children }) {
  return (
    <div className="sv-page">
      <p className="sv-hint">{children}</p>
    </div>
  );
}

export default function RoleGate({ allow, children }) {
  const { user, profile, loading, error } = useUserProfile();

  if (loading) return <Notice>Loading...</Notice>;
  if (!user) return <Notice>Sign in to see this page.</Notice>;
  if (error) return <Notice>Could not load your account. Try refreshing the page.</Notice>;
  if (!profile) {
    return (
      <Notice>
        Choose your role with the button at the top right to finish setting up your account.
      </Notice>
    );
  }

  const allowed = allow ? [].concat(allow) : null;
  if (allowed && !allowed.includes(profile.role)) {
    return <Notice>This page is only for {allowed.join(" and ")} accounts.</Notice>;
  }

  return typeof children === "function" ? children({ user, profile }) : children;
}
