import { useEffect, useState } from "react";
import { ActionBar, Breadcrumb, Page } from "@utils/ui.jsx";
import { DEFAULT_QUESTIONS, getStudents, sendSurvey } from "@survey/surveyService";

const STEPS = ["Basics", "Questions", "Students", "Review"];

function BasicsStep({ title, setTitle, description, setDescription }) {
  return (
    <section className="sv-card">
      <h2 className="sv-h2">1. Basics</h2>
      <div className="sv-field">
        <label className="sv-label" htmlFor="survey-title">Title</label>
        <input id="survey-title" className="sv-input" value={title} maxLength={120} placeholder="Week 1 study groups" onChange={(e) => setTitle(e.target.value)} />
      </div>
      <div className="sv-field">
        <label className="sv-label" htmlFor="survey-description">Message to students (optional)</label>
        <textarea id="survey-description" className="sv-input" value={description} maxLength={1000} onChange={(e) => setDescription(e.target.value)} />
      </div>
    </section>
  );
}

function QuestionsStep({ questions, onRemove, newQType, setNewQType, newQLabel, setNewQLabel, newQOptions, setNewQOptions, onAdd }) {
  return (
    <section className="sv-card">
      <h2 className="sv-h2">2. Configure Questions</h2>
      <p className="sv-hint">Default questions are preloaded. Add, customize, or remove items as needed.</p>
      <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem", marginBottom: "1.5rem" }}>
        {questions.map((q, idx) => (
          <div key={q.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0.5rem 0.75rem", background: "var(--sv-bg)", border: "1px solid var(--sv-border)", borderRadius: "0.5rem" }}>
            <div><strong>{idx + 1}. {q.label}</strong> <span className="sv-badge">({q.type})</span></div>
            <button type="button" className="sv-btn sv-btn-sm" onClick={() => onRemove(q.id)}>Remove</button>
          </div>
        ))}
      </div>
      <div style={{ padding: "1rem", background: "var(--sv-bg)", border: "1px dashed var(--sv-border)", borderRadius: "0.75rem" }}>
        <h3 className="sv-h2" style={{ fontSize: "0.9rem", marginBottom: "0.5rem" }}>Add custom question</h3>
        <div className="sv-field">
          <label className="sv-label" htmlFor="sv-new-q-type">Question Type</label>
          <select id="sv-new-q-type" className="sv-input" value={newQType} onChange={(e) => setNewQType(e.target.value)}>
            <option value="text">Short Text</option>
            <option value="choice">Multiple Choice</option>
          </select>
        </div>
        <div className="sv-field">
          <label className="sv-label" htmlFor="sv-new-q-label">Question Label / Prompt</label>
          <input id="sv-new-q-label" className="sv-input" value={newQLabel} placeholder="e.g. What is your preferred study format?" onChange={(e) => setNewQLabel(e.target.value)} />
        </div>
        {newQType === "choice" && (
          <div className="sv-field">
            <label className="sv-label" htmlFor="sv-new-q-options">Options (comma separated)</label>
            <input id="sv-new-q-options" className="sv-input" value={newQOptions} onChange={(e) => setNewQOptions(e.target.value)} />
          </div>
        )}
        <button type="button" className="sv-btn" onClick={onAdd}>Add Question</button>
      </div>
    </section>
  );
}

function StudentsStep({ allStudents, targetStudentUids, setTargetStudentUids, selectedTab, setSelectedTab }) {
  const toggleStudent = (uid) =>
    setTargetStudentUids((prev) => (prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]));

  return (
    <section className="sv-card">
      <h2 className="sv-h2">3. Select Students</h2>
      <p className="sv-hint">Choose whether to send this survey to everyone or specific students.</p>
      <div className="sv-seg" style={{ marginBottom: "1rem" }}>
        <button type="button" className="sv-btn sv-btn-sm" aria-pressed={selectedTab === "all"} onClick={() => setSelectedTab("all")}>
          All Students ({allStudents.length})
        </button>
        <button type="button" className="sv-btn sv-btn-sm" aria-pressed={selectedTab === "specific"} onClick={() => setSelectedTab("specific")}>
          Specific Students
        </button>
      </div>
      {selectedTab === "specific" && (
        <div style={{ maxHeight: "15rem", overflowY: "auto", border: "1px solid var(--sv-border)", borderRadius: "0.5rem", padding: "0.5rem" }}>
          {allStudents.map((s) => (
            <label key={s.uid} style={{ display: "flex", alignItems: "center", gap: "0.5rem", padding: "0.3rem 0" }}>
              <input type="checkbox" checked={targetStudentUids.includes(s.uid)} onChange={() => toggleStudent(s.uid)} />
              {s.name} ({s.email})
            </label>
          ))}
        </div>
      )}
    </section>
  );
}

function ReviewStep({ title, description, questions, selectedTab, targetStudentUids, onEditStep }) {
  return (
    <section className="sv-card">
      <h2 className="sv-h2">4. Review</h2>
      <div className="sv-review-row">
        <div>
          <h3 className="sv-review-title">Title & Description</h3>
          <p className="sv-review-list"><strong>{title}</strong></p>
          <p className="sv-review-list sv-muted">{description || "No description"}</p>
        </div>
        <button type="button" className="sv-link-btn" onClick={() => onEditStep(0)}>Edit</button>
      </div>
      <div className="sv-review-row">
        <div>
          <h3 className="sv-review-title">Questions ({questions.length})</h3>
          <ul className="sv-review-list">
            {questions.map((q, i) => <li key={q.id}>{i + 1}. {q.label} ({q.type})</li>)}
          </ul>
        </div>
        <button type="button" className="sv-link-btn" onClick={() => onEditStep(1)}>Edit</button>
      </div>
      <div className="sv-review-row">
        <div>
          <h3 className="sv-review-title">Target Students</h3>
          <p className="sv-review-list">
            {selectedTab === "all" ? "All active students" : `${targetStudentUids.length} selected students`}
          </p>
        </div>
        <button type="button" className="sv-link-btn" onClick={() => onEditStep(2)}>Edit</button>
      </div>
    </section>
  );
}

export default function SurveyBuilder({ user, onCreated, onCancel }) {
  const [stepIndex, setStepIndex] = useState(0);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [questions, setQuestions] = useState(DEFAULT_QUESTIONS);
  const [newQType, setNewQType] = useState("text");
  const [newQLabel, setNewQLabel] = useState("");
  const [newQOptions, setNewQOptions] = useState("Option 1, Option 2");
  const [allStudents, setAllStudents] = useState([]);
  const [targetStudentUids, setTargetStudentUids] = useState([]);
  const [selectedTab, setSelectedTab] = useState("all");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    getStudents().then(setAllStudents).catch(() => {});
  }, []);

  function goNext() {
    if (stepIndex === 0 && !title.trim()) return setError("Give the survey a title.");
    if (stepIndex === 1 && questions.length === 0) return setError("Add at least one question.");
    setError("");
    setStepIndex((i) => i + 1);
  }

  function addQuestion() {
    if (!newQLabel.trim()) return setError("Question label cannot be empty.");
    setQuestions((prev) => [
      ...prev,
      {
        id: `q_${Math.random().toString(36).slice(2, 9)}`,
        type: newQType,
        label: newQLabel.trim(),
        options: newQType === "choice" ? newQOptions.split(",").map((s) => s.trim()).filter(Boolean) : undefined,
        required: true,
      },
    ]);
    setNewQLabel("");
    setError("");
  }

  async function handleCreate() {
    setError("");
    setSending(true);
    try {
      const id = await sendSurvey(user, {
        title,
        description,
        questions,
        targetStudentUids: selectedTab === "all" ? [] : targetStudentUids,
        startHour: 8,
        endHour: 22,
      });
      onCreated?.(id);
    } catch (err) {
      setError(`Could not create the survey: ${err.message}`);
      setSending(false);
    }
  }

  const isLast = stepIndex === STEPS.length - 1;
  const footer = (
    <ActionBar note={`Step ${stepIndex + 1} of ${STEPS.length}`}>
      <button
        type="button"
        className="sv-btn"
        onClick={() => { setError(""); stepIndex === 0 ? onCancel?.() : setStepIndex((i) => i - 1); }}
        disabled={sending}
      >
        {stepIndex === 0 ? "Cancel" : "Back"}
      </button>
      {isLast ? (
        <button type="button" className="sv-btn sv-btn-primary" onClick={handleCreate} disabled={sending}>
          {sending ? "Creating..." : "Create survey"}
        </button>
      ) : (
        <button type="button" className="sv-btn sv-btn-primary" onClick={goNext}>Next</button>
      )}
    </ActionBar>
  );

  return (
    <Page footer={footer}>
      <Breadcrumb steps={STEPS} current={stepIndex} label="Create survey steps" onSelect={(i) => { setError(""); setStepIndex(i); }} />
      <div className="sv-head">
        <div>
          <h1 className="sv-title">Create survey</h1>
          <p className="sv-sub">Configure questions and target students.</p>
        </div>
      </div>
      {stepIndex === 0 && <BasicsStep title={title} setTitle={setTitle} description={description} setDescription={setDescription} />}
      {stepIndex === 1 && (
        <QuestionsStep
          questions={questions}
          onRemove={(id) => setQuestions((prev) => prev.filter((item) => item.id !== id))}
          newQType={newQType}
          setNewQType={setNewQType}
          newQLabel={newQLabel}
          setNewQLabel={setNewQLabel}
          newQOptions={newQOptions}
          setNewQOptions={setNewQOptions}
          onAdd={addQuestion}
        />
      )}
      {stepIndex === 2 && (
        <StudentsStep
          allStudents={allStudents}
          targetStudentUids={targetStudentUids}
          setTargetStudentUids={setTargetStudentUids}
          selectedTab={selectedTab}
          setSelectedTab={setSelectedTab}
        />
      )}
      {isLast && (
        <ReviewStep
          title={title}
          description={description}
          questions={questions}
          selectedTab={selectedTab}
          targetStudentUids={targetStudentUids}
          onEditStep={(i) => { setError(""); setStepIndex(i); }}
        />
      )}
      {error && <p className="sv-error" role="alert">{error}</p>}
    </Page>
  );
}
