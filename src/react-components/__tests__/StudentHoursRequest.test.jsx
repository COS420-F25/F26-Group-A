import '@testing-library/jest-dom';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import StudentHoursRequest from '@survey/StudentHoursRequest.jsx';

const user = { uid: 'john-smith', email: 'john@example.edu' };
const profile = { role: 'student', displayName: 'John Smith' };
const weekdayEvenings = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].flatMap((day) => [`${day}-17`, `${day}-18`, `${day}-19`]);
const survey = {
  id: 's1',
  title: 'Week 1 reflection groups',
  status: 'open',
  questions: [
    { id: 'interests', type: 'interests', label: 'Interests' },
    { id: 'availability', type: 'availability', label: 'Availability' },
  ],
  startHour: 8,
  endHour: 22,
  offeredWindows: weekdayEvenings,
};
const request = {
  uid: 'john-smith',
  message: 'Can you add an hour or two?',
  askedAt: '2026-11-06T15:00:00Z',
  suggested: ['Wed-18', 'Wed-19'],
  answerBy: '2026-11-13',
};
const savedAnswers = {
  interests: ['Math'],
  availability: { available: ['Mon-17', 'Mon-18'], ifNeeded: ['Thu-19'] },
};

let service;
beforeEach(() => {
  service = {
    getMyResponse: jest.fn().mockResolvedValue({ uid: 'john-smith', answers: savedAnswers }),
    saveResponse: jest.fn().mockResolvedValue(),
    saveHoursReply: jest.fn().mockResolvedValue(),
  };
});

const renderPage = async (props = {}) => {
  const view = render(
    <StudentHoursRequest survey={survey} request={request} user={user} profile={profile} service={service} {...props} />,
  );
  await screen.findByRole('group', { name: 'Weekly availability chart' });
  return view;
};

const card = () => screen.getByRole('region', { name: 'Request from your instructor' });

test('the page shows the request, the suggested times and the answer-by date', async () => {
  await renderPage();

  expect(screen.getByRole('heading', { name: 'Can you add an hour or two?' })).toBeInTheDocument();
  expect(within(card()).getByText('Wed 6–7 PM ET')).toBeInTheDocument();
  expect(within(card()).getByText('Wed 7–8 PM ET')).toBeInTheDocument();
  expect(within(card()).getByText(/Answer by Fri, Nov 13\./)).toBeInTheDocument();
  expect(screen.getByText('Your answers are saved. Only your meeting times can change now.')).toBeInTheDocument();
  expect(screen.getByText(/This request names no group and no classmate/)).toBeInTheDocument();
});

test('the grid shows only the offered hours, with weekends not offered', async () => {
  await renderPage();

  expect(screen.getByText('5 PM')).toBeInTheDocument();
  expect(screen.getByText('7 PM')).toBeInTheDocument();
  expect(screen.queryByText('8 PM')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Sat 5 PM, not offered' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Wed 6 PM, suggested by your instructor' })).toBeEnabled();
});

test('adding the suggested hours saves them as if-needed together with the reply, in one call', async () => {
  const u = userEvent.setup();
  await renderPage();

  await u.click(screen.getByRole('button', { name: 'Add these hours as "If needed"' }));

  expect(service.saveHoursReply).toHaveBeenCalledTimes(1);
  expect(service.saveHoursReply).toHaveBeenCalledWith(
    's1',
    user,
    profile,
    { interests: ['Math'], availability: { available: ['Mon-17', 'Mon-18'], ifNeeded: ['Wed-18', 'Wed-19', 'Thu-19'] } },
    { choice: 'added', forAskedAt: '2026-11-06T15:00:00Z' },
  );
  expect(service.saveResponse).not.toHaveBeenCalled();
});

test('adding the suggested hours changes exactly Wed 6 PM and Wed 7 PM on the grid', async () => {
  const u = userEvent.setup();
  await renderPage();
  const marked = () =>
    screen.getAllByRole('button', { pressed: true }).filter((el) => el.dataset.slot).map((el) => el.dataset.slot).sort();
  expect(marked()).toEqual(['Mon-17', 'Mon-18', 'Thu-19']);

  await u.click(screen.getByRole('button', { name: 'Add these hours as "If needed"' }));

  expect(marked()).toEqual(['Mon-17', 'Mon-18', 'Thu-19', 'Wed-18', 'Wed-19']);
  expect(screen.getByRole('button', { name: /Wed 6 PM/ })).toHaveAttribute('data-if-needed', 'true');
  expect(screen.getByRole('button', { name: /Wed 7 PM/ })).toHaveAttribute('data-if-needed', 'true');
});

test('choosing a group that picks its own time saves the reply and leaves the hours as they were', async () => {
  const u = userEvent.setup();
  await renderPage();

  await u.click(screen.getByRole('button', { name: 'Put me in a group that picks its own time' }));

  expect(service.saveHoursReply).toHaveBeenCalledWith('s1', user, profile, savedAnswers, {
    choice: 'ownTime',
    forAskedAt: '2026-11-06T15:00:00Z',
  });
});

test('letting the instructor decide saves the reply and leaves the hours as they were', async () => {
  const u = userEvent.setup();
  await renderPage();

  await u.click(screen.getByRole('button', { name: 'My instructor can decide' }));

  expect(service.saveHoursReply).toHaveBeenCalledWith('s1', user, profile, savedAnswers, {
    choice: 'instructorDecides',
    forAskedAt: '2026-11-06T15:00:00Z',
  });
});

test('hours edited on the grid but not saved are not sent with an own-time reply', async () => {
  const u = userEvent.setup();
  await renderPage();

  fireEvent.click(screen.getByRole('button', { name: 'Tue 5 PM' }), { detail: 0 });
  await u.click(screen.getByRole('button', { name: 'Put me in a group that picks its own time' }));

  expect(service.saveHoursReply.mock.calls[0][3]).toEqual(savedAnswers);
});

test('after a reply the choices are replaced by a thank-you', async () => {
  const u = userEvent.setup();
  await renderPage();

  await u.click(screen.getByRole('button', { name: 'My instructor can decide' }));

  expect(await screen.findByText('Thanks. Your instructor has your answer.')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'My instructor can decide' })).not.toBeInTheDocument();
});

test('Update my hours saves the grid as edited and sends no reply', async () => {
  const u = userEvent.setup();
  await renderPage();

  fireEvent.click(screen.getByRole('button', { name: 'Tue 5 PM' }), { detail: 0 });
  await u.click(screen.getByRole('button', { name: 'Update my hours' }));

  expect(service.saveResponse).toHaveBeenCalledWith('s1', user, profile, {
    interests: ['Math'],
    availability: { available: ['Mon-17', 'Mon-18'], ifNeeded: ['Tue-17', 'Thu-19'] },
  });
  expect(service.saveHoursReply).not.toHaveBeenCalled();
  expect(await screen.findByText('Your hours are updated.')).toBeInTheDocument();
});

test('a permission-denied error names what failed, the function, and what to do', async () => {
  const u = userEvent.setup();
  service.saveHoursReply.mockRejectedValue({ code: 'permission-denied', message: 'Missing or insufficient permissions.' });
  await renderPage();

  await u.click(screen.getByRole('button', { name: 'My instructor can decide' }));

  const alert = await screen.findByRole('alert');
  expect(alert).toHaveTextContent('Your answer was not saved.');
  expect(alert).toHaveTextContent('Updating meeting times needs the survey to be open.');
  expect(alert).toHaveTextContent('Ask your instructor to reopen it.');
  expect(screen.getByRole('button', { name: 'My instructor can decide' })).toBeEnabled();
});

test('any other save error names what failed, the function, and what to do', async () => {
  const u = userEvent.setup();
  service.saveResponse.mockRejectedValue({ code: 'unavailable', message: 'The network is down.' });
  await renderPage();

  await u.click(screen.getByRole('button', { name: 'Update my hours' }));

  const alert = await screen.findByRole('alert');
  expect(alert).toHaveTextContent('Your hours were not saved. Updating meeting times failed: The network is down. Try again.');
});

test('no classmate name and no group name appear on the page', async () => {
  const { container } = await renderPage();

  expect(container).not.toHaveTextContent(/Group \d/);
  for (const classmate of ['Jane Doe', 'John Doe', 'Jane Smith', 'Sam Park', 'Mary Major']) {
    expect(container).not.toHaveTextContent(classmate);
  }
});

test('a request with no suggestions hides the chips and the add button', async () => {
  await renderPage({ request: { ...request, suggested: [] } });

  expect(screen.queryByRole('button', { name: 'Add these hours as "If needed"' })).not.toBeInTheDocument();
  expect(screen.queryByText(/These times work for several classmates/)).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Put me in a group that picks its own time' })).toBeEnabled();
});

test('an old request with no suggested field and no date still renders', async () => {
  const { uid, message, askedAt } = request;
  await renderPage({ request: { uid, message, askedAt } });

  expect(screen.getByRole('button', { name: 'My instructor can decide' })).toBeEnabled();
  expect(screen.queryByText(/Answer by/)).not.toBeInTheDocument();
  expect(screen.getByText('Your instructor sees only which option you pick.')).toBeInTheDocument();
});

test('a closed survey disables the choices and says why', async () => {
  await renderPage({ survey: { ...survey, status: 'closed' } });

  expect(screen.getByRole('status')).toHaveTextContent('Your instructor has not reopened this survey yet. You can answer once it is open.');
  expect(screen.getByRole('button', { name: 'Add these hours as "If needed"' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'My instructor can decide' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Update my hours' })).toBeDisabled();
});

test('a student with no saved answers is sent to the survey', async () => {
  const u = userEvent.setup();
  const onOpenSurvey = jest.fn();
  service.getMyResponse.mockResolvedValue(null);
  render(
    <StudentHoursRequest survey={survey} request={request} user={user} profile={profile} service={service} onOpenSurvey={onOpenSurvey} />,
  );

  expect(await screen.findByText('You have not filled out this survey yet. Fill it out first, then answer this request.')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'My instructor can decide' })).not.toBeInTheDocument();
  await u.click(screen.getByRole('button', { name: 'Open the survey' }));
  expect(onOpenSurvey).toHaveBeenCalledWith(survey);
});
