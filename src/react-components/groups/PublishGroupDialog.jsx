import { useEffect, useId, useRef, useState } from "react";
import { slotLabel } from "@groups/groupRounds";

function PublishDialogHeader({
  roundNumber,
  studentCount,
  groupCount,
  instructorName,
  onClose,
  disabled,
}) {
  const students = studentCount === 1 ? "student" : "students";
  const groups = groupCount === 1 ? "group" : "groups";
  const summary = [`${studentCount} ${students} in ${groupCount} ${groups}`, instructorName]
    .filter(Boolean)
    .join(" · ");

  return (
    <header className="sv-head publish-dialog-header">
      <div>
        <h2 className="sv-title">Publish Round {roundNumber} {groups}?</h2>
        <p className="sv-sub">{summary}</p>
      </div>
      <button
        type="button"
        className="sv-btn sv-btn-sm"
        aria-label="Close publish dialog"
        onClick={onClose}
        disabled={disabled}
      >
        ×
      </button>
    </header>
  );
}

function PublishWarningChecklist({
  warnings,
  acceptedWarningIds,
  onWarningChange,
  blockers,
  disabled,
}) {
  const headingId = useId();
  const acceptedCount = warnings.filter(({ id }) => acceptedWarningIds.has(id)).length;
  const allAccepted = acceptedCount === warnings.length;

  return (
    <section className="publish-warning-checklist" aria-labelledby={headingId}>
      <div className="sv-card-head publish-warning-heading">
        <h3 className="sv-h2" id={headingId}>Check before you publish</h3>
        {warnings.length > 0 && (
          <span className="publish-warning-count" data-complete={allAccepted} role="status">
            {allAccepted && <span aria-hidden="true">✓ </span>}
            {acceptedCount} of {warnings.length} accepted
          </span>
        )}
      </div>
      <div className="publish-warning-rows">
        {blockers.map(({ id, title, message }) => (
          <div key={id} className="publish-warning-row" data-blocking="true">
            <span><strong>{title}</strong> {message}</span>
          </div>
        ))}
        {warnings.map(({ id, title, message }) => (
          <label key={id} className="publish-warning-row" data-blocking="false">
            <input
              type="checkbox"
              checked={acceptedWarningIds.has(id)}
              onChange={(event) => onWarningChange(id, event.target.checked)}
              disabled={disabled}
            />
            <span><strong>{title}</strong> {message}</span>
          </label>
        ))}
      </div>
    </section>
  );
}

function StudentNoteInput({ note, maxLength, onNoteChange, disabled }) {
  const id = useId();
  const wordCount = note.trim().split(/\s+/).filter(Boolean).length;

  return (
    <section className="sv-field publish-student-note">
      <h3 className="sv-h2">
        <label htmlFor={id}>Note to Students (Optional)</label>
      </h3>
      <textarea
        id={id}
        className="sv-input"
        rows={3}
        value={note}
        maxLength={maxLength}
        onChange={(event) => onNoteChange(event.target.value)}
        disabled={disabled}
        aria-describedby={`${id}-help ${id}-count`}
      />
      <div className="sv-row sv-muted sv-small">
        <p id={`${id}-count`}>
          {wordCount} {wordCount === 1 ? "word" : "words"} · {note.length} / {maxLength} characters
        </p>
        <p id={`${id}-help`} className="publish-student-note-help">
          This note is saved with the published round.
        </p>
      </div>
    </section>
  );
}

function StudentGroupPreview({ group, studentsById, viewerUid }) {
  const headingId = useId();
  const { name, memberIds, meetingSlots } = group;

  return (
    <section className="publish-student-preview" aria-labelledby={headingId}>
      <h3 className="sv-h2" id={headingId}>Student view preview</h3>
      <div className="sv-card publish-student-preview-card">
        <h4 className="sv-h2">Your reflection group: {name}</h4>
        <ul className="sv-row" aria-label="Group members">
          {memberIds.map((uid) => {
            const studentName = studentsById[uid]?.name || "Student";
            const initials = studentName.trim().split(/\s+/, 2)
              .map((word) => word.charAt(0))
              .join("")
              .toUpperCase();

            return (
              <li key={uid} className="sv-row">
                <span className="sv-avatar" aria-hidden="true">{initials}</span>
                <span>{studentName}{uid === viewerUid && " (you)"}</span>
              </li>
            );
          })}
        </ul>
        <div className="publish-student-preview-meeting">
          <p className="sv-label sv-muted">Meeting options</p>
          {meetingSlots === null ? (
            <p className="sv-hint">Meeting options are unavailable for this group.</p>
          ) : meetingSlots.length === 0 ? (
            <p className="sv-hint">Self-scheduling · No shared time</p>
          ) : (
            <ul className="sv-chips" aria-label="Meeting options">
              {meetingSlots.map(({ slot, ifNeeded }) => (
                <li
                  key={slot}
                  className="sv-pill"
                  data-if-needed={ifNeeded ? "true" : undefined}
                >
                  {slotLabel(slot)}{ifNeeded && " (if needed)"}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}

export default function PublishGroupDialog({
  review,
  unplacedStudents = [],
  children,
  onClose,
  onConfirm,
  blockers = [],
  publishing = false,
  error,
}) {
  const dialogRef = useRef(null);
  const [acceptedWarningIds, setAcceptedWarningIds] = useState(() => new Set());
  const [note, setNote] = useState("");

  const warnings = [
    ...(review?.warnings ?? []),
    ...unplacedStudents.map(({ uid, name, reason }) => ({
      id: `unplaced-student:${uid}`,
      title: `${name} still needs a group.`,
      message: reason,
    })),
  ];
  const remainingWarnings = warnings.filter(({ id }) => !acceptedWarningIds.has(id)).length;
  const canPublish = blockers.length === 0 && remainingWarnings === 0 && !publishing;

  useEffect(() => {
    if (!dialogRef.current?.open) dialogRef.current?.showModal();
  }, []);

  function onWarningChange(id, accepted) {
    setAcceptedWarningIds((previous) => {
      const next = new Set(previous);
      if (accepted) {
        next.add(id);
      } else {
        next.delete(id);
      }
      return next;
    });
  }

  function closeDialog() {
    dialogRef.current?.close();
  }

  return (
    <dialog
      ref={dialogRef}
      className="publish-group-dialog"
      aria-label="Publish groups"
      onClose={onClose}
      onCancel={(event) => { if (publishing) event.preventDefault(); }}
    >
      {review && (
        <>
          <PublishDialogHeader
            roundNumber={review.roundNumber}
            studentCount={review.studentCount}
            groupCount={review.groupCount}
            instructorName={review.instructorName}
            onClose={closeDialog}
            disabled={publishing}
          />
          <p className="sv-banner publish-privacy-notice">
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
              <path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6Z" />
              <circle cx="12" cy="12" r="2.5" />
            </svg>
            <span>
              Publishing saves the group assignments and shared meeting options.
              Published group records exclude individual survey responses and block lists.
            </span>
          </p>
          {(warnings.length > 0 || blockers.length > 0) && (
            <PublishWarningChecklist
              warnings={warnings}
              acceptedWarningIds={acceptedWarningIds}
              onWarningChange={onWarningChange}
              blockers={blockers}
              disabled={publishing}
            />
          )}
          <StudentNoteInput
            note={note}
            maxLength={500}
            onNoteChange={setNote}
            disabled={publishing}
          />
          {review.preview && <StudentGroupPreview {...review.preview} />}
        </>
      )}
      {children}
      {review && onConfirm && (
        <footer className="publish-dialog-footer">
          {error && <p className="sv-error" role="alert">{error}</p>}
          <div className="publish-dialog-actions">
            <button type="button" className="sv-btn" onClick={closeDialog} disabled={publishing}>
              Back to review
            </button>
            <button
              type="button"
              className="sv-btn sv-btn-primary"
              onClick={() => onConfirm(note.trim())}
              disabled={!canPublish}
            >
              {publishing ? "Publishing…" : `Publish ${review.groupCount} ${review.groupCount === 1 ? "group" : "groups"}`}
            </button>
          </div>
        </footer>
      )}
    </dialog>
  );
}
