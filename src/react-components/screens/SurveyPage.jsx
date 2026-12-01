import RoleGate from "../../RoleGate.jsx";
import InstructorSurveys from "@survey/InstructorSurveys";
import StudentSurveys from "@survey/StudentSurveys";

export default function SurveyPage() {
  return (
    <RoleGate>
      {({ user, profile }) =>
        profile.role === "instructor" ? (
          <InstructorSurveys user={user} profile={profile} />
        ) : (
          <StudentSurveys user={user} profile={profile} />
        )
      }
    </RoleGate>
  );
}
