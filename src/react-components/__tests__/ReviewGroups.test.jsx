import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ReviewGroups from '@groups/ReviewGroups.jsx';

const user = { uid: 'prof' };
const survey = {
  id: 's1',
  title: 'Week 1',
  status: 'closed',
  questions: [
    { id: 'interests', type: 'interests' },
    { id: 'availability', type: 'availability' },
    { id: 'blocklist', type: 'blocklist' },
  ],
  targetStudentUids: [],
};
const roster = ['jane', 'john', 'mary', 'max', 'tom', 'joan'].map((uid) => ({
  uid,
  name: uid[0].toUpperCase() + uid.slice(1),
  email: `${uid}@x.edu`,
}));
const answer = (uid, available, extra = {}) => ({
  uid,
  name: uid[0].toUpperCase() + uid.slice(1),
  answers: {
    interests: extra.tags ?? [],
    availability: { available, ifNeeded: extra.ifNeeded ?? [] },
    blocklist: extra.blockList ?? [],
  },
});
const responses = [
  answer('jane', ['Tue-17', 'Thu-17', 'Mon-18'], { tags: ['Math'], blockList: ['john'] }),
  answer('john', ['Tue-17', 'Thu-17', 'Thu-18']),
  answer('mary', ['Tue-17', 'Thu-17']),
  answer('max', ['Tue-17', 'Thu-17', 'Mon-18']),
  answer('joan', ['Sat-10', 'Sat-11']),
];

const draft = {
  roundNumber: 1,
  status: 'draft',
  groups: [
    { id: 'g1', name: 'Group 1', memberIds: ['jane', 'max'], reviewed: true },
    { id: 'g2', name: 'Group 2', memberIds: ['john'], reviewed: false },
    { id: 'g3', name: 'Group 3', memberIds: ['mary'], reviewed: false },
  ],
  unplaced: [
    { uid: 'tom', reason: 'noResponse' },
    { uid: 'joan', reason: 'noOverlap' },
  ],
  removed: [],
  lastChange: '',
};

const publishableDraft = {
  ...draft,
  unplaced: [],
  removed: draft.unplaced.map(({ uid }) => uid),
};

let service;
beforeAll(() => {
  // jsdom does not implement the native modal methods.
  HTMLDialogElement.prototype.showModal ??= function () { this.open = true; };
  HTMLDialogElement.prototype.close ??= function () {
    this.open = false;
    this.dispatchEvent(new Event('close'));
  };
});

beforeEach(() => {
  service = {
    getSurvey: jest.fn().mockResolvedValue(survey),
    getStudents: jest.fn().mockResolvedValue(roster),
    getResponses: jest.fn().mockResolvedValue(responses),
    getLatestRound: jest.fn().mockResolvedValue(draft),
    saveRound: jest.fn().mockResolvedValue(),
    publishRound: jest.fn().mockResolvedValue(),
    askForHours: jest.fn().mockResolvedValue(),
  };
});

const renderPage = async () => {
  render(<ReviewGroups user={user} surveyId="s1" service={service} />);
  await screen.findByText(/Review proposed groups/);
};

test('shows the groups, the summary bar, and who needs a group', async () => {
  await renderPage();

  expect(screen.getByText('Round 1', { exact: false })).toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveTextContent('4 of 6 students placed');
  expect(screen.getByRole('status')).toHaveTextContent('2 students need a group');
  expect(screen.getByRole('status')).toHaveTextContent('1 of 3 groups reviewed');

  const needs = screen.getByRole('region', { name: 'Needs a group' });
  expect(within(needs).getByText('Tom')).toBeInTheDocument();
  expect(within(needs).getByText(/Didn't fill out the survey/)).toBeInTheDocument();
  expect(within(needs).getByText('Free only on Saturdays. No group shares that time.')).toBeInTheDocument();
});

test('the Move menu shows best fit, the 2-time rule, and a block list conflict', async () => {
  const u = userEvent.setup();
  await renderPage();

  await u.click(screen.getByRole('button', { name: 'Move John' }));
  const menu = screen.getByRole('menu', { name: 'Move John to' });

  expect(within(menu).getByText('Best fit')).toBeInTheDocument();
  expect(within(menu).getByText(/Block list conflict/)).toBeInTheDocument();
  expect(within(menu).getByText(/Jane has John on their block list/)).toBeInTheDocument();
  expect(within(menu).getByRole('menuitem', { name: 'Can’t move' })).toBeDisabled();
});

test('moving a student updates the groups, saves the draft, and can be undone', async () => {
  const u = userEvent.setup();
  await renderPage();

  await u.click(screen.getByRole('button', { name: 'Move John' }));
  await u.click(screen.getByRole('menuitem', { name: 'Move to Group 3' }));

  const group3 = screen.getByRole('region', { name: 'Group 3' });
  expect(within(group3).getByText('John')).toBeInTheDocument();
  expect(screen.getByText(/Last change: Moved John to Group 3/)).toBeInTheDocument();
  await waitFor(() => expect(service.saveRound).toHaveBeenCalled());
  expect(service.saveRound.mock.calls.at(-1)[2].groups[2].memberIds).toEqual(['mary', 'john']);

  await u.click(screen.getByRole('button', { name: 'Undo' }));
  expect(within(screen.getByRole('region', { name: 'Group 2' })).getByText('John')).toBeInTheDocument();
});

test('does not show the Reopen survey button or the Show answers switch', async () => {
  await renderPage();
  expect(screen.queryByRole('button', { name: 'Reopen survey' })).not.toBeInTheDocument();
  expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  expect(screen.queryByText(/Show answers/)).not.toBeInTheDocument();
});

test('Mark reviewed updates the count', async () => {
  const u = userEvent.setup();
  await renderPage();

  const group2 = screen.getByRole('region', { name: 'Group 2' });
  await u.click(within(group2).getByRole('button', { name: 'Mark reviewed' }));
  expect(screen.getByRole('status')).toHaveTextContent('2 of 3 groups reviewed');
});

const openAskForm = async (u) => {
  await u.click(screen.getByRole('button', { name: 'Place Joan in a group' }));
  await u.click(screen.getByRole('menuitem', { name: /Ask Joan to add hours/ }));
  return screen.getByRole('form', { name: 'Ask Joan to add hours' });
};

test('asking for hours sends the suggested windows and the chosen date, and shows it on the card', async () => {
  const u = userEvent.setup();
  await renderPage();

  const form = await openAskForm(u);
  fireEvent.change(within(form).getByLabelText('Answer by'), { target: { value: '2026-11-13' } });
  await u.click(within(form).getByRole('button', { name: 'Send request' }));

  // Tue 5 PM and Thu 5 PM are each free for four of Joan's classmates.
  expect(service.askForHours).toHaveBeenCalledWith('s1', 'joan', {
    suggested: ['Tue-17', 'Thu-17'],
    answerBy: '2026-11-13',
  });
  expect(await screen.findByText(/Asked for hours/)).toBeInTheDocument();
});

test('the request is not sent without a date', async () => {
  const u = userEvent.setup();
  await renderPage();

  const form = await openAskForm(u);
  await u.click(within(form).getByRole('button', { name: 'Send request' }));

  expect(service.askForHours).not.toHaveBeenCalled();
  expect(within(form).getByRole('alert')).toHaveTextContent('Choose the date you need an answer by.');
});

test('cancelling the ask sends nothing', async () => {
  const u = userEvent.setup();
  await renderPage();

  const form = await openAskForm(u);
  await u.click(within(form).getByRole('button', { name: 'Cancel' }));

  expect(service.askForHours).not.toHaveBeenCalled();
  expect(screen.queryByRole('form', { name: 'Ask Joan to add hours' })).not.toBeInTheDocument();
});

test('a closed survey reminds the instructor to reopen it after asking', async () => {
  const u = userEvent.setup();
  await renderPage();

  const form = await openAskForm(u);
  fireEvent.change(within(form).getByLabelText('Answer by'), { target: { value: '2026-11-13' } });
  await u.click(within(form).getByRole('button', { name: 'Send request' }));

  expect(await screen.findByText(/The survey is closed. Reopen it so Joan can answer./)).toBeInTheDocument();
});

test('an open survey shows no reopen reminder after asking', async () => {
  const u = userEvent.setup();
  service.getSurvey.mockResolvedValue({ ...survey, status: 'open' });
  await renderPage();

  const form = await openAskForm(u);
  fireEvent.change(within(form).getByLabelText('Answer by'), { target: { value: '2026-11-13' } });
  await u.click(within(form).getByRole('button', { name: 'Send request' }));

  expect(await screen.findByText('Asked Joan to add hours.')).toBeInTheDocument();
  expect(screen.queryByText(/Reopen it/)).not.toBeInTheDocument();
});

test('a round without warnings publishes after confirmation', async () => {
  const u = userEvent.setup();
  service.getLatestRound.mockResolvedValue({
    ...publishableDraft,
    groups: [
      { id: 'empty', name: 'Empty group', memberIds: [], reviewed: false },
      ...publishableDraft.groups,
    ],
  });
  await renderPage();

  await u.click(screen.getByRole('button', { name: 'Continue to publish' }));
  const dialog = within(screen.getByRole('dialog', { name: 'Publish groups' }));
  expect(service.publishRound).not.toHaveBeenCalled();
  expect(dialog.queryByRole('checkbox')).not.toBeInTheDocument();
  const preview = within(dialog.getByRole('region', { name: 'Student view preview' }));
  expect(preview.getByRole('heading', { name: 'Your reflection group: Group 1' })).toBeInTheDocument();
  expect(preview.getByText('Jane (you)')).toBeInTheDocument();
  expect(preview.queryByText('John')).not.toBeInTheDocument();
  await u.type(dialog.getByRole('textbox'), '  Welcome to the group  ');
  await u.click(dialog.getByRole('button', { name: 'Publish 3 groups' }));
  expect(await screen.findByText(/Groups published/)).toBeInTheDocument();
  expect(service.publishRound).toHaveBeenCalledWith('s1', user, expect.objectContaining({
    roundNumber: 1,
    studentNote: 'Welcome to the group',
    groups: expect.arrayContaining([
      expect.objectContaining({
        id: 'g1',
        meetingSlots: [
          { slot: 'Mon-18', ifNeeded: false },
          { slot: 'Tue-17', ifNeeded: false },
          { slot: 'Thu-17', ifNeeded: false },
        ],
      }),
    ]),
  }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Move John' })).not.toBeInTheDocument();
});

test('prevents a second confirmation while the publication write is pending', async () => {
  const u = userEvent.setup();
  let finishPublishing;
  service.getLatestRound.mockResolvedValue(publishableDraft);
  service.publishRound.mockReturnValue(new Promise((resolve) => { finishPublishing = resolve; }));
  await renderPage();

  await u.click(screen.getByRole('button', { name: 'Continue to publish' }));
  const dialog = within(screen.getByRole('dialog'));
  await u.click(dialog.getByRole('button', { name: 'Publish 3 groups' }));
  const pending = dialog.getByRole('button', { name: /Publishing/ });
  expect(pending).toBeDisabled();
  await u.click(pending);
  expect(service.publishRound).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('Groups published.')).not.toBeInTheDocument();

  finishPublishing();
  expect(await screen.findByText('Groups published.')).toBeInTheDocument();
});

test('retains the note after a failed publish and saves it on retry', async () => {
  const u = userEvent.setup();
  service.getLatestRound.mockResolvedValue(publishableDraft);
  service.publishRound.mockRejectedValueOnce(new Error('connection lost'));
  await renderPage();

  await u.click(screen.getByRole('button', { name: 'Continue to publish' }));
  const dialog = within(screen.getByRole('dialog'));
  await u.type(dialog.getByRole('textbox'), 'Welcome to the group');
  await u.click(dialog.getByRole('button', { name: 'Publish 3 groups' }));
  expect(await dialog.findByRole('alert')).toHaveTextContent('Could not publish: connection lost');
  expect(dialog.getByRole('textbox')).toHaveValue('Welcome to the group');
  expect(screen.queryByText('Groups published.')).not.toBeInTheDocument();

  await u.click(dialog.getByRole('button', { name: 'Publish 3 groups' }));
  expect(await screen.findByText('Groups published.')).toBeInTheDocument();
  expect(service.publishRound).toHaveBeenCalledTimes(2);
  expect(service.publishRound).toHaveBeenLastCalledWith('s1', user, expect.objectContaining({
    studentNote: 'Welcome to the group',
  }));
});

test('does not open the publish dialog when every group is empty', async () => {
  const u = userEvent.setup();
  service.getLatestRound.mockResolvedValue({
    ...draft,
    groups: [{ ...draft.groups[0], memberIds: [] }],
  });
  await renderPage();

  const publish = screen.getByRole('button', { name: 'Continue to publish' });
  expect(publish).toBeDisabled();
  await u.click(publish);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(service.publishRound).not.toHaveBeenCalled();
});

test('each student who needs a group appears in the publish checklist with their review reason', async () => {
  const u = userEvent.setup();
  await renderPage();

  await u.click(screen.getByRole('button', { name: 'Continue to publish' }));
  const dialog = within(screen.getByRole('dialog'));
  const tom = dialog.getByRole('checkbox', { name: /Tom still needs a group.*Didn't fill out the survey/ });
  const joan = dialog.getByRole('checkbox', { name: /Joan still needs a group.*Free only on Saturdays/ });
  const publish = dialog.getByRole('button', { name: 'Publish 3 groups' });
  expect(dialog.getByRole('status')).toHaveTextContent('0 of 2 accepted');
  await u.click(tom);
  expect(publish).toBeDisabled();
  await u.click(joan);
  expect(publish).toBeEnabled();
  await u.click(publish);
  expect(await screen.findByText(/2 students still need a group/)).toBeInTheDocument();
  expect(service.publishRound).toHaveBeenCalledTimes(1);
});

test('each scheduling warning needs its own acknowledgment and closing resets the checklist', async () => {
  const u = userEvent.setup();
  service.getLatestRound.mockResolvedValue({
    ...draft,
    groups: [
      draft.groups[0],
      { ...draft.groups[1], memberIds: ['john', 'mary'] },
      { ...draft.groups[2], memberIds: ['joan', 'tom'] },
    ],
    unplaced: [],
  });
  service.getResponses.mockResolvedValue(responses.map((response) =>
    response.uid === 'john' ? answer('john', [], { ifNeeded: ['Tue-17', 'Thu-17'] }) : response
  ));
  await renderPage();

  const open = screen.getByRole('button', { name: 'Continue to publish' });
  await u.click(open);
  const dialog = within(screen.getByRole('dialog'));
  const [ifNeeded, noSharedTime] = dialog.getAllByRole('checkbox');
  const publish = dialog.getByRole('button', { name: 'Publish 3 groups' });
  expect(ifNeeded).toHaveAccessibleName(/Group 2 relies on .*if needed.* Tue 5 PM, Thu 5 PM/);
  expect(noSharedTime).toHaveAccessibleName(/Group 3 has no fixed shared time/);
  expect(publish).toBeDisabled();
  await u.click(ifNeeded);
  expect(dialog.getByRole('status')).toHaveTextContent('1 of 2 accepted');
  expect(publish).toBeDisabled();
  await u.click(noSharedTime);
  expect(dialog.getByRole('status')).toHaveTextContent('2 of 2 accepted');
  expect(publish).toBeEnabled();
  await u.click(noSharedTime);
  expect(publish).toBeDisabled();
  await u.click(dialog.getByRole('button', { name: 'Back to review' }));

  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(service.publishRound).not.toHaveBeenCalled();
  await u.click(open);
  const reopened = within(screen.getByRole('dialog'));
  expect(reopened.getByRole('status')).toHaveTextContent('0 of 2 accepted');
  for (const warning of reopened.getAllByRole('checkbox')) await u.click(warning);
  await u.click(reopened.getByRole('button', { name: 'Publish 3 groups' }));
  expect(await screen.findByText(/Groups published/)).toBeInTheDocument();
  expect(service.publishRound).toHaveBeenCalledTimes(1);
});

test('a saved group with a block list conflict cannot be published', async () => {
  const u = userEvent.setup();
  service.getLatestRound.mockResolvedValue({
    ...draft,
    groups: [{ ...draft.groups[0], memberIds: ['jane', 'john'] }],
  });
  await renderPage();

  await u.click(screen.getByRole('button', { name: 'Continue to publish' }));
  const dialog = within(screen.getByRole('dialog'));
  expect(dialog.getByText('Group 1 has a block list conflict.')).toBeInTheDocument();
  expect(dialog.queryByRole('checkbox', { name: /block list conflict/ })).not.toBeInTheDocument();
  for (const warning of dialog.getAllByRole('checkbox')) await u.click(warning);
  expect(dialog.getByRole('button', { name: 'Publish 1 group' })).toBeDisabled();
  expect(service.publishRound).not.toHaveBeenCalled();
});

test('runs matching from the saved survey answers when there is no draft yet', async () => {
  service.getLatestRound.mockResolvedValue(null);
  await renderPage();

  await waitFor(() => expect(service.saveRound).toHaveBeenCalled());
  const saved = service.saveRound.mock.calls[0][2];
  expect(saved.roundNumber).toBe(1);
  expect(saved.groups.flatMap((g) => g.memberIds)).toEqual(expect.arrayContaining(['mary', 'max']));
  for (const g of saved.groups) {
    expect(g.memberIds.includes('jane') && g.memberIds.includes('john')).toBe(false);
  }
  expect(saved.unplaced).toEqual(expect.arrayContaining([{ uid: 'tom', reason: 'noResponse' }]));
});

test('shows an error when the survey cannot be found', async () => {
  service.getSurvey.mockResolvedValue(null);
  render(<ReviewGroups user={user} surveyId="missing" service={service} />);
  expect(await screen.findByRole('alert')).toHaveTextContent('This survey could not be found.');
});

test('"Place in Group N" on a Needs-a-group card moves the student into that group', async () => {
  const u = userEvent.setup();
  service.getLatestRound.mockResolvedValue({
    ...draft,
    groups: [draft.groups[0], draft.groups[1]],
    unplaced: [{ uid: 'mary', reason: 'noOverlap' }, ...draft.unplaced],
  });
  await renderPage();

  const needs = screen.getByRole('region', { name: 'Needs a group' });
  expect(within(needs).getByText('Shares Tue 5 PM and Thu 5 PM with Group 1.')).toBeInTheDocument();
  // Only Mary has a best-fit group, so hers is the only one-click place button.
  expect(within(needs).getAllByRole('button', { name: /^Place in Group/ })).toHaveLength(1);
  expect(screen.getByRole('status')).toHaveTextContent('3 of 6 students placed');

  await u.click(within(needs).getByRole('button', { name: 'Place in Group 1' }));

  expect(within(screen.getByRole('region', { name: 'Group 1' })).getByText('Mary')).toBeInTheDocument();
  expect(within(screen.getByRole('region', { name: 'Needs a group' })).queryByText('Mary')).not.toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveTextContent('4 of 6 students placed');
  expect(screen.getByRole('status')).toHaveTextContent('Last change: Moved Mary to Group 1');
  await waitFor(() => expect(service.saveRound).toHaveBeenCalledTimes(1));
  const saved = service.saveRound.mock.calls[0][2];
  expect(saved.groups[0].memberIds).toEqual(['jane', 'max', 'mary']);
  expect(saved.unplaced.map((e) => e.uid)).not.toContain('mary');
});

test('Remove from the student menu takes them out of the round', async () => {
  const u = userEvent.setup();
  await renderPage();

  await u.click(screen.getByRole('button', { name: 'Move John' }));
  await u.click(screen.getByRole('menuitem', { name: /Remove from this round/ }));

  expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  const group2 = screen.getByRole('region', { name: 'Group 2' });
  expect(within(group2).queryByText('John')).not.toBeInTheDocument();
  expect(within(group2).getByText(/No members yet/)).toBeInTheDocument();
  // The removed student no longer counts toward the total.
  expect(screen.getByRole('status')).toHaveTextContent('3 of 5 students placed');
  expect(screen.getByRole('status')).toHaveTextContent('Last change: Removed John from this round');
  await waitFor(() => expect(service.saveRound).toHaveBeenCalledTimes(1));
  const saved = service.saveRound.mock.calls[0][2];
  expect(saved.removed).toEqual(['john']);
  expect(saved.groups.flatMap((g) => g.memberIds)).not.toContain('john');
});

test('"+ Add group" adds an empty Group N', async () => {
  const u = userEvent.setup();
  await renderPage();
  expect(screen.queryByRole('region', { name: 'Group 4' })).not.toBeInTheDocument();

  await u.click(screen.getByRole('button', { name: '+ Add group' }));

  const group4 = screen.getByRole('region', { name: 'Group 4' });
  expect(within(group4).getByText(/No members yet/)).toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveTextContent('1 of 4 groups reviewed');
  expect(screen.getByRole('status')).toHaveTextContent('Last change: Added Group 4');
  await waitFor(() => expect(service.saveRound).toHaveBeenCalledTimes(1));
  expect(service.saveRound.mock.calls[0][2].groups.at(-1)).toEqual({ id: 'g4', name: 'Group 4', memberIds: [], reviewed: false });
});

test('"Run matching again" rebuilds the groups and skips removed students', async () => {
  const u = userEvent.setup();
  await renderPage();

  await u.click(screen.getByRole('button', { name: 'Move Max' }));
  await u.click(screen.getByRole('menuitem', { name: /Remove from this round/ }));
  await waitFor(() => expect(service.saveRound).toHaveBeenCalledTimes(1));

  await u.click(screen.getByRole('button', { name: 'Run matching again' }));

  expect(screen.getByRole('status')).toHaveTextContent('Last change: Ran matching again');
  expect(screen.queryByText('Max')).not.toBeInTheDocument();
  await waitFor(() => expect(service.saveRound).toHaveBeenCalledTimes(2));
  const saved = service.saveRound.mock.calls[1][2];
  const everyone = [...saved.groups.flatMap((g) => g.memberIds), ...saved.unplaced.map((e) => e.uid)];
  expect(everyone).not.toContain('max');
  expect(everyone).toEqual(expect.arrayContaining(['jane', 'john', 'mary', 'tom', 'joan']));
  expect(saved.removed).toEqual(['max']);
  // Matching still keeps Jane away from John, who is on her block list.
  for (const g of saved.groups) {
    expect(g.memberIds.includes('jane') && g.memberIds.includes('john')).toBe(false);
  }
});

test('a load that throws shows "Could not load this survey: <msg>"', async () => {
  service.getSurvey.mockRejectedValue(new Error('permission denied'));
  render(<ReviewGroups user={user} surveyId="s1" service={service} />);

  expect(await screen.findByRole('alert')).toHaveTextContent('Could not load this survey: permission denied');
  expect(screen.queryByText(/Review proposed groups/)).not.toBeInTheDocument();
  expect(screen.queryByText('Loading groups...')).not.toBeInTheDocument();
});

test('a failed saveRound shows "Could not save your changes: <msg>"', async () => {
  const u = userEvent.setup();
  service.saveRound.mockRejectedValue(new Error('offline'));
  await renderPage();

  await u.click(within(screen.getByRole('region', { name: 'Group 2' })).getByRole('button', { name: 'Mark reviewed' }));

  expect(await screen.findByRole('alert')).toHaveTextContent('Could not save your changes: offline');
  await waitFor(() => expect(screen.queryByText('Saving...')).not.toBeInTheDocument());
});

test('a failed askForHours shows "Could not send the request: <msg>"', async () => {
  const u = userEvent.setup();
  service.askForHours.mockRejectedValue(new Error('quota exceeded'));
  await renderPage();

  const form = await openAskForm(u);
  fireEvent.change(within(form).getByLabelText('Answer by'), { target: { value: '2026-11-13' } });
  await u.click(within(form).getByRole('button', { name: 'Send request' }));

  expect(await screen.findByRole('alert')).toHaveTextContent('Could not send the request: quota exceeded');
  expect(screen.queryByText(/Asked for hours/)).not.toBeInTheDocument();
  expect(screen.queryByText(/Asked Joan to add hours/)).not.toBeInTheDocument();
  expect(service.saveRound).not.toHaveBeenCalled();
});
