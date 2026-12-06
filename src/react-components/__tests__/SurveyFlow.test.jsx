import React from 'react';
import '@testing-library/jest-dom';
import { render, screen, waitFor, within, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SurveyFlow from '@survey/SurveyFlow';
import * as surveyService from '@survey/surveyService';

jest.mock('@survey/surveyService', () => ({
  getMyResponse: jest.fn(),
  getStudents: jest.fn(),
  saveResponse: jest.fn(),
}));

describe('SurveyFlow Component', () => {
  const mockSurvey = {
    id: 's-123',
    title: 'Study Groups Survey',
    description: 'Please provide availability.',
    startHour: 9,
    endHour: 12,
    questions: [
      { id: 'q1', type: 'interests', label: 'Interests & About You' },
      { id: 'q2', type: 'availability', label: 'Availability' },
      { id: 'q3', type: 'blocklist', label: 'Block list' },
    ],
  };
  const mockUser = { uid: 'u-student', email: 'student@example.com' };
  const mockProfile = { displayName: 'Jane Student', role: 'student' };

  beforeEach(() => {
    jest.clearAllMocks();
    surveyService.getMyResponse.mockResolvedValue(null);
    surveyService.getStudents.mockResolvedValue([]);
    surveyService.saveResponse.mockResolvedValue();
  });

  it('renders survey title and first step correctly', async () => {
    render(<SurveyFlow survey={mockSurvey} user={mockUser} profile={mockProfile} />);

    expect(screen.getByRole('heading', { name: 'Study Groups Survey' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'About You & Preferences' })).toBeInTheDocument();
    expect(screen.getByText('Interests & About You')).toBeInTheDocument();
  });

  it('navigates through steps from General -> Availability -> Blocklist -> Review', async () => {
    const userEventSetup = userEvent.setup();
    render(<SurveyFlow survey={mockSurvey} user={mockUser} profile={mockProfile} />);

    // Step 1: General
    expect(await screen.findByRole('heading', { name: 'About You & Preferences' })).toBeInTheDocument();
    await userEventSetup.click(screen.getByRole('button', { name: 'Continue' }));

    // Step 2: Availability
    expect(await screen.findByRole('heading', { name: 'Availability' })).toBeInTheDocument();
    await userEventSetup.click(screen.getByRole('button', { name: 'Continue' }));

    // Step 3: Blocklist
    expect(await screen.findByRole('heading', { name: 'Block list' })).toBeInTheDocument();
    await userEventSetup.click(screen.getByRole('button', { name: 'Review answers' }));

    // Review Step
    expect(await screen.findByRole('heading', { name: 'Review your answers' })).toBeInTheDocument();
  });

  it('saves response successfully upon submission', async () => {
    const userEventSetup = userEvent.setup();
    render(<SurveyFlow survey={mockSurvey} user={mockUser} profile={mockProfile} />);

    // Fast-track to review
    await screen.findByRole('heading', { name: 'About You & Preferences' });
    await userEventSetup.click(screen.getByRole('button', { name: 'Continue' })); // to availability
    await userEventSetup.click(screen.getByRole('button', { name: 'Continue' })); // to blocklist
    await userEventSetup.click(screen.getByRole('button', { name: 'Review answers' })); // to review

    // Click submit
    await userEventSetup.click(screen.getByRole('button', { name: 'Submit survey' }));

    await waitFor(() => {
      expect(surveyService.saveResponse).toHaveBeenCalledTimes(1);
      expect(surveyService.saveResponse).toHaveBeenCalledWith(
        's-123',
        mockUser,
        mockProfile,
        expect.any(Object)
      );
      expect(screen.getByText(/Your answers are saved/i)).toBeInTheDocument();
    });
  });

  // ---------- Phase 3 ----------

  const fullSurvey = {
    id: 's-full',
    title: 'Full Survey',
    startHour: 9,
    endHour: 11,
    questions: [
      { id: 'qChoice', type: 'choice', label: 'Preferred time', options: ['Morning', 'Evening'] },
      { id: 'qText', type: 'text', label: 'Your major' },
      { id: 'qAvail', type: 'availability', label: 'When are you free?' },
      { id: 'qInterests', type: 'interests', label: 'Your interests' },
      { id: 'qBlock', type: 'blocklist', label: 'Avoid list' },
      { id: 'qGender', type: 'gender', label: 'Gender' },
    ],
  };

  async function goToReview(user) {
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await user.click(screen.getByRole('button', { name: 'Review answers' }));
    await screen.findByRole('heading', { name: 'Review your answers' });
  }

  function reviewRow(label) {
    return screen.getByRole('heading', { name: label, level: 3 }).closest('.sv-review-row');
  }

  function renderFull(props = {}) {
    return render(
      <SurveyFlow survey={fullSurvey} user={mockUser} profile={mockProfile} onExit={jest.fn()} {...props} />,
    );
  }

  describe('answering', () => {
    it('renders general questions in order gender, interests, text, choice', async () => {
      renderFull();
      const section = (await screen.findByRole('heading', { name: 'About You & Preferences' })).closest('section');
      const labels = within(section)
        .getAllByRole('heading', { level: 3 })
        .map((h) => h.textContent);
      expect(labels).toEqual(['Gender', 'Your interests', 'Your major', 'Preferred time']);
    });

    it('stores text, choice, interests and gender answers and shows them on review', async () => {
      const user = userEvent.setup();
      renderFull();
      await screen.findByRole('heading', { name: 'About You & Preferences' });

      await user.type(screen.getByPlaceholderText('Your answer'), 'Physics');
      expect(screen.getByPlaceholderText('Your answer')).toHaveValue('Physics');

      const evening = screen.getByRole('button', { name: 'Evening' });
      expect(evening).toHaveAttribute('aria-pressed', 'false');
      await user.click(evening);
      expect(evening).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByRole('button', { name: 'Morning' })).toHaveAttribute('aria-pressed', 'false');

      const math = screen.getByRole('button', { name: 'Math' });
      const science = screen.getByRole('button', { name: 'Science' });
      const writing = screen.getByRole('button', { name: 'Writing' });
      await user.click(math);
      await user.click(writing);
      await user.click(science);
      await user.click(writing); // toggle off
      expect(math).toHaveAttribute('aria-pressed', 'true');
      expect(science).toHaveAttribute('aria-pressed', 'true');
      expect(writing).toHaveAttribute('aria-pressed', 'false');

      const nb = screen.getByRole('button', { name: 'Non-binary' });
      await user.click(nb);
      expect(nb).toHaveAttribute('aria-pressed', 'true');

      await goToReview(user);
      expect(within(reviewRow('Your major')).getByText('Physics')).toBeInTheDocument();
      expect(within(reviewRow('Preferred time')).getByText('Evening')).toBeInTheDocument();
      expect(within(reviewRow('Your interests')).getByText('Math, Science')).toBeInTheDocument();
      expect(within(reviewRow('Gender')).getByText('Non-binary')).toBeInTheDocument();
    });

    it('shows "None selected" when all interests are toggled off', async () => {
      const user = userEvent.setup();
      renderFull();
      await screen.findByRole('heading', { name: 'About You & Preferences' });
      await user.click(screen.getByRole('button', { name: 'Math' }));
      await user.click(screen.getByRole('button', { name: 'Math' }));
      await goToReview(user);
      expect(within(reviewRow('Your interests')).getByText('None selected')).toBeInTheDocument();
    });

    it('shows "No answer given" for skipped questions', async () => {
      const user = userEvent.setup();
      renderFull();
      await screen.findByRole('heading', { name: 'About You & Preferences' });
      await goToReview(user);
      expect(within(reviewRow('Your major')).getByText('No answer given')).toBeInTheDocument();
      expect(within(reviewRow('Gender')).getByText('No answer given')).toBeInTheDocument();
      expect(within(reviewRow('Avoid list')).getByText('None selected')).toBeInTheDocument();
    });

    it('switches availability modes, paints cells, clears all, and shows counts on review', async () => {
      const user = userEvent.setup();
      renderFull();
      await screen.findByRole('heading', { name: 'About You & Preferences' });
      await user.click(screen.getByRole('button', { name: 'Continue' }));
      await screen.findByRole('heading', { name: 'When are you free?' });

      const modeGroup = screen.getByRole('group', { name: 'Calendar mode' });
      const availableBtn = within(modeGroup).getByRole('button', { name: 'Available' });
      const ifNeededBtn = within(modeGroup).getByRole('button', { name: 'If Needed' });
      const eraseBtn = within(modeGroup).getByRole('button', { name: 'Erase' });
      expect(availableBtn).toHaveAttribute('aria-pressed', 'true');
      expect(ifNeededBtn).toHaveAttribute('aria-pressed', 'false');

      fireEvent.click(screen.getByRole('button', { name: 'Mon 9 AM' }), { detail: 0 });
      fireEvent.click(screen.getByRole('button', { name: 'Tue 9 AM' }), { detail: 0 });
      expect(screen.getByRole('button', { name: 'Mon 9 AM' })).toHaveAttribute('aria-pressed', 'true');

      await user.click(ifNeededBtn);
      expect(ifNeededBtn).toHaveAttribute('aria-pressed', 'true');
      expect(availableBtn).toHaveAttribute('aria-pressed', 'false');
      fireEvent.click(screen.getByRole('button', { name: 'Wed 10 AM' }), { detail: 0 });
      expect(screen.getByRole('button', { name: 'Wed 10 AM' })).toHaveAttribute('data-if-needed', 'true');

      await user.click(eraseBtn);
      expect(eraseBtn).toHaveAttribute('aria-pressed', 'true');
      fireEvent.click(screen.getByRole('button', { name: 'Tue 9 AM' }), { detail: 0 });
      expect(screen.getByRole('button', { name: 'Tue 9 AM' })).toHaveAttribute('aria-pressed', 'false');

      // Review counts: 1 available (Mon 9), 1 if-needed (Wed 10)
      await user.click(screen.getByRole('button', { name: 'Continue' }));
      await user.click(screen.getByRole('button', { name: 'Review answers' }));
      await screen.findByRole('heading', { name: 'Review your answers' });
      const row = reviewRow('When are you free?');
      expect(within(row).getByText('Available (1)')).toBeInTheDocument();
      expect(within(row).getByText('If Needed (1)')).toBeInTheDocument();

      // Back to availability, clear all
      await user.click(screen.getByRole('button', { name: 'Edit When are you free?' }));
      await screen.findByRole('heading', { name: 'When are you free?', level: 2 });
      await user.click(screen.getByRole('button', { name: 'Clear all' }));
      const grid = screen.getByRole('group', { name: 'Weekly availability chart' });
      within(grid)
        .getAllByRole('button')
        .forEach((cell) => expect(cell).toHaveAttribute('aria-pressed', 'false'));

      await user.click(screen.getByRole('button', { name: 'Continue' }));
      await user.click(screen.getByRole('button', { name: 'Review answers' }));
      const row2 = reviewRow('When are you free?');
      expect(within(row2).getByText('Available (0)')).toBeInTheDocument();
      expect(within(row2).getByText('If Needed (0)')).toBeInTheDocument();
    });

    it('accepts legacy array-format availability answers', async () => {
      const user = userEvent.setup();
      surveyService.getMyResponse.mockResolvedValue({ answers: { qAvail: ['Mon-09', 'Tue-10'] } });
      renderFull();
      await screen.findByRole('heading', { name: 'About You & Preferences' });
      await user.click(screen.getByRole('button', { name: 'Continue' }));
      expect(screen.getByRole('button', { name: 'Mon 9 AM' })).toHaveAttribute('aria-pressed', 'true');
      await user.click(screen.getByRole('button', { name: 'Continue' }));
      await user.click(screen.getByRole('button', { name: 'Review answers' }));
      const row = reviewRow('When are you free?');
      expect(within(row).getByText('Available (2)')).toBeInTheDocument();
      expect(within(row).getByText('If Needed (0)')).toBeInTheDocument();
    });

    it('shows block list names from the roster, falling back to email and uid', async () => {
      const user = userEvent.setup();
      surveyService.getStudents.mockResolvedValue([
        { uid: 'u-alice', name: 'Alice Smith', email: 'alice@example.com' },
        { uid: 'u-bob', email: 'bob@example.com' },
      ]);
      surveyService.getMyResponse.mockResolvedValue({
        answers: { qBlock: ['u-alice', 'u-bob', 'u-ghost'] },
      });
      renderFull();
      await screen.findByRole('heading', { name: 'About You & Preferences' });
      await waitFor(() => expect(surveyService.getStudents).toHaveBeenCalled());
      await goToReview(user);
      expect(
        within(reviewRow('Avoid list')).getByText('Alice Smith, bob@example.com, u-ghost'),
      ).toBeInTheDocument();
    });

    it('lets the student block a classmate on the block list step', async () => {
      const user = userEvent.setup();
      surveyService.getStudents.mockResolvedValue([
        { uid: 'u-alice', name: 'Alice Smith', email: 'alice@example.com' },
      ]);
      renderFull();
      await screen.findByRole('heading', { name: 'About You & Preferences' });
      await user.click(screen.getByRole('button', { name: 'Continue' }));
      await user.click(screen.getByRole('button', { name: 'Continue' }));
      await screen.findByRole('heading', { name: 'Avoid list' });
      await user.click(await screen.findByRole('checkbox'));
      await user.click(screen.getByRole('button', { name: 'Review answers' }));
      expect(within(reviewRow('Avoid list')).getByText('Alice Smith')).toBeInTheDocument();
    });
  });

  describe('loading and saving', () => {
    it('loads earlier answers and offers "Save changes"', async () => {
      const user = userEvent.setup();
      surveyService.getMyResponse.mockResolvedValue({
        answers: { qText: 'Biology', qGender: 'Woman' },
      });
      renderFull();
      expect(await screen.findByText(/You already answered this survey/)).toBeInTheDocument();
      expect(surveyService.getMyResponse).toHaveBeenCalledWith('s-full', 'u-student');
      expect(screen.getByPlaceholderText('Your answer')).toHaveValue('Biology');
      expect(screen.getByRole('button', { name: 'Woman' })).toHaveAttribute('aria-pressed', 'true');
      await goToReview(user);
      expect(screen.getByRole('button', { name: 'Save changes' })).toBeInTheDocument();
      expect(within(reviewRow('Your major')).getByText('Biology')).toBeInTheDocument();
    });

    it('shows an error when earlier answers fail to load', async () => {
      surveyService.getMyResponse.mockRejectedValue(new Error('offline'));
      renderFull();
      expect(await screen.findByRole('alert')).toHaveTextContent('Could not load your earlier answers: offline');
      // Still renders the form after loading fails
      expect(screen.getByRole('heading', { name: 'About You & Preferences' })).toBeInTheDocument();
    });

    it('shows a closed-survey message when save is permission-denied', async () => {
      const user = userEvent.setup();
      surveyService.saveResponse.mockRejectedValue({ code: 'permission-denied', message: 'nope' });
      renderFull();
      await screen.findByRole('heading', { name: 'About You & Preferences' });
      await goToReview(user);
      await user.click(screen.getByRole('button', { name: 'Submit survey' }));
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'This survey is closed, so your answers were not saved.',
      );
      expect(screen.getByRole('button', { name: 'Submit survey' })).toBeEnabled();
    });

    it('shows a generic error for other save failures', async () => {
      const user = userEvent.setup();
      surveyService.saveResponse.mockRejectedValue(new Error('quota exceeded'));
      renderFull();
      await screen.findByRole('heading', { name: 'About You & Preferences' });
      await goToReview(user);
      await user.click(screen.getByRole('button', { name: 'Submit survey' }));
      expect(await screen.findByRole('alert')).toHaveTextContent('Could not save your answers: quota exceeded');
    });

    it('shows "Saving..." while saving, then "Back to surveys" which calls onExit', async () => {
      const user = userEvent.setup();
      let resolveSave;
      surveyService.saveResponse.mockImplementation(
        () => new Promise((resolve) => { resolveSave = resolve; }),
      );
      const onExit = jest.fn();
      renderFull({ onExit });
      await screen.findByRole('heading', { name: 'About You & Preferences' });
      await user.type(screen.getByPlaceholderText('Your answer'), 'Art');
      await goToReview(user);
      await user.click(screen.getByRole('button', { name: 'Submit survey' }));
      expect(screen.getByRole('button', { name: 'Saving...' })).toBeDisabled();
      resolveSave();
      expect(await screen.findByRole('status')).toHaveTextContent('Your answers are saved');
      expect(surveyService.saveResponse).toHaveBeenCalledWith(
        's-full',
        mockUser,
        mockProfile,
        expect.objectContaining({ qText: 'Art' }),
      );
      expect(screen.queryByRole('button', { name: 'Back' })).not.toBeInTheDocument();
      const backToSurveys = screen.getByRole('button', { name: 'Back to surveys' });
      await user.click(backToSurveys);
      expect(onExit).toHaveBeenCalledTimes(1);
    });

    it('clears the saved state when editing after a save', async () => {
      const user = userEvent.setup();
      renderFull();
      await screen.findByRole('heading', { name: 'About You & Preferences' });
      await goToReview(user);
      await user.click(screen.getByRole('button', { name: 'Submit survey' }));
      await screen.findByRole('status');
      await user.click(screen.getByRole('button', { name: 'Edit Your major' }));
      await user.type(screen.getByPlaceholderText('Your answer'), 'x');
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
      expect(screen.getByText(/You already answered this survey/)).toBeInTheDocument();
    });
  });

  describe('navigation and preview', () => {
    it('jumps to the matching step from a review Edit button', async () => {
      const user = userEvent.setup();
      renderFull();
      await screen.findByRole('heading', { name: 'About You & Preferences' });
      await goToReview(user);

      await user.click(screen.getByRole('button', { name: 'Edit Avoid list' }));
      expect(await screen.findByRole('heading', { name: 'Avoid list', level: 2 })).toBeInTheDocument();
      expect(screen.getByText('Step 3 of 3')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Review answers' }));
      await user.click(screen.getByRole('button', { name: 'Edit Gender' }));
      expect(await screen.findByRole('heading', { name: 'About You & Preferences' })).toBeInTheDocument();
      expect(screen.getByText('Step 1 of 3')).toBeInTheDocument();
    });

    it('Back goes to the previous step and on step 1 calls onExit', async () => {
      const user = userEvent.setup();
      const onExit = jest.fn();
      renderFull({ onExit });
      await screen.findByRole('heading', { name: 'About You & Preferences' });
      await user.click(screen.getByRole('button', { name: 'Continue' }));
      expect(screen.getByRole('heading', { name: 'When are you free?' })).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'When are you free?' })).toHaveFocus();
      await user.click(screen.getByRole('button', { name: 'Back' }));
      expect(screen.getByRole('heading', { name: 'About You & Preferences' })).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Back to surveys' }));
      expect(onExit).toHaveBeenCalledTimes(1);
    });

    it('preview mode skips loading, shows a banner, and exits via "Exit preview"', async () => {
      const user = userEvent.setup();
      const onExit = jest.fn();
      renderFull({ preview: true, onExit });
      expect(screen.getByRole('heading', { name: 'About You & Preferences' })).toBeInTheDocument();
      expect(surveyService.getMyResponse).not.toHaveBeenCalled();
      expect(screen.getByRole('note')).toHaveTextContent(/Preview: this is what students see/);
      expect(screen.getByText('Preview only. Nothing here is saved.')).toBeInTheDocument();

      // On step 1 the back button reads "Exit preview"
      expect(screen.getByRole('button', { name: 'Exit preview' })).toBeInTheDocument();

      await goToReview(user);
      const exitButtons = screen.getAllByRole('button', { name: 'Exit preview' });
      expect(exitButtons).toHaveLength(1);
      expect(screen.queryByRole('button', { name: 'Submit survey' })).not.toBeInTheDocument();
      await user.click(exitButtons[0]);
      expect(onExit).toHaveBeenCalledTimes(1);
      expect(surveyService.saveResponse).not.toHaveBeenCalled();
    });

    it('starts on the availability step when there are no general questions', async () => {
      const survey = {
        id: 's-avail',
        title: 'Avail only',
        startHour: 9,
        endHour: 10,
        questions: [{ id: 'qa', type: 'availability', label: 'Your availability' }],
      };
      const user = userEvent.setup();
      render(<SurveyFlow survey={survey} user={mockUser} profile={mockProfile} onExit={jest.fn()} />);
      expect(await screen.findByRole('heading', { name: 'Your availability', level: 2 })).toBeInTheDocument();
      expect(screen.getByRole('group', { name: 'Calendar mode' })).toBeInTheDocument();
      expect(screen.getByText('Step 1 of 1')).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'About You & Preferences' })).not.toBeInTheDocument();
      expect(surveyService.getStudents).not.toHaveBeenCalled();
      await user.click(screen.getByRole('button', { name: 'Review answers' }));
      expect(await screen.findByRole('heading', { name: 'Review your answers' })).toBeInTheDocument();
    });

    it('an availability question with no label falls back to "Availability" in the heading and review', async () => {
      const survey = {
        id: 's-nolabel',
        title: 'No label',
        startHour: 9,
        endHour: 10,
        questions: [{ id: 'qa', type: 'availability' }],
      };
      const user = userEvent.setup();
      render(<SurveyFlow survey={survey} user={mockUser} profile={mockProfile} onExit={jest.fn()} />);
      expect(await screen.findByRole('heading', { name: 'Availability', level: 2 })).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Review answers' }));
      expect(await screen.findByRole('heading', { name: 'Availability', level: 3 })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Edit Availability' })).toBeInTheDocument();
    });
  });
});
