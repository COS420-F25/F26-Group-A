import React from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SurveyBuilder from '@survey/SurveyBuilder';
import * as surveyService from '@survey/surveyService';

jest.mock('@survey/surveyService', () => ({
  DEFAULT_QUESTIONS: [
    { id: 'q1', type: 'interests', label: 'Interests & About You', required: true },
  ],
  sendSurvey: jest.fn().mockResolvedValue('new-survey-id'),
  getStudents: jest.fn().mockResolvedValue([
    { uid: 'u1', name: 'Alice', email: 'alice@x.com' },
    { uid: 'u2', name: 'Bob', email: 'bob@x.com' },
  ]),
}));

describe('SurveyBuilder Component', () => {
  const user = { uid: 'inst-1', email: 'prof@x.com' };

  beforeEach(() => {
    jest.clearAllMocks();
    surveyService.sendSurvey.mockResolvedValue('new-survey-id');
    surveyService.getStudents.mockResolvedValue([
      { uid: 'u1', name: 'Alice', email: 'alice@x.com' },
      { uid: 'u2', name: 'Bob', email: 'bob@x.com' },
    ]);
  });

  it('renders step 1 (Basics) by default with validation for title', async () => {
    const userEventSetup = userEvent.setup();
    render(<SurveyBuilder user={user} />);

    expect(screen.getByRole('heading', { name: '1. Basics' })).toBeInTheDocument();

    // Try proceeding without a title
    await userEventSetup.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Give the survey a title.')).toBeInTheDocument();
  });

  it('allows filling title and progressing to step 2 (Questions)', async () => {
    const userEventSetup = userEvent.setup();
    render(<SurveyBuilder user={user} />);

    await userEventSetup.type(screen.getByLabelText(/Title/i), 'Midterm Feedback');
    await userEventSetup.click(screen.getByRole('button', { name: 'Next' }));

    expect(await screen.findByRole('heading', { name: '2. Configure Questions' })).toBeInTheDocument();
    expect(screen.getByText(/Interests & About You/i)).toBeInTheDocument();
  });

  it('allows adding a custom question and progressing through steps', async () => {
    const userEventSetup = userEvent.setup();
    render(<SurveyBuilder user={user} />);

    // Step 1 -> Step 2
    await userEventSetup.type(screen.getByLabelText(/Title/i), 'Quiz Survey');
    await userEventSetup.click(screen.getByRole('button', { name: 'Next' }));

    // Add custom question
    await userEventSetup.type(screen.getByPlaceholderText(/e.g. What is your preferred study format/i), 'Favorite Language');
    await userEventSetup.click(screen.getByRole('button', { name: 'Add Question' }));

    expect(await screen.findByText(/Favorite Language/i)).toBeInTheDocument();

    // Step 2 -> Step 3 (Students)
    await userEventSetup.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByRole('heading', { name: '3. Select Students' })).toBeInTheDocument();

    // Step 3 -> Step 4 (Review)
    await userEventSetup.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByRole('heading', { name: '4. Review' })).toBeInTheDocument();
    expect(screen.getByText('Quiz Survey')).toBeInTheDocument();
  });

  it('calls sendSurvey and triggers onCreated when finishing creation', async () => {
    const onCreated = jest.fn();
    const userEventSetup = userEvent.setup();
    render(<SurveyBuilder user={user} onCreated={onCreated} />);

    // Fast-track through steps to review
    await userEventSetup.type(screen.getByLabelText(/Title/i), 'Quick Survey');
    await userEventSetup.click(screen.getByRole('button', { name: 'Next' })); // to Qs
    await userEventSetup.click(screen.getByRole('button', { name: 'Next' })); // to Students
    await userEventSetup.click(screen.getByRole('button', { name: 'Next' })); // to Review

    // Click Create survey
    await userEventSetup.click(screen.getByRole('button', { name: 'Create survey' }));

    await waitFor(() => {
      expect(surveyService.sendSurvey).toHaveBeenCalledTimes(1);
      expect(onCreated).toHaveBeenCalledWith('new-survey-id');
    });
  });

  // ---- helpers ----
  const next = (ue) => ue.click(screen.getByRole('button', { name: 'Next' }));

  async function toQuestions(ue, title = 'My Survey') {
    await ue.type(screen.getByLabelText('Title'), title);
    await next(ue);
    await screen.findByRole('heading', { name: '2. Configure Questions' });
  }

  async function toStudents(ue, title) {
    await toQuestions(ue, title);
    await next(ue);
    await screen.findByRole('heading', { name: '3. Select Students' });
    // wait for students to load so the count is rendered
    await screen.findByRole('button', { name: 'All Students (2)' });
  }

  async function toReview(ue, title) {
    await toStudents(ue, title);
    await next(ue);
    await screen.findByRole('heading', { name: '4. Review' });
  }

  const crumbs = () => within(screen.getByRole('navigation', { name: 'Create survey steps' }));

  it('sends the description to sendSurvey and shows it on review', async () => {
    const ue = userEvent.setup();
    render(<SurveyBuilder user={user} />);
    await ue.type(screen.getByLabelText('Title'), 'Desc Survey');
    await ue.type(screen.getByLabelText('Message to students (optional)'), 'Please fill this in');
    await next(ue);
    await next(ue);
    await next(ue);

    expect(screen.getByText('Please fill this in')).toBeInTheDocument();
    expect(screen.queryByText('No description')).not.toBeInTheDocument();

    await ue.click(screen.getByRole('button', { name: 'Create survey' }));
    await waitFor(() => expect(surveyService.sendSurvey).toHaveBeenCalledTimes(1));
    expect(surveyService.sendSurvey).toHaveBeenCalledWith(
      user,
      expect.objectContaining({ title: 'Desc Survey', description: 'Please fill this in' }),
    );
  });

  it('shows "No description" on review when description is empty', async () => {
    const ue = userEvent.setup();
    render(<SurveyBuilder user={user} />);
    await toReview(ue);
    expect(screen.getByText('No description')).toBeInTheDocument();
  });

  it('Remove takes a question out of the list', async () => {
    const ue = userEvent.setup();
    render(<SurveyBuilder user={user} />);
    await toQuestions(ue);
    await ue.type(screen.getByPlaceholderText(/preferred study format/i), 'Second Q');
    await ue.click(screen.getByRole('button', { name: 'Add Question' }));
    expect(screen.getAllByRole('button', { name: 'Remove' })).toHaveLength(2);

    await ue.click(screen.getAllByRole('button', { name: 'Remove' })[0]);

    expect(screen.queryByText(/Interests & About You/)).not.toBeInTheDocument();
    expect(screen.getByText(/1\. Second Q/)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Remove' })).toHaveLength(1);
  });

  it('removing every question then clicking Next shows an error and stays on step 2', async () => {
    const ue = userEvent.setup();
    render(<SurveyBuilder user={user} />);
    await toQuestions(ue);
    await ue.click(screen.getByRole('button', { name: 'Remove' }));
    expect(screen.queryByRole('button', { name: 'Remove' })).not.toBeInTheDocument();

    await next(ue);
    expect(screen.getByRole('alert')).toHaveTextContent('Add at least one question.');
    expect(screen.getByRole('heading', { name: '2. Configure Questions' })).toBeInTheDocument();
  });

  it('adding a question with an empty label shows an error and adds nothing', async () => {
    const ue = userEvent.setup();
    render(<SurveyBuilder user={user} />);
    await toQuestions(ue);
    await ue.type(screen.getByPlaceholderText(/preferred study format/i), '   ');
    await ue.click(screen.getByRole('button', { name: 'Add Question' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Question label cannot be empty.');
    expect(screen.getAllByRole('button', { name: 'Remove' })).toHaveLength(1);
  });

  it('Multiple Choice shows the options field and splits/trims/drops blank options', async () => {
    const ue = userEvent.setup();
    render(<SurveyBuilder user={user} />);
    await toQuestions(ue);

    expect(screen.queryByText('Options (comma separated)')).not.toBeInTheDocument();
    await ue.selectOptions(screen.getByRole('combobox'), 'choice');
    expect(screen.getByText('Options (comma separated)')).toBeInTheDocument();

    const optionsInput = screen.getByDisplayValue('Option 1, Option 2');
    await ue.clear(optionsInput);
    await ue.type(optionsInput, ' Red ,Green,, ,Blue ');
    await ue.type(screen.getByPlaceholderText(/preferred study format/i), '  Favorite color  ');
    await ue.click(screen.getByRole('button', { name: 'Add Question' }));
    expect(screen.getByText(/2\. Favorite color/)).toBeInTheDocument();
    expect(screen.getByText('(choice)')).toBeInTheDocument();

    await next(ue);
    await next(ue);
    await ue.click(screen.getByRole('button', { name: 'Create survey' }));
    await waitFor(() => expect(surveyService.sendSurvey).toHaveBeenCalledTimes(1));

    const { questions } = surveyService.sendSurvey.mock.calls[0][1];
    expect(questions).toHaveLength(2);
    expect(questions[0]).toEqual(expect.objectContaining({ id: 'q1' }));
    expect(questions[1]).toEqual(expect.objectContaining({
      type: 'choice',
      label: 'Favorite color',
      options: ['Red', 'Green', 'Blue'],
      required: true,
    }));
  });

  it('text questions are sent without options', async () => {
    const ue = userEvent.setup();
    render(<SurveyBuilder user={user} />);
    await toQuestions(ue);
    await ue.type(screen.getByPlaceholderText(/preferred study format/i), 'Free text');
    await ue.click(screen.getByRole('button', { name: 'Add Question' }));
    await next(ue);
    await next(ue);
    await ue.click(screen.getByRole('button', { name: 'Create survey' }));
    await waitFor(() => expect(surveyService.sendSurvey).toHaveBeenCalledTimes(1));
    const added = surveyService.sendSurvey.mock.calls[0][1].questions[1];
    expect(added).toEqual(expect.objectContaining({ type: 'text', label: 'Free text' }));
    expect(added.options).toBeUndefined();
  });

  it('Specific Students shows checkboxes and checking/unchecking updates the selection', async () => {
    const ue = userEvent.setup();
    render(<SurveyBuilder user={user} />);
    await toStudents(ue);

    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'All Students (2)' })).toHaveAttribute('aria-pressed', 'true');

    await ue.click(screen.getByRole('button', { name: 'Specific Students' }));
    expect(screen.getByRole('button', { name: 'Specific Students' })).toHaveAttribute('aria-pressed', 'true');

    const alice = screen.getByRole('checkbox', { name: /Alice \(alice@x\.com\)/ });
    const bob = screen.getByRole('checkbox', { name: /Bob \(bob@x\.com\)/ });
    expect(alice).not.toBeChecked();
    expect(bob).not.toBeChecked();

    await ue.click(alice);
    await ue.click(bob);
    expect(alice).toBeChecked();
    expect(bob).toBeChecked();

    await ue.click(alice);
    expect(alice).not.toBeChecked();
    expect(bob).toBeChecked();

    await next(ue);
    expect(screen.getByText('1 selected students')).toBeInTheDocument();
  });

  it('review shows "N selected students" and sendSurvey receives those uids', async () => {
    const ue = userEvent.setup();
    render(<SurveyBuilder user={user} />);
    await toStudents(ue);
    await ue.click(screen.getByRole('button', { name: 'Specific Students' }));
    await ue.click(screen.getByRole('checkbox', { name: /Alice/ }));
    await ue.click(screen.getByRole('checkbox', { name: /Bob/ }));
    await next(ue);

    expect(screen.getByText('2 selected students')).toBeInTheDocument();
    expect(screen.queryByText('All active students')).not.toBeInTheDocument();

    await ue.click(screen.getByRole('button', { name: 'Create survey' }));
    await waitFor(() => expect(surveyService.sendSurvey).toHaveBeenCalledTimes(1));
    expect(surveyService.sendSurvey.mock.calls[0][1].targetStudentUids).toEqual(['u1', 'u2']);
  });

  it('All Students tab sends targetStudentUids: [] even after picking specific students', async () => {
    const ue = userEvent.setup();
    render(<SurveyBuilder user={user} />);
    await toStudents(ue);
    await ue.click(screen.getByRole('button', { name: 'Specific Students' }));
    await ue.click(screen.getByRole('checkbox', { name: /Alice/ }));
    await ue.click(screen.getByRole('button', { name: 'All Students (2)' }));
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    await next(ue);

    expect(screen.getByText('All active students')).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Create survey' }));
    await waitFor(() => expect(surveyService.sendSurvey).toHaveBeenCalledTimes(1));
    expect(surveyService.sendSurvey.mock.calls[0][1].targetStudentUids).toEqual([]);
  });

  it('sends startHour 8 and endHour 22 along with the user', async () => {
    const ue = userEvent.setup();
    render(<SurveyBuilder user={user} />);
    await toReview(ue, 'Hours');
    await ue.click(screen.getByRole('button', { name: 'Create survey' }));
    await waitFor(() => expect(surveyService.sendSurvey).toHaveBeenCalledTimes(1));
    expect(surveyService.sendSurvey).toHaveBeenCalledWith(
      user,
      expect.objectContaining({ title: 'Hours', startHour: 8, endHour: 22 }),
    );
  });

  it.each([
    [0, '1. Basics'],
    [1, '2. Configure Questions'],
    [2, '3. Select Students'],
  ])('review Edit link #%i returns to "%s"', async (index, heading) => {
    const ue = userEvent.setup();
    render(<SurveyBuilder user={user} />);
    await toReview(ue);
    const edits = screen.getAllByRole('button', { name: 'Edit' });
    expect(edits).toHaveLength(3);

    await ue.click(edits[index]);
    expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: '4. Review' })).not.toBeInTheDocument();
    expect(screen.getByText(`Step ${index + 1} of 4`)).toBeInTheDocument();
  });

  it('breadcrumb only links earlier steps, jumps to the step, and clears the error', async () => {
    const ue = userEvent.setup();
    render(<SurveyBuilder user={user} />);
    // On step 1 nothing is clickable
    expect(crumbs().queryByRole('button')).not.toBeInTheDocument();

    await toQuestions(ue);
    expect(crumbs().getByRole('button', { name: 'Basics' })).toBeInTheDocument();
    expect(crumbs().queryByRole('button', { name: 'Students' })).not.toBeInTheDocument();

    await ue.click(screen.getByRole('button', { name: 'Remove' }));
    await next(ue);
    expect(screen.getByRole('alert')).toHaveTextContent('Add at least one question.');

    await ue.click(crumbs().getByRole('button', { name: 'Basics' }));
    expect(screen.getByRole('heading', { name: '1. Basics' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    // title state is kept
    expect(screen.getByLabelText('Title')).toHaveValue('My Survey');
  });

  it('breadcrumb from review jumps back to the Students step', async () => {
    const ue = userEvent.setup();
    render(<SurveyBuilder user={user} />);
    await toReview(ue);
    expect(crumbs().getByText('Review').closest('li')).toHaveAttribute('aria-current', 'step');
    await ue.click(crumbs().getByRole('button', { name: 'Students' }));
    expect(screen.getByRole('heading', { name: '3. Select Students' })).toBeInTheDocument();
  });

  it('a failed sendSurvey shows the error and re-enables Create', async () => {
    surveyService.sendSurvey.mockRejectedValueOnce(new Error('network down'));
    const onCreated = jest.fn();
    const ue = userEvent.setup();
    render(<SurveyBuilder user={user} onCreated={onCreated} />);
    await toReview(ue);

    await ue.click(screen.getByRole('button', { name: 'Create survey' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not create the survey: network down');
    expect(screen.getByRole('button', { name: 'Create survey' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Back' })).toBeEnabled();
    expect(onCreated).not.toHaveBeenCalled();

    // retry succeeds and clears the error
    await ue.click(screen.getByRole('button', { name: 'Create survey' }));
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith('new-survey-id'));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows "Creating..." and disables Back/Create while sending', async () => {
    let resolveSend;
    surveyService.sendSurvey.mockImplementationOnce(() => new Promise((r) => { resolveSend = r; }));
    const onCreated = jest.fn();
    const ue = userEvent.setup();
    render(<SurveyBuilder user={user} onCreated={onCreated} />);
    await toReview(ue);

    await ue.click(screen.getByRole('button', { name: 'Create survey' }));
    const creating = await screen.findByRole('button', { name: 'Creating...' });
    expect(creating).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Back' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Create survey' })).not.toBeInTheDocument();
    expect(onCreated).not.toHaveBeenCalled();

    resolveSend('slow-id');
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith('slow-id'));
  });

  it('Cancel on step 1 calls onCancel', async () => {
    const onCancel = jest.fn();
    const ue = userEvent.setup();
    render(<SurveyBuilder user={user} onCancel={onCancel} />);
    expect(screen.queryByRole('button', { name: 'Back' })).not.toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('heading', { name: '1. Basics' })).toBeInTheDocument();
  });

  it('Back on later steps goes to the previous step and clears the error', async () => {
    const onCancel = jest.fn();
    const ue = userEvent.setup();
    render(<SurveyBuilder user={user} onCancel={onCancel} />);
    await toReview(ue);

    await ue.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('heading', { name: '3. Select Students' })).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('heading', { name: '2. Configure Questions' })).toBeInTheDocument();

    await ue.click(screen.getByRole('button', { name: 'Add Question' }));
    expect(screen.getByRole('alert')).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('heading', { name: '1. Basics' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
    expect(onCancel).not.toHaveBeenCalled();
  });
});
