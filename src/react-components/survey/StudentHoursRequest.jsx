import { useEffect, useState } from "react";
import AvailabilityGrid, { AvailabilityLegend } from "@survey/AvailabilityGrid";
import AvailabilityRequestCard, { TIME_ZONE } from "@survey/AvailabilityRequestCard";
import { applyHoursReply, offeredWindowsFor } from "@groups/groupMatchingRound";
import { sortSlots } from "@utils/slots";
import { ActionBar, LockIcon, Page } from "@utils/ui.jsx";

const MODES = [
  ["paint", "Available"],
  ["ifNeeded", "If needed"],
  ["erase", "Erase"],
];

// SRS 5.4.3: say what failed, which function, and what to do next.
function saveError(what, err) {
  if (err?.code === "permission-denied") {
    return `${what} Updating meeting times needs the survey to be open. Ask your instructor to reopen it.`;
  }
  const reason = (err?.message ?? "unknown error").replace(/\.$/, "");
  return `${what} Updating meeting times failed: ${reason}. Try again.`;
}

function readAnswer(answer) {
  if (Array.isArray(answer)) return { available: answer, ifNeeded: [] };
  return { available: answer?.available ?? [], ifNeeded: answer?.ifNeeded ?? [] };
}

// The grid shows only the hours the instructor offers, not the whole day.
function hourRange(survey, offered) {
  if (!offered?.length) return [survey.startHour ?? 8, survey.endHour ?? 22];
  const hours = offered.map((slot) => Number(slot.split("-")[1]));
  return [Math.min(...hours), Math.max(...hours) + 1];
}

export default function StudentHoursRequest({ survey, request, user, profile, service, onExit, onOpenSurvey }) {
  const { getMyResponse, saveResponse, saveHoursReply } = service;
  const questionId = (survey.questions ?? []).find((q) => q.type === "availability")?.id ?? "availability";
  const offered = offeredWindowsFor(survey);
  const [startHour, endHour] = hourRange(survey, offered);
  const suggested = request.suggested ?? [];

  const [savedAnswers, setSavedAnswers] = useState(undefined); // undefined: loading, null: never answered
  const [hours, setHours] = useState({ available: [], ifNeeded: [] });
  const [mode, setMode] = useState("ifNeeded");
  const [busy, setBusy] = useState(false);
  const [replied, setReplied] = useState(false);
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    let cancelled = false;
    getMyResponse(survey.id, user.uid)
      .then((response) => {
        if (cancelled) return;
        setSavedAnswers(response?.answers ?? null);
        setHours(readAnswer(response?.answers?.[questionId]));
      })
      .catch((err) => {
        if (!cancelled) setNotice({ type: "error", text: `Your saved hours could not be loaded: ${err.message}. Try refreshing the page.` });
      });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [survey.id, user.uid]);

  const closed = survey.status !== "open";
  const locked = closed || busy;

  async function save(what, write, done) {
    setNotice(null);
    setBusy(true);
    try {
      await write();
      done();
    } catch (err) {
      setNotice({ type: "error", text: saveError(what, err) });
    } finally {
      setBusy(false);
    }
  }

  // "Add these hours" starts from the grid as it is now. The other two answers
  // send the hours as last saved, so an unsaved edit does not go along by accident.
  function reply(choice) {
    const before = choice === "added" ? hours : savedAnswers[questionId];
    const nextHours = applyHoursReply(before, request, choice);
    const answers = choice === "added" ? { ...savedAnswers, [questionId]: nextHours } : savedAnswers;
    return save(
      "Your answer was not saved.",
      () => saveHoursReply(survey.id, user, profile, answers, { choice, forAskedAt: request.askedAt }),
      () => {
        setSavedAnswers(answers);
        if (choice === "added") setHours(nextHours);
        setReplied(true);
      },
    );
  }

  function updateHours() {
    const answers = { ...savedAnswers, [questionId]: hours };
    return save(
      "Your hours were not saved.",
      () => saveResponse(survey.id, user, profile, answers),
      () => {
        setSavedAnswers(answers);
        setNotice({ type: "success", text: "Your hours are updated." });
      },
    );
  }

  if (savedAnswers === undefined) {
    return (
      <Page>
        {notice ? <p className="sv-error" role="alert">{notice.text}</p> : <p className="sv-hint">Loading...</p>}
      </Page>
    );
  }

  if (savedAnswers === null) {
    return (
      <Page>
        <h1 className="sv-title">Reflection group survey</h1>
        <p className="sv-sub">You have not filled out this survey yet. Fill it out first, then answer this request.</p>
        <div style={{ display: "flex", gap: 8, marginTop: "1rem" }}>
          {!closed && <button type="button" className="sv-btn sv-btn-primary" onClick={() => onOpenSurvey?.(survey)}>Open the survey</button>}
          <button type="button" className="sv-btn" onClick={onExit}>Back to surveys</button>
        </div>
        {closed && <p className="sv-hint" role="status">The survey is closed. Ask your instructor to reopen it.</p>}
      </Page>
    );
  }

  const footer = (
    <ActionBar note="Your other answers stay as they are.">
      {onExit && <button type="button" className="sv-btn" onClick={onExit}>Back to surveys</button>}
      <button type="button" className="sv-btn sv-btn-primary" onClick={updateHours} disabled={locked}>
        {busy ? "Saving..." : "Update my hours"}
      </button>
    </ActionBar>
  );

  return (
    <Page footer={footer}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "2rem", alignItems: "flex-start" }}>
        <div style={{ flex: "3 1 26rem", minWidth: 0 }}>
          <h1 className="sv-title">Reflection group survey</h1>
          <p className="sv-sub">Your answers are saved. Only your meeting times can change now.</p>
          <h2 className="sv-h2" style={{ marginTop: "1.25rem" }}>When can you meet for about an hour each week?</h2>
          <div className="sv-toolbar">
            <div className="sv-seg" role="group" aria-label="Calendar mode">
              {MODES.map(([id, label]) => (
                <button key={id} type="button" className="sv-btn sv-btn-sm" aria-pressed={mode === id} onClick={() => setMode(id)} disabled={closed}>
                  {label}
                </button>
              ))}
            </div>
            <span className="sv-hint">{TIME_ZONE.name}</span>
          </div>
          <AvailabilityGrid
            startHour={startHour}
            endHour={endHour}
            value={new Set(hours.available)}
            ifNeededValue={new Set(hours.ifNeeded)}
            onChange={(nextAvailable, nextIfNeeded) => {
              setNotice(null);
              setHours({ available: sortSlots([...nextAvailable]), ifNeeded: sortSlots([...nextIfNeeded]) });
            }}
            mode={mode}
            disabled={locked}
            offeredWindows={offered ?? undefined}
            suggested={suggested}
          />
          <AvailabilityLegend />
          {closed && (
            <p className="sv-hint" role="status" style={{ marginTop: "1rem" }}>
              Your instructor has not reopened this survey yet. You can answer once it is open.
            </p>
          )}
          {notice && (
            <p className={notice.type === "error" ? "sv-error" : "sv-success"} role={notice.type === "error" ? "alert" : "status"}>
              {notice.text}
            </p>
          )}
        </div>

        <aside style={{ flex: "2 1 18rem", minWidth: 0 }}>
          {replied ? (
            <p className="sv-success" role="status">Thanks. Your instructor has your answer.</p>
          ) : (
            <AvailabilityRequestCard request={request} suggested={suggested} onReply={reply} disabled={locked} />
          )}
          <div className="sv-banner" style={{ marginTop: "1rem" }}>
            <LockIcon /> This request names no group and no classmate. Classmates never see your hours.
          </div>
        </aside>
      </div>
    </Page>
  );
}
