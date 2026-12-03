import { HOURS_REPLY, windowLabel } from "@groups/groupMatchingRound";
import { HOUR_REQUEST_MESSAGE } from "@groups/groupRounds";
import { answerByLabel } from "@utils/time";

// Times are shown as the instructor entered them. There is no conversion yet.
export const TIME_ZONE = { name: "Eastern Time (ET)", short: "ET" };

const style = {
  card: {
    background: "color-mix(in srgb, var(--if-needed) 6%, var(--surface))",
    border: "2px solid var(--if-needed)",
    borderRadius: 12,
    padding: "1.25rem",
  },
  eyebrow: { fontSize: 12, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: "var(--if-needed)", margin: 0 },
  chip: {
    display: "inline-block", fontSize: 13, fontWeight: 600, padding: "4px 12px", borderRadius: 999,
    border: "1px solid var(--if-needed)", background: "color-mix(in srgb, var(--if-needed) 14%, var(--background))",
  },
  choice: { display: "block", width: "100%", marginTop: 10 },
};

// The request and the three ways to answer it. It holds no state:
// the page decides what each answer does.
export default function AvailabilityRequestCard({ request, suggested = [], onReply, disabled = false }) {
  const answerBy = answerByLabel(request.answerBy);
  return (
    <section aria-label="Request from your instructor" style={style.card}>
      <p style={style.eyebrow}>Request from your instructor</p>
      <h2 className="sv-h2" style={{ margin: "0.4rem 0 0.6rem" }}>{request.message || HOUR_REQUEST_MESSAGE}</h2>
      <p className="sv-sub">
        Your instructor is still forming groups.
        {suggested.length > 0 && " These times work for several classmates."} This is only about meeting times.
      </p>
      {suggested.length > 0 && (
        <ul aria-label="Suggested times" style={{ display: "flex", flexWrap: "wrap", gap: 8, listStyle: "none", padding: 0, margin: "0.75rem 0 0.25rem" }}>
          {suggested.map((slot) => (
            <li key={slot} style={style.chip}>{windowLabel(slot)} {TIME_ZONE.short}</li>
          ))}
        </ul>
      )}
      {suggested.length > 0 && (
        <button type="button" className="sv-btn sv-btn-primary" style={style.choice} disabled={disabled} onClick={() => onReply(HOURS_REPLY.ADDED)}>
          Add these hours as &quot;If needed&quot;
        </button>
      )}
      <button type="button" className="sv-btn" style={style.choice} disabled={disabled} onClick={() => onReply(HOURS_REPLY.OWN_TIME)}>
        Put me in a group that picks its own time
      </button>
      <button type="button" className="sv-btn" style={style.choice} disabled={disabled} onClick={() => onReply(HOURS_REPLY.INSTRUCTOR_DECIDES)}>
        My instructor can decide
      </button>
      <p className="sv-hint" style={{ margin: "0.9rem 0 0" }}>
        {answerBy && <span>Answer by {answerBy}. </span>}
        <span>Your instructor sees only which option you pick.</span>
      </p>
    </section>
  );
}
