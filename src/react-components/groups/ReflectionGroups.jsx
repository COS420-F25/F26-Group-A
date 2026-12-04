import { useEffect, useState } from "react";
import { slotLabel } from "@groups/groupRounds";
import { loadReflectionGroups, loadStudentReflectionGroup } from "@groups/reflectionGroupsService";
import { Page } from "@utils/ui.jsx";

const PREVIEW_STUDENT_NAME = "Jack Doe";
const PREVIEW_STUDENT_UID = "jack-doe";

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

function GroupCard({ group, viewerUid, onOpenChannel }) {
  const memberCount = group.members.length;

  return (
    <article className="sv-card">
      <header className="sv-card-head sv-row">
        <div className="sv-row">
          <h2 className="sv-h2">{viewerUid ? `Your reflection group: ${group.name}` : group.name}</h2>
          <span className="sv-muted sv-small">{memberCount} {memberCount === 1 ? "member" : "members"}</span>
        </div>
        <button
          type="button"
          className="sv-link"
          aria-label={`Open Channel for ${group.name}`}
          onClick={() => onOpenChannel(group.id)}
        >
          Open Channel <span aria-hidden="true">&gt;</span>
        </button>
      </header>
      <ul className="sv-chips" aria-label={group.name + " members"}>
        {group.members.map(({ uid, name }) => (
          <li className="sv-badge" key={uid}>{name}{uid === viewerUid && " (you)"}</li>
        ))}
      </ul>
      <MeetingOptions slots={group.meetingSlots} usesCurrentAvailability={group.usesCurrentAvailability} />
    </article>
  );
}

function StudentNote({ note }) {
  return (
    <section className="sv-card rg-note" aria-labelledby="rg-note-heading">
      <h2 className="sv-h2" id="rg-note-heading">Note to students</h2>
      <p>{note || "No note was saved for this round."}</p>
    </section>
  );
}

function StudentPreview({ round, onOpenChannel }) {
  const previewName = PREVIEW_STUDENT_NAME.toLowerCase();
  const assignments = round.groups.flatMap((group) =>
    group.members
      .filter(({ uid, name }) => uid === PREVIEW_STUDENT_UID || name.trim().toLowerCase() === previewName)
      .map(({ uid }) => ({ group, uid })),
  );

  // The demo has a stable UID. Live rosters can use a matching display name.
  const uidMatches = assignments.filter(({ uid }) => uid === PREVIEW_STUDENT_UID);
  const matches = uidMatches.length ? uidMatches : assignments;

  if (matches.length !== 1) {
    return (
      <p className="sv-hint rg-status" role="status">
        {matches.length === 0
          ? `${PREVIEW_STUDENT_NAME} does not have a published group in this round.`
          : `More than one published assignment matches ${PREVIEW_STUDENT_NAME}.`}
      </p>
    );
  }

  const [{ group, uid }] = matches;
  return (
    <>
      <p className="sv-sub" role="status">Previewing as {PREVIEW_STUDENT_NAME}</p>
      <StudentNote note={round.studentNote} />
      <GroupCard group={group} viewerUid={uid} onOpenChannel={onOpenChannel} />
    </>
  );
}

function usePublishedGroups(loadGroups, uid) {
  const [data, setData] = useState(undefined);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;

    loadGroups(uid).then(
      (result) => { if (!cancelled) setData(result); },
      () => { if (!cancelled) setLoadFailed(true); },
    );

    return () => { cancelled = true; };
  }, [loadGroups, uid, attempt]);

  function retry() {
    setLoadFailed(false);
    setAttempt((previous) => previous + 1);
  }

  return { data, loadFailed, retry };
}

function GroupsLoadError({ retry }) {
  return (
    <div className="rg-status">
      <p className="sv-error" role="alert">Could not load reflection groups.</p>
      <button className="sv-btn sv-btn-sm" type="button" onClick={retry}>Try again</button>
    </div>
  );
}

export default function ReflectionGroups({ instructorUid, onOpenChannel }) {
  const { data: round, loadFailed, retry } = usePublishedGroups(loadReflectionGroups, instructorUid);
  const [showStudentPreview, setShowStudentPreview] = useState(false);

  function openChannel(groupId) {
    // Channel navigation can be supplied later using the published group's identity.
    onOpenChannel?.({ surveyId: round.surveyId, groupId });
  }

  return (
    <Page>
      <div className="sv-toolbar">
        <h1 className="sv-title">Reflection Groups</h1>
        <button
          type="button"
          className="sv-btn"
          onClick={() => setShowStudentPreview((previous) => !previous)}
        >
          {showStudentPreview ? "Back to all groups" : "Preview as student"}
        </button>
      </div>

      {loadFailed ? (
        <GroupsLoadError retry={retry} />
      ) : round === undefined ? (
        <p className="sv-hint rg-status" role="status">Loading reflection groups…</p>
      ) : round === null ? (
        <p className="sv-hint rg-status" role="status">
          {showStudentPreview
            ? `Publish a round that includes ${PREVIEW_STUDENT_NAME} to preview his group.`
            : "Published groups will appear here."}
        </p>
      ) : (
        <>
          <p className="sv-sub">{round.surveyTitle} · Round {round.roundNumber}</p>
          {showStudentPreview ? (
            <StudentPreview round={round} onOpenChannel={openChannel} />
          ) : (
            <>
              <StudentNote note={round.studentNote} />
              {round.groups.length ? (
                <div className="sv-two-col rg-grid">
                  {round.groups.map((group) => (
                    <GroupCard key={group.id} group={group} onOpenChannel={openChannel} />
                  ))}
                </div>
              ) : (
                <p className="sv-hint">No group assignments were found for this round.</p>
              )}
            </>
          )}
        </>
      )}
    </Page>
  );
}

export function StudentReflectionGroups({ studentUid, onOpenChannel }) {
  const { data: assignment, loadFailed, retry } = usePublishedGroups(loadStudentReflectionGroup, studentUid);

  return (
    <Page>
      <div className="sv-toolbar">
        <h1 className="sv-title">Reflection Groups</h1>
      </div>

      {loadFailed ? (
        <GroupsLoadError retry={retry} />
      ) : assignment === undefined ? (
        <p className="sv-hint rg-status" role="status">Loading your reflection group…</p>
      ) : assignment === null ? (
        <p className="sv-hint rg-status" role="status">Your group will appear here once it is published.</p>
      ) : (
        <>
          <p className="sv-sub">{assignment.surveyTitle} · Round {assignment.roundNumber}</p>
          {assignment.studentNote && <StudentNote note={assignment.studentNote} />}
          <GroupCard
            group={assignment.group}
            viewerUid={studentUid}
            onOpenChannel={(groupId) => onOpenChannel?.({ surveyId: assignment.surveyId, groupId })}
          />
        </>
      )}
    </Page>
  );
}
