import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import PublishGroupDialog from "@groups/PublishGroupDialog.jsx";

const review = {
    roundNumber: 1,
    studentCount: 4,
    groupCount: 1,
    instructorName: "Prof. Smith",
    warnings: [],
    preview: null,
};

beforeAll(() => {
    // jsdom does not implement the browser's modal method.
    HTMLDialogElement.prototype.showModal ??= function () {
        this.open = true;
    };
    HTMLDialogElement.prototype.close ??= function () {
        this.open = false;
        this.dispatchEvent(new Event("close"));
    };
});

test("updates the note counts as the instructor types", async () => {
    const user = userEvent.setup();
    render(<PublishGroupDialog review={review} />);

    const note = screen.getByRole("textbox", {
        name: "Note to Students (Optional)",
    });
    expect(note).toHaveAttribute("maxlength", "500");
    expect(screen.getByText("0 words · 0 / 500 characters")).toBeInTheDocument();

    await user.type(note, "Welcome to the group");

    expect(screen.getByText("4 words · 20 / 500 characters")).toBeInTheDocument();
    expect(note).toHaveAccessibleDescription(/This note is saved with the published round\./);
});

test("passes the trimmed note to onConfirm when Publish is clicked", async () => {
    const user = userEvent.setup();
    const onConfirm = jest.fn();
    render(<PublishGroupDialog review={review} onConfirm={onConfirm} />);

    const note = screen.getByRole("textbox", { name: "Note to Students (Optional)" });
    await user.type(note, "  Welcome to the group  ");
    await user.click(screen.getByRole("button", { name: "Publish 1 group" }));

    expect(onConfirm).toHaveBeenCalledWith("Welcome to the group");
});

test("allows publishing with a blank note", async () => {
    const user = userEvent.setup();
    const onConfirm = jest.fn();
    render(<PublishGroupDialog review={review} onConfirm={onConfirm} />);

    await user.click(screen.getByRole("button", { name: "Publish 1 group" }));

    expect(onConfirm).toHaveBeenCalledWith("");
});

const warnings = [
  { id: "shared-time", title: "Group 1 has no shared time.", message: "Members will need to self-schedule." },
  { id: "availability", title: "Group 2 relies on if-needed times.", message: "Ask members to confirm." },
];
const blocker = {
  id: "block-list",
  title: "Group 1 has a block list conflict.",
  message: "Move one of the students before publishing.",
};

describe("dialog summary and dismissal", () => {
  test.each([
    [1, 1, "1 student in 1 group", "Publish 1 group"],
    [4, 2, "4 students in 2 groups", "Publish 2 groups"],
  ])("opens with the round summary for %i students and %i groups", (studentCount, groupCount, summary, action) => {
    render(<PublishGroupDialog review={{ ...review, studentCount, groupCount }} onConfirm={jest.fn()} />);

    const dialog = screen.getByRole("dialog", { name: "Publish groups" });
    expect(dialog).toBeVisible();
    expect(within(dialog).getByText(`${summary} · Prof. Smith`)).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: action })).toBeEnabled();
  });

  test.each(["Close publish dialog", "Back to review"])("%s closes the dialog without publishing", async (action) => {
    const user = userEvent.setup();
    const onClose = jest.fn();
    const onConfirm = jest.fn();
    render(<PublishGroupDialog review={review} onClose={onClose} onConfirm={onConfirm} />);

    await user.click(screen.getByRole("button", { name: action }));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("publish warnings and blockers", () => {
  test("requires every warning and disables Publish again when one is unchecked", async () => {
    const user = userEvent.setup();
    const onConfirm = jest.fn();
    render(<PublishGroupDialog review={{ ...review, warnings }} onConfirm={onConfirm} />);

    const first = screen.getByRole("checkbox", { name: /Group 1 has no shared time/ });
    const second = screen.getByRole("checkbox", { name: /Group 2 relies on if-needed times/ });
    const publish = screen.getByRole("button", { name: "Publish 1 group" });
    expect(publish).toBeDisabled();

    await user.click(first);
    expect(screen.getByRole("status")).toHaveTextContent("1 of 2 accepted");
    expect(publish).toBeDisabled();

    await user.click(second);
    expect(screen.getByRole("status")).toHaveTextContent("2 of 2 accepted");
    expect(publish).toBeEnabled();

    await user.click(second);
    expect(publish).toBeDisabled();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  test("keeps Publish disabled for a block list conflict even after warnings are accepted", async () => {
    const user = userEvent.setup();
    const onConfirm = jest.fn();
    render(
      <PublishGroupDialog
        review={{ ...review, warnings: warnings.slice(0, 1) }}
        blockers={[blocker]}
        onConfirm={onConfirm}
      />,
    );

    expect(screen.getByText(blocker.message)).toBeVisible();
    expect(screen.queryByRole("checkbox", { name: /block list conflict/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole("checkbox"));
    const publish = screen.getByRole("button", { name: "Publish 1 group" });
    expect(publish).toBeDisabled();
    await user.click(publish);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  test("includes each unplaced student's reason in the acknowledgement checklist", async () => {
    const user = userEvent.setup();
    const onConfirm = jest.fn();
    render(
      <PublishGroupDialog
        review={review}
        unplacedStudents={[
          { uid: "jack", name: "Jack Doe", reason: "No shared meeting times." },
          { uid: "maya", name: "Maya Chen", reason: "No survey response." },
        ]}
        onConfirm={onConfirm}
      />,
    );

    const publish = screen.getByRole("button", { name: "Publish 1 group" });
    await user.click(screen.getByRole("checkbox", { name: /Jack Doe still needs a group.*No shared meeting times/ }));
    expect(publish).toBeDisabled();
    await user.click(screen.getByRole("checkbox", { name: /Maya Chen still needs a group.*No survey response/ }));
    await user.click(publish);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});

describe("pending publication and errors", () => {
  test("disables editing, dismissal, and confirmation while publishing", async () => {
    const user = userEvent.setup();
    const onConfirm = jest.fn();
    const onClose = jest.fn();
    render(
      <PublishGroupDialog
        review={{ ...review, warnings: warnings.slice(0, 1) }}
        publishing
        onClose={onClose}
        onConfirm={onConfirm}
      />,
    );

    expect(screen.getByRole("textbox")).toBeDisabled();
    expect(screen.getByRole("checkbox")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Close publish dialog" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Back to review" })).toBeDisabled();
    const publish = screen.getByRole("button", { name: /Publishing/ });
    expect(publish).toBeDisabled();
    await user.click(publish);
    expect(onConfirm).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  test("prevents the browser from dismissing the dialog with Escape while publishing", () => {
    render(<PublishGroupDialog review={review} publishing onConfirm={jest.fn()} />);

    // Browsers dispatch a cancel event on a modal when Escape is pressed.
    const cancel = new Event("cancel", { cancelable: true });
    fireEvent(screen.getByRole("dialog"), cancel);
    expect(cancel.defaultPrevented).toBe(true);
  });

  test("shows the publish error and retains the note when retry becomes available", async () => {
    const user = userEvent.setup();
    const onConfirm = jest.fn();
    const { rerender } = render(<PublishGroupDialog review={review} onConfirm={onConfirm} />);

    await user.type(screen.getByRole("textbox"), "Welcome to the group");
    rerender(<PublishGroupDialog review={review} onConfirm={onConfirm} publishing />);
    rerender(
      <PublishGroupDialog
        review={review}
        onConfirm={onConfirm}
        error="Could not publish: connection lost"
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent("Could not publish: connection lost");
    expect(screen.getByRole("textbox")).toHaveValue("Welcome to the group");
    await user.click(screen.getByRole("button", { name: "Publish 1 group" }));
    expect(onConfirm).toHaveBeenCalledWith("Welcome to the group");
  });
});

describe("student group preview", () => {
  const preview = {
    group: { id: "g2", name: "Group 2", memberIds: ["jack", "maya"] },
    viewerUid: "jack",
    studentsById: {
      jack: { uid: "jack", name: "Jack Doe", email: "jack@example.test" },
      maya: { uid: "maya", name: "Maya Chen" },
      avery: { uid: "avery", name: "Avery Smith" },
    },
  };

  const renderPreview = (meetingSlots) => {
    render(
      <PublishGroupDialog
        review={{ ...review, preview: { ...preview, group: { ...preview.group, meetingSlots } } }}
      />,
    );
    return within(screen.getByRole("region", { name: "Student view preview" }));
  };

  test("shows only the selected group's members and labels if-needed meeting options", () => {
    const panel = renderPreview([{ slot: "Mon-18", ifNeeded: false }, { slot: "Thu-17", ifNeeded: true }]);

    expect(panel.getByRole("heading", { name: "Your reflection group: Group 2" })).toBeVisible();
    expect(panel.getByText("Jack Doe (you)")).toBeVisible();
    expect(panel.getByText("Maya Chen")).toBeVisible();
    expect(panel.queryByText("Avery Smith")).not.toBeInTheDocument();
    expect(panel.queryByText("jack@example.test")).not.toBeInTheDocument();
    expect(panel.getByText("Mon 6 PM")).not.toHaveAttribute("data-if-needed");
    expect(panel.getByText("Thu 5 PM (if needed)")).toHaveAttribute("data-if-needed", "true");
  });

  test.each([
    [[], /Self-scheduling.*No shared time/],
    [null, /Meeting options are unavailable for this group/],
  ])("handles meeting options %p with the correct fallback", (meetingSlots, message) => {
    const panel = renderPreview(meetingSlots);
    expect(panel.getByText(message)).toBeVisible();
    expect(panel.queryByRole("list", { name: "Meeting options" })).not.toBeInTheDocument();
  });

  test("omits the student preview when no group was supplied", () => {
    render(<PublishGroupDialog review={review} />);
    expect(screen.queryByRole("region", { name: "Student view preview" })).not.toBeInTheDocument();
  });
});
