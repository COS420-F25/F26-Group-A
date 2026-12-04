import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ReflectionGroups, { StudentReflectionGroups } from "@groups/ReflectionGroups.jsx";
import { loadReflectionGroups, loadStudentReflectionGroup } from "@groups/reflectionGroupsService";

jest.mock("@groups/reflectionGroupsService", () => ({
  loadReflectionGroups: jest.fn(),
  loadStudentReflectionGroup: jest.fn(),
}));

const firstGroup = {
  id: "r1-g1",
  name: "Group 1",
  members: [{ uid: "avery", name: "Avery Smith" }],
  meetingSlots: [],
};
const jacksGroup = {
  id: "r1-g2",
  name: "Group 2",
  members: [
    { uid: "jack-account", name: "Jack Doe" },
    { uid: "maya", name: "Maya Chen" },
  ],
  meetingSlots: [{ slot: "Thu-17", ifNeeded: true }],
};
const publishedRound = {
  surveyId: "survey-17",
  surveyTitle: "COS 420",
  roundNumber: 1,
  studentNote: "Welcome to your reflection group.",
  groups: [firstGroup, jacksGroup],
};
const showPage = (onOpenChannel) => render(
  <ReflectionGroups instructorUid="instructor" onOpenChannel={onOpenChannel} />,
);
const startPreview = async (user) => {
  await user.click(await screen.findByRole("button", { name: "Preview as student" }));
};

beforeEach(() => {
  loadReflectionGroups.mockReset().mockResolvedValue(publishedRound);
  loadStudentReflectionGroup.mockReset();
});

describe("published round display", () => {
  test("shows the published round, note, member list, and meeting options", async () => {
    showPage();

    expect(await screen.findByText("COS 420 · Round 1")).toBeVisible();
    expect(loadReflectionGroups).toHaveBeenCalledWith("instructor");
    expect(within(screen.getByRole("region", { name: "Note to students" })).getByText(publishedRound.studentNote))
      .toBeVisible();
    expect(within(screen.getByRole("list", { name: "Group 2 members" })).getByText("Maya Chen")).toBeVisible();
    expect(screen.getByText("Thu 5 PM (if needed)")).toHaveAttribute("data-if-needed", "true");
    expect(screen.getByText(/Self-scheduling.*No shared time/)).toBeVisible();
  });

  test("keeps the preview available when no round has been published", async () => {
    const user = userEvent.setup();
    loadReflectionGroups.mockResolvedValue(null);
    showPage();

    expect(await screen.findByText("Published groups will appear here.")).toBeVisible();
    await startPreview(user);
    expect(screen.getByRole("status")).toHaveTextContent("Publish a round that includes Jack Doe");
    expect(screen.queryByRole("article")).not.toBeInTheDocument();
  });

  test("displays a load error and shows the round after a successful retry", async () => {
    const user = userEvent.setup();
    loadReflectionGroups.mockRejectedValueOnce(new Error("connection lost"));
    showPage();

    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load reflection groups.");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("COS 420 · Round 1")).toBeVisible();
    expect(loadReflectionGroups).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("Jack Doe student preview", () => {
  test("shows only Jack's group until the instructor returns to the full roster", async () => {
    const user = userEvent.setup();
    showPage();

    await startPreview(user);
    expect(screen.getAllByRole("article")).toHaveLength(1);
    expect(screen.getByRole("heading", { name: "Your reflection group: Group 2" })).toBeVisible();
    expect(screen.getByText("Jack Doe (you)")).toBeVisible();
    expect(screen.getByText("Maya Chen")).toBeVisible();
    expect(screen.queryByText("Avery Smith")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Back to all groups" }));
    expect(screen.getAllByRole("article")).toHaveLength(2);
    expect(screen.getByText("Avery Smith")).toBeVisible();
  });

  test("does not reveal another group's roster if Jack has no assignment", async () => {
    const user = userEvent.setup();
    loadReflectionGroups.mockResolvedValue({ ...publishedRound, groups: [firstGroup] });
    showPage();

    await startPreview(user);
    expect(screen.getByRole("status")).toHaveTextContent("Jack Doe does not have a published group in this round.");
    expect(screen.queryByRole("article")).not.toBeInTheDocument();
    expect(screen.queryByText("Avery Smith")).not.toBeInTheDocument();
  });

  test("does not choose a group when multiple roster entries have Jack's name", async () => {
    const user = userEvent.setup();
    loadReflectionGroups.mockResolvedValue({
      ...publishedRound,
      groups: [
        { ...firstGroup, members: [{ uid: "another-jack", name: "JACK DOE" }] },
        jacksGroup,
      ],
    });
    showPage();

    await startPreview(user);
    expect(screen.getByRole("status")).toHaveTextContent("More than one published assignment matches Jack Doe.");
    expect(screen.queryByRole("article")).not.toBeInTheDocument();
  });

});

describe("channel starter control", () => {
  test("keeps the instructor on the same page when no channel handler is configured", async () => {
    const user = userEvent.setup();
    showPage();

    const openChannel = await screen.findByRole("button", { name: "Open Channel for Group 2" });
    const beforeClick = window.location.href;
    expect(openChannel).toHaveTextContent("Open Channel >");
    await user.click(openChannel);
    expect(window.location.href).toBe(beforeClick);
    expect(screen.getAllByRole("article")).toHaveLength(2);
    expect(loadReflectionGroups).toHaveBeenCalledTimes(1);
  });

  test("passes each group's published identity to the future channel handler", async () => {
    const user = userEvent.setup();
    const onOpenChannel = jest.fn();
    showPage(onOpenChannel);

    await user.click(await screen.findByRole("button", { name: "Open Channel for Group 1" }));
    await user.click(screen.getByRole("button", { name: "Open Channel for Group 2" }));
    expect(onOpenChannel).toHaveBeenNthCalledWith(1, { surveyId: "survey-17", groupId: "r1-g1" });
    expect(onOpenChannel).toHaveBeenNthCalledWith(2, { surveyId: "survey-17", groupId: "r1-g2" });
  });

  test("exposes only Jack's channel control inside the student preview", async () => {
    const user = userEvent.setup();
    const onOpenChannel = jest.fn();
    showPage(onOpenChannel);

    await startPreview(user);
    expect(screen.queryByRole("button", { name: "Open Channel for Group 1" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Open Channel for Group 2" }));
    expect(onOpenChannel).toHaveBeenCalledTimes(1);
    expect(onOpenChannel).toHaveBeenCalledWith({ surveyId: "survey-17", groupId: "r1-g2" });
  });
});

describe("signed-in student view", () => {
  const assignment = {
    surveyId: publishedRound.surveyId,
    surveyTitle: publishedRound.surveyTitle,
    roundNumber: publishedRound.roundNumber,
    studentNote: publishedRound.studentNote,
    group: jacksGroup,
  };

  test("shows the student's own group and note without instructor preview controls", async () => {
    loadStudentReflectionGroup.mockResolvedValue(assignment);
    render(<StudentReflectionGroups studentUid="maya" />);

    expect(await screen.findByRole("heading", { name: "Your reflection group: Group 2" })).toBeVisible();
    expect(screen.getByText("Maya Chen (you)")).toBeVisible();
    expect(screen.getByText("Jack Doe")).toBeVisible();
    expect(screen.getByText(assignment.studentNote)).toBeVisible();
    expect(screen.getByText("Thu 5 PM (if needed)")).toBeVisible();
    expect(screen.getAllByRole("article")).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Preview as student" })).not.toBeInTheDocument();
    expect(loadStudentReflectionGroup).toHaveBeenCalledWith("maya");
    expect(loadReflectionGroups).not.toHaveBeenCalled();
  });

  test("shows the student's empty state when they have no published group", async () => {
    loadStudentReflectionGroup.mockResolvedValue(null);
    render(<StudentReflectionGroups studentUid="maya" />);

    expect(await screen.findByText("Your group will appear here once it is published.")).toBeVisible();
    expect(screen.queryByRole("article")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Preview as student" })).not.toBeInTheDocument();
  });

  test("can retry the student lookup after a load failure", async () => {
    const user = userEvent.setup();
    loadStudentReflectionGroup.mockRejectedValueOnce(new Error("connection lost")).mockResolvedValue(assignment);
    render(<StudentReflectionGroups studentUid="maya" />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load reflection groups.");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Maya Chen (you)")).toBeVisible();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
