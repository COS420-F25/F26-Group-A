import React from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SurveyDetail from '@survey/SurveyDetail';
import * as surveyService from '@survey/surveyService';
import * as csvUtils from '@utils/csv';

jest.mock('@survey/surveyService', () => ({
  watchResponses: jest.fn((id, cb) => {
    cb([
      { uid: 'u1', name: 'Alice', email: 'alice@x.com', answers: { q1: ['Math'] } },
    ]);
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

describe('SurveyDetail Component', () => {
  const mockSurvey = {
    id: 's-1',
    title: 'Advanced Physics',
    description: 'Final project survey',
    status: 'open',
    startHour: 9,
    endHour: 17,
    questions: [{ id: 'q1', type: 'interests', label: 'Interests' }],
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders the survey status, progress, and responses table', async () => {
    render(<SurveyDetail survey={mockSurvey} />);

    expect(await screen.findByText('Advanced Physics is open')).toBeInTheDocument();
    expect(screen.getByText('1 of 2')).toBeInTheDocument(); // 1 out of 2 students answered
    expect(screen.getByText('Alice')).toBeInTheDocument();
  });

  it('allows toggling survey open/closed status', async () => {
    const userEventSetup = userEvent.setup();
    render(<SurveyDetail survey={mockSurvey} />);

    const closeBtn = await screen.findByRole('button', { name: 'Close survey' });
    await userEventSetup.click(closeBtn);

    await waitFor(() => {
      expect(surveyService.setSurveyStatus).toHaveBeenCalledWith('s-1', 'closed');
    });
  });

  it('triggers CSV download when download button is clicked', async () => {
    const userEventSetup = userEvent.setup();
    render(<SurveyDetail survey={mockSurvey} />);

    const downloadBtn = await screen.findByRole('button', { name: 'Download CSV' });
    await userEventSetup.click(downloadBtn);

    // csvFileName is mocked above, so it just adds ".csv" to the title
    expect(csvUtils.responsesToCsv).toHaveBeenCalledWith(
      [expect.objectContaining({ uid: 'u1', name: 'Alice' })],
      mockSurvey.questions,
      { u1: 'Alice', u2: 'Bob' }
    );
    expect(csvUtils.downloadCsv).toHaveBeenCalledWith('Advanced Physics.csv', 'csv-data');
  });

  it('table cells show availability counts, block list names, and a dash for empty answers', async () => {
    const survey = {
      ...mockSurvey,
      questions: [
        { id: 'av', type: 'availability', label: 'Availability' },
        { id: 'bl', type: 'blocklist', label: 'Avoid' },
        { id: 'txt', type: 'text', label: 'Notes' },
        { id: 'int', type: 'interests', label: 'Topics' },
      ],
    };
    surveyService.watchResponses.mockImplementationOnce((id, cb) => {
      cb([
        {
          uid: 'u1', name: 'Alice', email: 'alice@x.com',
          answers: { av: { available: ['Mon-09', 'Mon-10', 'Tue-09'], ifNeeded: ['Wed-11'] }, bl: ['u2', 'ghost'], txt: '', int: ['Math', 'Art'] },
        },
        {
          uid: 'u3', email: 'carl@x.com',
          answers: { av: ['Fri-12'], bl: [], txt: 'hello', int: [] },
        },
      ]);
      return () => {};
    });
    surveyService.getStudents.mockResolvedValueOnce([
      { uid: 'u1', name: 'Alice', email: 'alice@x.com' },
      { uid: 'u2', name: 'Bob', email: 'bob@x.com' },
      { uid: 'u3', email: 'carl@x.com' },
    ]);
    render(<SurveyDetail survey={survey} />);

    const table = screen.getByRole('table');
    // Block list names arrive once getStudents resolves.
    await waitFor(() => expect(within(table).getByText('Bob, ghost')).toBeInTheDocument());
    const [, aliceRow, carlRow] = within(table).getAllByRole('row');
    expect(within(aliceRow).getAllByRole('cell').map((c) => c.textContent)).toEqual([
      'Alice', '3 free, 1 if needed', 'Bob, ghost', '—', 'Math, Art',
    ]);
    // Falls back to email for the name; array-form availability; empty arrays show a dash.
    expect(within(carlRow).getAllByRole('cell').map((c) => c.textContent)).toEqual([
      'carl@x.com', '1 free', '—', 'hello', '—',
    ]);
  });

  it('a failed getStudents says the student list could not be loaded', async () => {
    surveyService.getStudents.mockRejectedValueOnce(new Error('denied'));
    render(<SurveyDetail survey={mockSurvey} />);

    expect(await screen.findByText('Could not load the student list.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Still waiting on' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Hide names' })).not.toBeInTheDocument();
    // Without the student list there is no total or progress bar.
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(screen.queryByText('1 of 2')).not.toBeInTheDocument();
  });

  it('a failed setSurveyStatus shows "Could not change the survey: <msg>"', async () => {
    const u = userEvent.setup();
    surveyService.setSurveyStatus.mockRejectedValueOnce(new Error('no permission'));
    render(<SurveyDetail survey={{ ...mockSurvey, status: 'closed' }} />);

    await u.click(await screen.findByRole('button', { name: 'Reopen survey' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not change the survey: no permission');
    expect(surveyService.setSurveyStatus).toHaveBeenCalledWith('s-1', 'open');
  });

  it('the hide-names button hides and shows the waiting students', async () => {
    const u = userEvent.setup();
    render(<SurveyDetail survey={mockSurvey} />);

    expect(await screen.findByRole('heading', { name: 'Still waiting on 1 student' })).toBeInTheDocument();
    expect(screen.getByText('Bob')).toBeInTheDocument();

    await u.click(screen.getByRole('button', { name: 'Hide names' }));
    expect(screen.queryByText('Bob')).not.toBeInTheDocument();

    await u.click(screen.getByRole('button', { name: 'Show names' }));
    expect(screen.getByText('Bob')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hide names' })).toBeInTheDocument();
  });

  it('says everyone has answered when no targeted student is waiting', async () => {
    render(<SurveyDetail survey={{ ...mockSurvey, targetStudentUids: ['u1'] }} />);

    expect(await screen.findByText('Everyone has answered.')).toBeInTheDocument();
    expect(screen.getByText('1 of 1')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
  });

  it('a watchResponses error is shown and replaces the loading hint', async () => {
    surveyService.watchResponses.mockImplementationOnce((id, cb, onError) => {
      onError(new Error('offline'));
      return () => {};
    });
    render(<SurveyDetail survey={mockSurvey} justCreated />);

    expect(screen.getByRole('alert')).toHaveTextContent('Could not load answers: offline');
    expect(screen.getByRole('status')).toHaveTextContent(/Survey created/);
    expect(screen.getByRole('button', { name: 'Download CSV' })).toBeDisabled();
    await screen.findByRole('heading', { name: 'Still waiting on 2 students' });
  });
});
