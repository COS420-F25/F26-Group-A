import { useState } from "react";
import AppShell from "@utils/ui.jsx";
import StudentHoursRequest from "@survey/StudentHoursRequest";
import { createDemoHoursRequestService, DEMO_PROFILE, DEMO_STUDENT } from "@survey/demoHoursRequestService";

// Open /hours-request-demo to see the page with sample data.
// Add ?survey=closed to see it before the instructor reopens the survey.
function statusFromUrl() {
  if (typeof window === "undefined") return "open";
  return new URLSearchParams(window.location.search).get("survey") === "closed" ? "closed" : "open";
}

export default function HoursRequestDemoPage({ surveyStatus }) {
  const [service] = useState(() => createDemoHoursRequestService({ surveyStatus: surveyStatus ?? statusFromUrl() }));
  return (
    <AppShell>
      <div className="sv-banner" role="note">
        Demo mode: sample student, nothing is saved. Refresh the page to start over.
      </div>
      <StudentHoursRequest
        survey={service.survey}
        request={service.request}
        user={DEMO_STUDENT}
        profile={DEMO_PROFILE}
        service={service}
      />
    </AppShell>
  );
}
