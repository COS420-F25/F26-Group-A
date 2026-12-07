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
}));

// SurveyFlow is stubbed so these tests check only how the list opens and leaves it.
jest.mock('@survey/SurveyFlow', () => (props) => (
  <div>
    <p>Survey flow for {props.survey.title}</p>
    <button onClick={props.onExit}>Stub exit</button>
  </div>
));

describe('StudentSurveys Component', () => {
  const user = { uid: 'student-1', email: 'student@x.com' };
  const profile = { role: 'student', displayName: 'Jane Doe' };

  it('renders open surveys list', async () => {
    render(<StudentSurveys user={user} profile={profile} />);
    expect(await screen.findByText('Open Survey')).toBeInTheDocument();
    expect(screen.getByText('Please answer')).toBeInTheDocument();
  });

  it('clicking Open survey opens SurveyFlow, and exiting returns to the list', async () => {
    const u = userEvent.setup();
    render(<StudentSurveys user={user} profile={profile} />);

    await u.click(await screen.findByRole('button', { name: 'Open survey' }));
    expect(screen.getByText('Survey flow for Open Survey')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Surveys' })).not.toBeInTheDocument();

    await u.click(screen.getByRole('button', { name: 'Stub exit' }));
    expect(screen.getByRole('heading', { name: 'Surveys' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open survey' })).toBeInTheDocument();
    expect(screen.queryByText('Survey flow for Open Survey')).not.toBeInTheDocument();
  });

  it('a watchAllSurveys error shows "Could not load surveys: <msg>"', () => {
    const service = {
      watchAllSurveys: (cb, onError) => { onError(new Error('offline')); return () => {}; },
      watchMyHoursRequest: jest.fn(() => () => {}),
      getMyResponse: jest.fn(),
    };
    render(<StudentSurveys user={user} profile={profile} service={service} />);
    expect(screen.getByText('Could not load surveys: offline')).toBeInTheDocument();
    expect(screen.queryByText('Loading surveys...')).not.toBeInTheDocument();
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

    it('a failed getMyResponse is treated as no response, so the request card still shows', async () => {
      const service = serviceWith({ response: null });
      service.getMyResponse = jest.fn().mockRejectedValue(new Error('network'));
      render(<StudentSurveys user={user} profile={profile} service={service} />);

      expect(await screen.findByText('Your instructor asked you to add hours')).toBeInTheDocument();
      expect(service.getMyResponse).toHaveBeenCalledWith('s2', 'student-1');
    });

    it('Open the survey on the hours request page opens that survey', async () => {
      const u = userEvent.setup();
      const openSurvey = { ...closedSurvey, status: 'open' };
      render(<StudentSurveys user={user} profile={profile} service={serviceWith({ surveys: [openSurvey], response: null })} />);

      await u.click(await screen.findByRole('button', { name: 'Answer the request' }));
      await u.click(await screen.findByRole('button', { name: 'Open the survey' }));

      expect(screen.getByText('Survey flow for Week 1 reflection groups')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Open the survey' })).not.toBeInTheDocument();

      // Leaving the survey goes back to the list, not to the request page.
      await u.click(screen.getByRole('button', { name: 'Stub exit' }));
      expect(screen.getByRole('heading', { name: 'Surveys' })).toBeInTheDocument();
    });
  });
});
