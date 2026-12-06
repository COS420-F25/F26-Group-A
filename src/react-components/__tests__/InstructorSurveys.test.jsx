import React from 'react';
import { render, screen, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import InstructorSurveys from '@survey/InstructorSurveys';
import { watchMySurveys } from '@survey/surveyService';

const defaultSurveys = [
  {
    id: 's1',
    title: 'Test Survey',
    description: 'Test Desc',
    status: 'open',
    startHour: 9,
    endHour: 17,
    questions: [{ id: 'q1', type: 'interests', label: 'Interests' }],
    createdAt: { toDate: () => new Date() },
  },
];

jest.mock('@survey/surveyService', () => ({
  watchMySurveys: jest.fn(),
  watchResponses: jest.fn((id, cb) => {
    cb([{ uid: 'u1', name: 'Alice', email: 'alice@x.com', answers: { q1: ['Math'] } }]);
    return () => {};
  }),
  getStudents: jest.fn().mockResolvedValue([
    { uid: 'u1', name: 'Alice', email: 'alice@x.com' },
    { uid: 'u2', name: 'Bob', email: 'bob@x.com' },
  ]),
  setSurveyStatus: jest.fn().mockResolvedValue(),
}));

jest.mock('@utils/csv', () => ({
  csvFileName: (title) => `${title}.csv`,
  responsesToCsv: jest.fn(() => 'csv-data'),
  downloadCsv: jest.fn(),
}));

// Child screens are stubbed so these tests stay focused on routing.
jest.mock('@groups/groupService', () => ({ firebaseGroupService: {} }));
jest.mock('@groups/ReviewGroups', () => (props) => <div>Review groups for {props.surveyId}</div>);
jest.mock('@survey/SurveyBuilder', () => (props) => (
  <div>
    <p>Survey builder</p>
    <button onClick={props.onCancel}>Stub cancel</button>
    <button onClick={() => props.onCreated('new-id')}>Stub create</button>
  </div>
));
jest.mock('@survey/SurveyFlow', () => (props) => (
  <div>
    <p>
      Survey flow for {props.survey.title} ({props.preview ? 'preview' : 'live'})
    </p>
    <button onClick={props.onExit}>Stub exit</button>
  </div>
));
jest.mock('@survey/SurveyDetail', () => (props) => (
  <div>
    <p>
      Detail for {props.survey.id} ({props.justCreated ? 'just created' : 'existing'})
    </p>
    <button onClick={props.onPreview}>Stub preview</button>
  </div>
));

function emitSurveys(list) {
  watchMySurveys.mockImplementation((uid, cb) => {
    cb(list);
    return () => {};
  });
}

const user = { uid: 'inst-1', email: 'prof@x.com' };
const profile = { role: 'instructor', displayName: 'Prof X' };

beforeEach(() => {
  watchMySurveys.mockReset();
  emitSurveys(defaultSurveys);
});

afterEach(() => {
  window.location.hash = '';
});

describe('InstructorSurveys', () => {
  it('renders sent surveys list by default', async () => {
    render(<InstructorSurveys user={user} profile={profile} />);
    expect(await screen.findByText('Test Survey')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /View survey/ })).toHaveAttribute('href', '#survey/s1');
    expect(watchMySurveys).toHaveBeenCalledWith('inst-1', expect.any(Function), expect.any(Function));
  });

  it('shows an empty-state hint when there are no surveys', () => {
    emitSurveys([]);
    render(<InstructorSurveys user={user} profile={profile} />);
    expect(screen.getByText('You have not sent a survey yet.')).toBeInTheDocument();
  });

  it('#create shows SurveyBuilder; Cancel returns to the list', async () => {
    window.location.hash = '#create';
    const u = userEvent.setup();
    render(<InstructorSurveys user={user} profile={profile} />);
    expect(screen.getByText('Survey builder')).toBeInTheDocument();

    await u.click(screen.getByRole('button', { name: 'Stub cancel' }));
    expect(await screen.findByRole('heading', { name: 'Sent surveys' })).toBeInTheDocument();
    expect(window.location.hash).toBe('#surveys');
    expect(screen.queryByText('Survey builder')).not.toBeInTheDocument();
  });

  it('#create onCreated opens the new survey and marks it as just created', async () => {
    window.location.hash = '#create';
    const u = userEvent.setup();
    let emit;
    watchMySurveys.mockImplementation((uid, cb) => {
      emit = cb;
      cb(defaultSurveys);
      return () => {};
    });
    render(<InstructorSurveys user={user} profile={profile} />);

    await u.click(screen.getByRole('button', { name: 'Stub create' }));
    expect(window.location.hash).toBe('#survey/new-id');
    // Until the new survey arrives from the watcher, the page says it cannot find it.
    expect(await screen.findByText(/We could not find that survey/)).toBeInTheDocument();

    act(() => emit([...defaultSurveys, { ...defaultSurveys[0], id: 'new-id', title: 'New one' }]));
    expect(screen.getByText('Detail for new-id (just created)')).toBeInTheDocument();
  });

  it('#survey/<id> shows SurveyDetail and onPreview navigates to the preview', async () => {
    window.location.hash = '#survey/s1';
    const u = userEvent.setup();
    render(<InstructorSurveys user={user} profile={profile} />);
    expect(screen.getByText('Detail for s1 (existing)')).toBeInTheDocument();

    await u.click(screen.getByRole('button', { name: 'Stub preview' }));
    expect(await screen.findByText('Survey flow for Test Survey (preview)')).toBeInTheDocument();
    expect(window.location.hash).toBe('#survey/s1/preview');
  });

  it('#survey/<id>/preview shows SurveyFlow in preview mode and exit returns to the survey', async () => {
    window.location.hash = '#survey/s1/preview';
    const u = userEvent.setup();
    render(<InstructorSurveys user={user} profile={profile} />);
    expect(screen.getByText('Survey flow for Test Survey (preview)')).toBeInTheDocument();

    await u.click(screen.getByRole('button', { name: 'Stub exit' }));
    expect(await screen.findByText('Detail for s1 (existing)')).toBeInTheDocument();
    expect(window.location.hash).toBe('#survey/s1');
  });

  it('an unknown survey id shows the not-found page with a link back', () => {
    window.location.hash = '#survey/nope';
    render(<InstructorSurveys user={user} profile={profile} />);
    expect(screen.getByText(/We could not find that survey/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to sent surveys' })).toHaveAttribute('href', '#surveys');
  });

  it('shows "Loading..." for a survey route while surveys are still loading', () => {
    watchMySurveys.mockImplementation(() => () => {});
    window.location.hash = '#survey/s1';
    render(<InstructorSurveys user={user} profile={profile} />);
    expect(screen.getByText('Loading...')).toBeInTheDocument();
    expect(screen.queryByText(/We could not find that survey/)).not.toBeInTheDocument();
  });

  it('shows "Loading..." on the list while surveys are still loading', () => {
    watchMySurveys.mockImplementation(() => () => {});
    render(<InstructorSurveys user={user} profile={profile} />);
    expect(screen.getByText('Loading...')).toBeInTheDocument();
  });

  it('a watchMySurveys error shows "Could not load surveys: <msg>" on the list', () => {
    watchMySurveys.mockImplementation((uid, cb, onError) => {
      onError(new Error('permission denied'));
      return () => {};
    });
    render(<InstructorSurveys user={user} profile={profile} />);
    expect(screen.getByText('Could not load surveys: permission denied')).toBeInTheDocument();
    expect(screen.queryByText('Loading...')).not.toBeInTheDocument();
  });

  it('a watchMySurveys error on a survey route shows the error instead of Loading', () => {
    watchMySurveys.mockImplementation((uid, cb, onError) => {
      onError(new Error('offline'));
      return () => {};
    });
    window.location.hash = '#survey/s1';
    render(<InstructorSurveys user={user} profile={profile} />);
    expect(screen.getByText('Could not load surveys: offline')).toBeInTheDocument();
    expect(screen.queryByText('Loading...')).not.toBeInTheDocument();
  });
});
