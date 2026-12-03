import { useEffect, useState } from "react";
import AppShell, { Page } from "@utils/ui.jsx";
import SurveyFlow from "@survey/SurveyFlow";
import StudentHoursRequest from "@survey/StudentHoursRequest";
import * as surveyService from "@survey/surveyService";
import { isAnswered, isPending } from "@groups/groupMatchingRound";

// Watches this student's hours request on one survey and shows a card while it
// is waiting for an answer. The reply lives on the student's response.
function HoursRequestCard({ survey, user, service, onOpen }) {
  const [request, setRequest] = useState(null);
  const [response, setResponse] = useState(undefined);

  useEffect(
    () => service.watchMyHoursRequest(survey.id, user.uid, setRequest, () => setRequest(null)),
    [service, survey.id, user.uid],
  );

  useEffect(() => {
    if (!request) return undefined;
    let cancelled = false;
    service.getMyResponse(survey.id, user.uid).then(
      (found) => { if (!cancelled) setResponse(found); },
      () => { if (!cancelled) setResponse(null); },
    );
    return () => { cancelled = true; };
  }, [service, survey.id, user.uid, request]);

  if (!isPending(request) || response === undefined || isAnswered(request, response)) return null;

  return (
    <div className="sv-card">
      <div className="sv-card-head">
        <div>
          <h2 className="sv-h2">Your instructor asked you to add hours</h2>
          <p className="sv-hint" style={{ margin: 0 }}>{survey.title}</p>
        </div>
        <button type="button" className="sv-btn sv-btn-primary" onClick={() => onOpen(request)}>Answer the request</button>
      </div>
    </div>
  );
}

export default function StudentSurveys({ user, profile, service = surveyService }) {
  const [surveys, setSurveys] = useState(null);
  const [selected, setSelected] = useState(null);
  const [hoursRequest, setHoursRequest] = useState(null);
  const [error, setError] = useState("");

  // Closed surveys are watched too: an hours request usually arrives after the survey closes.
  useEffect(
    () => service.watchAllSurveys(setSurveys, (err) => setError(`Could not load surveys: ${err.message}`)),
    [service],
  );

  const mySurveys = surveys?.filter(
    (s) => !s.targetStudentUids?.length || s.targetStudentUids.includes(user.uid),
  );
  const visibleSurveys = mySurveys?.filter((s) => s.status === "open");
  const backToList = () => { setSelected(null); setHoursRequest(null); };

  let screen = null;
  if (hoursRequest) {
    // Read the survey from the live list, so the page unlocks when the instructor reopens it.
    const survey = mySurveys?.find((s) => s.id === hoursRequest.surveyId) ?? hoursRequest.survey;
    screen = (
      <StudentHoursRequest
        key={survey.id}
        survey={survey}
        request={hoursRequest.request}
        user={user}
        profile={profile}
        service={service}
        onExit={backToList}
        onOpenSurvey={(s) => { setHoursRequest(null); setSelected(s); }}
      />
    );
  } else if (selected) {
    screen = <SurveyFlow key={selected.id} survey={selected} user={user} profile={profile} onExit={backToList} />;
  }

  return (
    <AppShell
      heading="Study groups"
      nav={[{ id: "surveys", label: "Surveys", onSelect: backToList }]}
      activeId="surveys"
      user={user}
      profile={profile}
    >
      {screen ?? (
        <Page>
          <div className="sv-head">
            <div>
              <h1 className="sv-title">Surveys</h1>
              <p className="sv-sub">Fill out a survey so your instructor can match you with study partners.</p>
            </div>
          </div>
          {error && <p className="sv-error">{error}</p>}
          {mySurveys?.map((s) => (
            <HoursRequestCard
              key={`request-${s.id}`}
              survey={s}
              user={user}
              service={service}
              onOpen={(request) => setHoursRequest({ surveyId: s.id, survey: s, request })}
            />
          ))}
          {visibleSurveys === undefined && !error && <p className="sv-hint">Loading surveys...</p>}
          {visibleSurveys?.length === 0 && (
            <p className="sv-hint">No surveys are open right now. Check back after your instructor sends one.</p>
          )}
          {visibleSurveys?.map((s) => (
            <div key={s.id} className="sv-card">
              <div className="sv-card-head">
                <div>
                  <h2 className="sv-h2">{s.title}</h2>
                  {s.description && <p className="sv-hint" style={{ margin: 0 }}>{s.description}</p>}
                </div>
                <button type="button" className="sv-btn sv-btn-primary" onClick={() => setSelected(s)}>Open survey</button>
              </div>
            </div>
          ))}
        </Page>
      )}
    </AppShell>
  );
}
