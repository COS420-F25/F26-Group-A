import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import StudentSurveys from '@survey/StudentSurveys';

jest.mock('@survey/surveyService', () => ({
  // StudentSurveys now watches closed surveys too, to find hours requests.
  watchAllSurveys: jest.fn((cb) => {
    cb([
      {
        id: 's1',
        title: 'Open Survey',
        description: 'Please answer',
        status: 'open',
        startHour: 9,
        endHour: 17,
        questions: [],
        targetStudentUids: [],
      },
    ]);
    return () => {};
  }),
  watchMyHoursRequest: jest.fn((surveyId, uid, cb) => {
    cb(null);
    return () => {};
  }),
  getMyResponse: jest.fn().mockResolvedValue(null),
  saveResponse: jest.fn().mockResolvedValue(),
}), { virtual: true });

describe('StudentSurveys Component', () => {
  const user = { uid: 'student-1', email: 'student@x.com' };
  const profile = { role: 'student', displayName: 'Jane Doe' };

  it('renders open surveys list', async () => {
    render(<StudentSurveys user={user} profile={profile} />);
    expect(await screen.findByText('Open Survey')).toBeInTheDocument();
    expect(screen.getByText('Please answer')).toBeInTheDocument();
  });

  describe('hours requests', () => {
    const closedSurvey = {
      id: 's2',
      title: 'Week 1 reflection groups',
      status: 'closed',
      startHour: 17,
      endHour: 20,
      questions: [{ id: 'availability', type: 'availability', label: 'Availability' }],
      targetStudentUids: [],
    };
    const request = { uid: 'student-1', message: 'Can you add an hour or two?', askedAt: '2026-11-06T15:00:00Z', suggested: [] };
    const answers = { availability: { available: ['Mon-17'], ifNeeded: [] } };
    const serviceWith = ({ surveys = [closedSurvey], response }) => ({
      watchAllSurveys: (cb) => { cb(surveys); return () => {}; },
      watchMyHoursRequest: jest.fn((surveyId, uid, cb) => { cb(surveyId === 's2' ? request : null); return () => {}; }),
      getMyResponse: jest.fn().mockResolvedValue(response),
      saveResponse: jest.fn().mockResolvedValue(),
      saveHoursReply: jest.fn().mockResolvedValue(),
    });

    it('a pending request on a closed survey shows the request card', async () => {
      render(<StudentSurveys user={user} profile={profile} service={serviceWith({ response: { answers } })} />);

      expect(await screen.findByText('Your instructor asked you to add hours')).toBeInTheDocument();
      expect(screen.getByText('Week 1 reflection groups')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Open survey' })).not.toBeInTheDocument();
    });

    it('an answered request shows no card', async () => {
      const response = { answers, hoursReply: { choice: 'ownTime', forAskedAt: '2026-11-06T15:00:00Z' } };
      const service = serviceWith({ response });
      render(<StudentSurveys user={user} profile={profile} service={service} />);

      await waitFor(() => expect(service.getMyResponse).toHaveBeenCalled());
      expect(await screen.findByText(/No surveys are open right now/)).toBeInTheDocument();
      expect(screen.queryByText('Your instructor asked you to add hours')).not.toBeInTheDocument();
    });

    it('a reply to an earlier ask does not hide a new request', async () => {
      const response = { answers, hoursReply: { choice: 'ownTime', forAskedAt: '2026-10-30T15:00:00Z' } };
      render(<StudentSurveys user={user} profile={profile} service={serviceWith({ response })} />);

      expect(await screen.findByText('Your instructor asked you to add hours')).toBeInTheDocument();
    });

    it('a request on a survey sent to other students is not shown', async () => {
      const surveys = [{ ...closedSurvey, targetStudentUids: ['someone-else'] }];
      const service = serviceWith({ surveys, response: { answers } });
      render(<StudentSurveys user={user} profile={profile} service={service} />);

      expect(await screen.findByText(/No surveys are open right now/)).toBeInTheDocument();
      // The page must not even look up a request on a survey that was not sent to this student.
      expect(service.watchMyHoursRequest).not.toHaveBeenCalled();
      expect(service.getMyResponse).not.toHaveBeenCalled();
    });

    it('opening the request card shows the hours request page', async () => {
      const u = userEvent.setup();
      render(<StudentSurveys user={user} profile={profile} service={serviceWith({ response: { answers } })} />);

      await u.click(await screen.findByRole('button', { name: 'Answer the request' }));

      expect(await screen.findByRole('heading', { name: 'Can you add an hour or two?' })).toBeInTheDocument();
    });
  });
});
