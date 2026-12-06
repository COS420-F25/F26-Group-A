import { useEffect, useMemo, useState } from "react";
import { getStudents } from "@survey/surveyService";

export default function BlockListStep({
  question,
  value = [],
  onChange,
  currentUserId,
  students: providedStudents,
  headingRef,
}) {
  const [roster, setRoster] = useState(providedStudents ?? null);
  const [query, setQuery] = useState("");
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    if (providedStudents) {
      setRoster(providedStudents);
      setLoadError("");
      return;
    }
    let cancelled = false;
    setLoadError("");
    getStudents()
      .then((list) => {
        if (!cancelled) setRoster(list);
      })
      .catch((err) => {
        if (!cancelled) setLoadError(`Could not load classmates: ${err.message}`);
      });
    return () => {
      cancelled = true;
    };
  }, [providedStudents]);

  const blockedSet = useMemo(() => new Set(Array.isArray(value) ? value : []), [value]);

  const classmates = useMemo(() => {
    const list = (roster ?? []).filter((s) => s.uid && s.uid !== currentUserId);
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (s) =>
        (s.name ?? "").toLowerCase().includes(q) ||
        (s.email ?? "").toLowerCase().includes(q),
    );
  }, [roster, currentUserId, query]);

  const byUid = useMemo(
    () => new Map((roster ?? []).map((s) => [s.uid, s])),
    [roster],
  );

  function toggleBlock(uid) {
    if (!uid || uid === currentUserId) return;
    const next = new Set(blockedSet);
    if (next.has(uid)) {
      next.delete(uid);
    } else {
      next.add(uid);
    }
    onChange([...next]);
  }

  function clearAll() {
    onChange([]);
  }

  return (
    <section className="sv-card">
      <div className="sv-card-head">
        <div>
          <h2 className="sv-h2" ref={headingRef} tabIndex={-1}>
            {question?.label || "Block list"}
          </h2>
          <p className="sv-hint">
            Optional. Select anyone you prefer not to be paired with. Only your instructor sees this.
          </p>
        </div>
        {blockedSet.size > 0 && (
          <button type="button" className="sv-link-btn" onClick={clearAll}>
            Clear all ({blockedSet.size})
          </button>
        )}
      </div>

      {blockedSet.size > 0 && (
        <div style={{ marginBottom: "1rem" }}>
          <div className="sv-label" style={{ marginBottom: "0.4rem" }}>
            Blocked classmates ({blockedSet.size})
          </div>
          <div className="sv-chips">
            {[...blockedSet].map((uid) => {
              const person = byUid.get(uid);
              const label = person?.name || person?.email || uid;
              return (
                <button
                  key={uid}
                  type="button"
                  className="sv-chip"
                  aria-pressed="true"
                  onClick={() => toggleBlock(uid)}
                  title={`Remove ${label} from block list`}
                >
                  {label} &times;
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="sv-field">
        <label className="sv-label" htmlFor="blocklist-search">
          Search classmates
        </label>
        <input
          id="blocklist-search"
          type="search"
          className="sv-input"
          value={query}
          placeholder="Search by name or email"
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {loadError && (
        <p className="sv-error" role="alert">
          {loadError}
        </p>
      )}
      {!roster && !loadError && <p className="sv-hint">Loading classmates...</p>}

      {roster && classmates.length === 0 && (
        <p className="sv-hint">
          {query.trim() ? "No classmates match your search." : "No other classmates available."}
        </p>
      )}

      {roster && classmates.length > 0 && (
        <div
          role="group"
          aria-label="Classmates to block"
          style={{
            maxHeight: "16rem",
            overflowY: "auto",
            display: "flex",
            flexDirection: "column",
            gap: "0.4rem",
            border: "1px solid var(--sv-border)",
            borderRadius: "0.5rem",
            padding: "0.5rem 0.75rem",
          }}
        >
          {classmates.map((person) => {
            const isBlocked = blockedSet.has(person.uid);
            return (
              <label
                key={person.uid}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "0.75rem",
                  padding: "0.35rem 0",
                  cursor: "pointer",
                }}
              >
                <span style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                  <input
                    type="checkbox"
                    checked={isBlocked}
                    onChange={() => toggleBlock(person.uid)}
                  />
                  <span>
                    <strong>{person.name || person.email}</strong>
                    {person.name && person.email && (
                      <span className="sv-muted" style={{ marginLeft: "0.5rem", fontSize: "0.85rem" }}>
                        {person.email}
                      </span>
                    )}
                  </span>
                </span>
                {isBlocked && <span className="sv-badge">Blocked</span>}
              </label>
            );
          })}
        </div>
      )}
    </section>
  );
}
