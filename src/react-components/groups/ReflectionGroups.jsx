import { useEffect, useState } from "react";
import { slotLabel } from "@groups/groupRounds";
import { loadReflectionGroups } from "@groups/reflectionGroupsService";
import { Page } from "@utils/ui.jsx";

function MeetingOptions({ slots, usesCurrentAvailability }) {
  return (
    <div className="rg-meeting">
      <p className="sv-label sv-muted">Meeting options</p>
      {slots === null ? (
        <p className="sv-hint">Meeting options are unavailable for this group.</p>
      ) : slots.length === 0 ? (
        <p className="sv-hint">Self-scheduling · No shared time</p>
      ) : (
        <ul className="sv-chips">
          {slots.map(({ slot, ifNeeded }) => (
            <li key={slot} className="sv-pill" data-if-needed={ifNeeded ? "true" : undefined}>
              {slotLabel(slot)}{ifNeeded && " (if needed)"}
            </li>
          ))}
        </ul>
      )}
      {usesCurrentAvailability && (
        <p className="sv-hint">Based on current survey responses.</p>
      )}
    </div>
  );
}

function GroupCard({ group }) {
  const memberCount = group.members.length;

  return (
    <article className="sv-card">
      <header className="sv-card-head">
        <h2 className="sv-h2">{group.name}</h2>
        <span className="sv-muted sv-small">{memberCount} {memberCount === 1 ? "member" : "members"}</span>
      </header>
      <ul className="sv-chips" aria-label={group.name + " members"}>
        {group.members.map(({ uid, name }) => <li className="sv-badge" key={uid}>{name}</li>)}
      </ul>
      <MeetingOptions slots={group.meetingSlots} usesCurrentAvailability={group.usesCurrentAvailability} />
    </article>
  );
}

export default function ReflectionGroups({ instructorUid }) {
  const [round, setRound] = useState(undefined);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;

    loadReflectionGroups(instructorUid).then(
      (result) => { if (!cancelled) setRound(result); },
      () => { if (!cancelled) setLoadFailed(true); },
    );

    return () => { cancelled = true; };
  }, [instructorUid, attempt]);

  function retry() {
    setLoadFailed(false);
    setAttempt((previous) => previous + 1);
  }

  return (
    <Page>
      <h1 className="sv-title">Reflection Groups</h1>

      {loadFailed ? (
        <div className="rg-status">
          <p className="sv-error" role="alert">Could not load reflection groups.</p>
          <button className="sv-btn sv-btn-sm" type="button" onClick={retry}>Try again</button>
        </div>
      ) : round === undefined ? (
        <p className="sv-hint rg-status" role="status">Loading reflection groups…</p>
      ) : round === null ? (
        <p className="sv-hint rg-status">Published groups will appear here.</p>
      ) : (
        <>
          <p className="sv-sub">{round.surveyTitle} · Round {round.roundNumber}</p>
          <section className="sv-card rg-note" aria-labelledby="rg-note-heading">
            <h2 className="sv-h2" id="rg-note-heading">Note to students</h2>
            <p>{round.studentNote || "No note was saved for this round."}</p>
          </section>
          {round.groups.length ? (
            <div className="sv-two-col rg-grid">
              {round.groups.map((group) => <GroupCard key={group.id} group={group} />)}
            </div>
          ) : (
            <p className="sv-hint">No group assignments were found for this round.</p>
          )}
        </>
      )}
    </Page>
  );
}
