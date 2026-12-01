import { useEffect, useRef, useState } from "react";
import AvailabilityGrid from "@survey/AvailabilityGrid";
import BlockListStep from "@groups/BlockListStep.jsx";
import { ActionBar, Page } from "@utils/ui.jsx";
import { getMyResponse, getStudents, saveResponse } from "@survey/surveyService";

const GENDER_OPTIONS = ["Woman", "Man", "Non-binary", "Prefer not to say"];
const DEFAULT_INTERESTS = ["Math", "Programming", "Science", "Writing", "Engineering", "Design"];
const QUESTION_ORDER = { gender: 1, interests: 2, text: 3, choice: 4 };

function LockIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true">
      <rect x="4" y="9" width="12" height="8" rx="2" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M7 9V6.5a3 3 0 016 0V9" fill="none" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

function GeneralQuestionInput({ q, answer, onChange }) {
  if (q.type === "text") {
    return (
      <input
        className="sv-input"
        value={answer || ""}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Your answer"
      />
    );
  }
  if (q.type === "choice") {
    return (
      <div className="sv-chips">
        {(q.options || []).map((opt) => (
          <button
            key={opt}
            type="button"
            className="sv-chip"
            aria-pressed={answer === opt}
            onClick={() => onChange(opt)}
          >
            {opt}
          </button>
        ))}
      </div>
    );
  }
  if (q.type === "interests") {
    const selected = new Set(answer || []);
    return (
      <div>
        <p className="sv-hint">Select your topics and interests below (click to toggle).</p>
        <div className="sv-chips" style={{ marginTop: "0.5rem" }}>
          {DEFAULT_INTERESTS.map((tag) => (
            <button
              key={tag}
              type="button"
              className="sv-chip"
              aria-pressed={selected.has(tag)}
              onClick={() => {
                const next = new Set(selected);
                next.has(tag) ? next.delete(tag) : next.add(tag);
                onChange([...next]);
              }}
            >
              {tag}
            </button>
          ))}
        </div>
      </div>
    );
  }
  if (q.type === "gender") {
    return (
      <div className="sv-chips">
        {GENDER_OPTIONS.map((opt) => (
          <button
            key={opt}
            type="button"
            className="sv-chip"
            aria-pressed={answer === opt}
            onClick={() => onChange(opt)}
          >
            {opt}
          </button>
        ))}
      </div>
    );
  }
  return null;
}

export default function SurveyFlow({ survey, user, profile, preview = false, onExit }) {
  const allQuestions = survey.questions || [];
  const generalQuestions = [...allQuestions]
    .filter((q) => q.type !== "availability" && q.type !== "blocklist")
    .sort((a, b) => (QUESTION_ORDER[a.type] || 99) - (QUESTION_ORDER[b.type] || 99));
  const availabilityQ = allQuestions.find((q) => q.type === "availability");
  const blocklistQ = allQuestions.find((q) => q.type === "blocklist");

  const steps = [
    ...(generalQuestions.length ? [{ id: "general", label: "About You & Preferences", questions: generalQuestions }] : []),
    ...(availabilityQ ? [{ id: "availability", label: availabilityQ.label || "Availability", q: availabilityQ }] : []),
    ...(blocklistQ ? [{ id: "blocklist", label: blocklistQ.label || "Block list", q: blocklistQ }] : []),
    { id: "review", label: "Review" },
  ];

  const questionStepCount = steps.length - 1;
  const [stepIndex, setStepIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [mode, setMode] = useState("paint");
  const [loading, setLoading] = useState(!preview);
  const [hadResponse, setHadResponse] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [notice, setNotice] = useState(null);
  const [roster, setRoster] = useState(null);

  const headingRef = useRef(null);
  const firstRender = useRef(true);
  const currentStep = steps[stepIndex];
  const isReview = currentStep?.id === "review";

  useEffect(() => {
    if (preview) return undefined;
    let cancelled = false;
    getMyResponse(survey.id, user.uid)
      .then((old) => {
        if (cancelled) return;
        if (old?.answers) {
          setAnswers(old.answers);
          setHadResponse(true);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setNotice({ type: "error", text: `Could not load your earlier answers: ${err.message}` });
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [preview, survey.id, user?.uid]);

  useEffect(() => {
    if (!blocklistQ) return undefined;
    let cancelled = false;
    getStudents()
      .then((list) => {
        if (!cancelled) setRoster(list);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [blocklistQ]);

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    headingRef.current?.focus();
  }, [stepIndex]);

  function setAnswerFor(qId, val) {
    setSaved(false);
    setNotice((curr) => (curr?.type === "success" ? null : curr));
    setAnswers((prev) => ({ ...prev, [qId]: val }));
  }

  async function handleSubmit() {
    setNotice(null);
    setSaving(true);
    try {
      await saveResponse(survey.id, user, profile, answers);
      setHadResponse(true);
      setSaved(true);
      setNotice({ type: "success", text: "Your answers are saved. You can change them until the survey closes." });
    } catch (err) {
      setNotice({
        type: "error",
        text:
          err.code === "permission-denied"
            ? "This survey is closed, so your answers were not saved."
            : `Could not save your answers: ${err.message}`,
      });
    } finally {
      setSaving(false);
    }
  }

  let primaryBtn = (
    <button
      type="button"
      className="sv-btn sv-btn-primary"
      onClick={() => {
        setNotice(null);
        setStepIndex((i) => i + 1);
      }}
    >
      {stepIndex === questionStepCount - 1 ? "Review answers" : "Continue"}
    </button>
  );
  if (isReview && preview) {
    primaryBtn = (
      <button type="button" className="sv-btn sv-btn-primary" onClick={onExit}>
        Exit preview
      </button>
    );
  } else if (isReview && saved) {
    primaryBtn = (
      <button type="button" className="sv-btn sv-btn-primary" onClick={onExit}>
        Back to surveys
      </button>
    );
  } else if (isReview) {
    primaryBtn = (
      <button type="button" className="sv-btn sv-btn-primary" onClick={handleSubmit} disabled={saving}>
        {saving ? "Saving..." : hadResponse ? "Save changes" : "Submit survey"}
      </button>
    );
  }

  const footer = (
    <ActionBar note={preview ? "Preview only. Nothing here is saved." : "You can change your answers until the survey closes."}>
      {!(isReview && saved && !preview) && (
        <button
          type="button"
          className="sv-btn"
          onClick={() => {
            setNotice(null);
            stepIndex === 0 ? onExit?.() : setStepIndex((i) => i - 1);
          }}
        >
          {stepIndex === 0 ? (preview ? "Exit preview" : "Back to surveys") : "Back"}
        </button>
      )}
      {primaryBtn}
    </ActionBar>
  );

  const studentNamesByUid = Object.fromEntries(
    (roster ?? []).map((s) => [s.uid, s.name || s.email || s.uid]),
  );

  const reviewItems = [
    ...generalQuestions.map((q) => ({ q, stepId: "general" })),
    ...(availabilityQ ? [{ q: availabilityQ, stepId: "availability" }] : []),
    ...(blocklistQ ? [{ q: blocklistQ, stepId: "blocklist" }] : []),
  ];

  return (
    <Page footer={footer}>
      <div className="sv-head">
        <div>
          <h1 className="sv-title">{survey.title}</h1>
          <p className="sv-sub">About 2 minutes</p>
        </div>
        <p className="sv-step-count">{isReview ? "Review" : `Step ${stepIndex + 1} of ${questionStepCount}`}</p>
      </div>
      {survey.description && <p className="sv-sub" style={{ marginBottom: "1rem" }}>{survey.description}</p>}

      <ol className="sv-steps" aria-label="Survey progress">
        {steps.map((s, i) => (
          <li
            key={s.id}
            data-state={i < stepIndex ? "done" : i === stepIndex ? "current" : undefined}
            aria-current={i === stepIndex ? "step" : undefined}
          >
            <span className="sv-sr-only">{s.label}</span>
          </li>
        ))}
      </ol>

      {preview && (
        <div className="sv-banner" role="note">
          Preview: this is what students see. Click through the steps. Nothing is saved.
        </div>
      )}
      <div className="sv-banner">
        <LockIcon /> Only your instructor sees your answers. Classmates never do.
      </div>
      {hadResponse && !saved && (
        <p className="sv-hint">You already answered this survey. You can change your answers and save again.</p>
      )}

      {loading ? (
        <p className="sv-hint">Loading...</p>
      ) : (
        <>
          {currentStep?.id === "general" && (
            <section className="sv-card">
              <h2 className="sv-h2" ref={headingRef} tabIndex={-1} style={{ marginBottom: "1rem" }}>
                About You & Preferences
              </h2>
              {currentStep.questions.map((q) => (
                <div key={q.id} style={{ marginBottom: "1.75rem" }}>
                  <h3 className="sv-h2" style={{ fontSize: "1.05rem", marginBottom: "0.35rem" }}>
                    {q.label}
                  </h3>
                  <GeneralQuestionInput q={q} answer={answers[q.id]} onChange={(val) => setAnswerFor(q.id, val)} />
                </div>
              ))}
            </section>
          )}

          {currentStep?.id === "availability" && currentStep.q && (
            <section className="sv-card">
              <h2 className="sv-h2" ref={headingRef} tabIndex={-1}>
                {currentStep.q.label}
              </h2>
              <p className="sv-hint">Paint standard available times (solid) or secondary if-needed times (dashed).</p>
              <div className="sv-toolbar">
                <div className="sv-seg" role="group" aria-label="Calendar mode">
                  {[
                    ["paint", "Available"],
                    ["ifNeeded", "If Needed"],
                    ["erase", "Erase"],
                  ].map(([m, label]) => (
                    <button
                      key={m}
                      type="button"
                      className="sv-btn sv-btn-sm"
                      aria-pressed={mode === m}
                      onClick={() => setMode(m)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className="sv-link-btn"
                  onClick={() => setAnswerFor(currentStep.q.id, { available: [], ifNeeded: [] })}
                >
                  Clear all
                </button>
              </div>
              <AvailabilityGrid
                startHour={survey.startHour}
                endHour={survey.endHour}
                value={
                  new Set(
                    answers[currentStep.q.id]?.available ||
                      (Array.isArray(answers[currentStep.q.id]) ? answers[currentStep.q.id] : []),
                  )
                }
                ifNeededValue={new Set(answers[currentStep.q.id]?.ifNeeded || [])}
                onChange={(nextAvail, nextIfNeeded) =>
                  setAnswerFor(currentStep.q.id, { available: [...nextAvail], ifNeeded: [...nextIfNeeded] })
                }
                mode={mode}
              />
              <div className="sv-legend">
                <span>
                  <i className="sv-swatch sv-swatch-on" /> Available
                </span>
                <span>
                  <i className="sv-swatch" style={{ border: "2px dashed var(--sv-accent)" }} /> If Needed
                </span>
                <span>
                  <i className="sv-swatch" /> Not available
                </span>
              </div>
            </section>
          )}

          {currentStep?.id === "blocklist" && currentStep.q && (
            <BlockListStep
              question={currentStep.q}
              value={answers[currentStep.q.id] || []}
              onChange={(val) => setAnswerFor(currentStep.q.id, val)}
              currentUserId={user?.uid}
              students={roster ?? undefined}
              headingRef={headingRef}
            />
          )}

          {isReview && (
            <section className="sv-card">
              <h2 className="sv-h2" ref={headingRef} tabIndex={-1}>
                Review your answers
              </h2>
              {reviewItems.map(({ q, stepId }) => {
                const ans = answers[q.id];
                let displayVal = "No answer given";
                if (q.type === "availability") {
                  const availSlots = ans?.available || (Array.isArray(ans) ? ans : []);
                  const neededSlots = ans?.ifNeeded || [];
                  displayVal = (
                    <div>
                      <AvailabilityGrid
                        startHour={survey.startHour}
                        endHour={survey.endHour}
                        value={new Set(availSlots)}
                        ifNeededValue={new Set(neededSlots)}
                        onChange={() => {}}
                        disabled
                      />
                      <div className="sv-legend" style={{ marginTop: "0.5rem" }}>
                        <span>
                          <i className="sv-swatch sv-swatch-on" /> Available ({availSlots.length})
                        </span>
                        <span>
                          <i className="sv-swatch" style={{ border: "2px dashed var(--sv-accent)" }} /> If Needed (
                          {neededSlots.length})
                        </span>
                      </div>
                    </div>
                  );
                } else if (q.type === "blocklist") {
                  const ids = Array.isArray(ans) ? ans : [];
                  displayVal =
                    ids.length > 0 ? ids.map((id) => studentNamesByUid[id] || id).join(", ") : "None selected";
                } else if (Array.isArray(ans)) {
                  displayVal = ans.join(", ") || "None selected";
                } else if (ans) {
                  displayVal = String(ans);
                }

                return (
                  <div key={q.id} className="sv-review-row">
                    <div>
                      <h3 className="sv-review-title">{q.label}</h3>
                      <div className="sv-review-list">{displayVal}</div>
                    </div>
                    <button
                      type="button"
                      className="sv-link-btn"
                      onClick={() => {
                        setSaved(false);
                        const idx = steps.findIndex((s) => s.id === stepId);
                        if (idx !== -1) setStepIndex(idx);
                      }}
                    >
                      Edit<span className="sv-sr-only"> {q.label}</span>
                    </button>
                  </div>
                );
              })}
            </section>
          )}

          {notice && (
            <p
              className={notice.type === "error" ? "sv-error" : "sv-success"}
              role={notice.type === "error" ? "alert" : "status"}
            >
              {notice.text}
            </p>
          )}
        </>
      )}
    </Page>
  );
}
