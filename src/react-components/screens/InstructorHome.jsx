import { useState } from "react";
import { INSTRUCTOR_CSS, instructorStyles as s } from "../../styles/themeStyles.js";

const PREVIEW = {
  group: "Group 3",
  members: ["Student A", "Student B", "Student C", "You"],
  meets: "Meets Wednesdays, 6:00-7:00 PM ET",
};

export const STEPS = [
  { time: "about 3 min", title: "Pick meeting windows", text: "Choose the times students can select, and set your matching rules." },
  { time: "2 min per student", title: "Students take the survey", text: "Share one link. Students mark when they're free and what's been hard." },
  { time: "about 5 min", title: "Review and publish", text: "Check the suggested groups, move anyone you like, then publish." },
];

export const FAQS = [
  { question: "How do I keep track of how groups are doing?", answer: "Answer coming soon." },
  { question: "What if a student doesn't fill out the survey?", answer: "Answer coming soon." },
];

function DisabledLink({ className, style, children }) {
  return <a aria-disabled="true" className={className} style={{ ...style, ...s.disabled }}>{children}</a>;
}

function FaqItem({ question, answer }) {
  const [open, setOpen] = useState(false);
  return (
    <details className="ih-faq" style={s.faqItem} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary style={s.faqSummary}>
        <span>{question}</span>
        <span aria-hidden="true" style={s.faqToggle}>{open ? "-" : "+"}</span>
      </summary>
      <div style={s.faqAnswer}>{answer}</div>
    </details>
  );
}

export default function InstructorHome() {
  return (
    <div style={s.content}>
      <style>{INSTRUCTOR_CSS}</style>
      <div className="ih-hero" style={s.hero}>
        <div>
          <h1 style={s.h1}>Give every student a small group they can be honest with.</h1>
          <p style={s.lead}>
            Students answer a 2-minute survey about when they can meet. You get suggested groups of classmates who can
            actually meet each week. Review them, adjust anything, and publish.
          </p>
          <div style={s.buttonColumn}>
            <a href="#create" className="ih-btn" style={s.primaryButton}>
              Set up reflection groups
              <span style={s.buttonBadge}>~10 min</span>
            </a>
            {/* <DisabledLink className="ih-btn" style={s.secondaryButton}>Upload groups I already have</DisabledLink>*/}
            <p style={s.finePrint}>Students see nothing until you open the survey, and no groups until you publish.</p>
          </div>
        </div>
        <div style={s.previewOuter}>
          <div style={s.previewLabel}>WHAT A STUDENT SEES</div>
          <div style={s.previewInner}>
            <div style={s.previewTitle}>Your group: {PREVIEW.group}</div>
            <div style={s.previewMembers}>{PREVIEW.members.join(" · ")}</div>
            <span style={s.previewMeeting}>{PREVIEW.meets}</span>
          </div>
        </div>
      </div>

      <section style={s.section} aria-labelledby="how-setup-works">
        <h2 id="how-setup-works" style={s.sectionTitle}>How setup works</h2>
        <ol className="ih-steps" style={s.steps}>
          {STEPS.map((step, i) => (
            <li key={step.title} style={s.stepCard}>
              <p style={s.stepLabel}>STEP {i + 1} · {step.time}</p>
              <h3 style={s.stepTitle}>{step.title}</h3>
              <p style={s.stepText}>{step.text}</p>
            </li>
          ))}
        </ol>
      </section>
      <section className="beta-disclaimer">
        <div style={s.buttonColumn}>
          <p style={s.lead}>
            See How it works! We have set up some demo groups for you to view and see how our groups matching system works
          </p>
          <a href="/groups-demo" className="ih-btn" style={s.secondaryButton}>
            See Demo Groups
          </a>
        </div>
      </section>
{/* This is intentionally Commented Out, feel free to uncomment and fill out the FAQ Stuff
      <section style={s.section} aria-labelledby="common-questions">
        <h2 id="common-questions" style={s.sectionTitle}>Common questions</h2>
        <div>{FAQS.map((f) => <FaqItem key={f.question} {...f} />)}</div>
      </section>*/}
    </div>
  );
}
