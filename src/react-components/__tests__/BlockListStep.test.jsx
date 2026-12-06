import '@testing-library/jest-dom';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import BlockListStep from '@groups/BlockListStep.jsx';
import { getStudents } from '@survey/surveyService';

jest.mock('@survey/surveyService', () => ({ getStudents: jest.fn() }));

const STUDENTS = [
  { uid: 'me', name: 'Current User', email: 'me@school.edu' },
  { uid: 'u1', name: 'Alice Anderson', email: 'alice@school.edu' },
  { uid: 'u2', name: 'Bob Brown', email: 'bobby@example.org' },
  { uid: 'u3', name: '', email: 'carol@school.edu' },
];

function renderStep(props = {}) {
  const onChange = props.onChange ?? jest.fn();
  const utils = render(
    <BlockListStep
      question={{ label: 'Who would you rather not work with?' }}
      value={[]}
      onChange={onChange}
      currentUserId="me"
      students={STUDENTS}
      {...props}
    />,
  );
  return { ...utils, onChange };
}

function classmateList() {
  return screen.getByRole('group', { name: 'Classmates to block' });
}

describe('BlockListStep', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('loading the roster', () => {
    it('calls getStudents and lists classmates when no students prop is given', async () => {
      getStudents.mockResolvedValue(STUDENTS);
      renderStep({ students: undefined });

      expect(await screen.findByRole('checkbox', { name: /Alice Anderson/ })).toBeInTheDocument();
      expect(getStudents).toHaveBeenCalledTimes(1);
      expect(screen.getByRole('checkbox', { name: /Bob Brown/ })).toBeInTheDocument();
      expect(screen.queryByText('Loading classmates...')).not.toBeInTheDocument();
    });

    it('shows a loading message while getStudents is pending', async () => {
      let resolve;
      getStudents.mockReturnValue(new Promise((r) => { resolve = r; }));
      renderStep({ students: undefined });

      expect(screen.getByText('Loading classmates...')).toBeInTheDocument();
      expect(screen.queryByRole('group', { name: 'Classmates to block' })).not.toBeInTheDocument();

      resolve(STUDENTS);
      expect(await screen.findByRole('checkbox', { name: /Alice Anderson/ })).toBeInTheDocument();
    });

    it('shows an alert when getStudents fails', async () => {
      getStudents.mockRejectedValue(new Error('network down'));
      renderStep({ students: undefined });

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent('Could not load classmates: network down');
      expect(screen.queryByText('Loading classmates...')).not.toBeInTheDocument();
    });

    it('clears a load error once a students prop is supplied', async () => {
      getStudents.mockRejectedValue(new Error('network down'));
      const { rerender } = renderStep({ students: undefined });
      expect(await screen.findByRole('alert')).toBeInTheDocument();

      rerender(
        <BlockListStep question={{ label: 'Q' }} value={[]} onChange={jest.fn()} currentUserId="me" students={STUDENTS} />,
      );
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(screen.getByRole('checkbox', { name: /Alice Anderson/ })).toBeInTheDocument();
    });

    it('does not call getStudents when a students prop is given', () => {
      renderStep();

      expect(getStudents).not.toHaveBeenCalled();
      expect(screen.getByRole('checkbox', { name: /Alice Anderson/ })).toBeInTheDocument();
    });

    it('ignores a late getStudents result after unmount', async () => {
      let resolve;
      getStudents.mockReturnValue(new Promise((r) => { resolve = r; }));
      const { unmount } = renderStep({ students: undefined });
      unmount();
      resolve(STUDENTS);
      await Promise.resolve();
      expect(getStudents).toHaveBeenCalledTimes(1);
    });
  });

  describe('roster filtering', () => {
    it('leaves the current user out of the list', () => {
      renderStep();

      const boxes = within(classmateList()).getAllByRole('checkbox');
      expect(boxes).toHaveLength(3);
      expect(screen.queryByText('Current User')).not.toBeInTheDocument();
    });

    it('filters by name, ignoring case', async () => {
      const user = userEvent.setup();
      renderStep();

      await user.type(screen.getByLabelText('Search classmates'), 'ALICE');

      const boxes = within(classmateList()).getAllByRole('checkbox');
      expect(boxes).toHaveLength(1);
      expect(boxes[0]).toHaveAccessibleName(/Alice Anderson/);
    });

    it('filters by email, ignoring case', async () => {
      const user = userEvent.setup();
      renderStep();

      await user.type(screen.getByLabelText('Search classmates'), 'Example.ORG');

      const boxes = within(classmateList()).getAllByRole('checkbox');
      expect(boxes).toHaveLength(1);
      expect(boxes[0]).toHaveAccessibleName(/Bob Brown/);
    });

    it('shows a no-match message when the search matches nobody', async () => {
      const user = userEvent.setup();
      renderStep();

      await user.type(screen.getByLabelText('Search classmates'), 'zzz');

      expect(screen.getByText('No classmates match your search.')).toBeInTheDocument();
      expect(screen.queryByRole('group', { name: 'Classmates to block' })).not.toBeInTheDocument();
    });

    it('shows an empty-roster message when there are no other classmates', () => {
      renderStep({ students: [{ uid: 'me', name: 'Current User', email: 'me@school.edu' }] });

      expect(screen.getByText('No other classmates available.')).toBeInTheDocument();
    });

    it('shows email as the name when a classmate has no name', () => {
      renderStep();

      expect(screen.getByRole('checkbox', { name: 'carol@school.edu' })).toBeInTheDocument();
    });
  });

  describe('blocking', () => {
    it('adds a uid when a classmate is checked', async () => {
      const user = userEvent.setup();
      const { onChange } = renderStep({ value: ['u2'] });

      await user.click(screen.getByRole('checkbox', { name: /Alice Anderson/ }));

      expect(onChange).toHaveBeenCalledTimes(1);
      expect(onChange.mock.calls[0][0]).toEqual(expect.arrayContaining(['u1', 'u2']));
      expect(onChange.mock.calls[0][0]).toHaveLength(2);
    });

    it('removes a uid when a classmate is unchecked', async () => {
      const user = userEvent.setup();
      const { onChange } = renderStep({ value: ['u1'] });

      const checkedAlice = screen.getByRole('checkbox', { name: /Alice Anderson/ });
      expect(checkedAlice).toBeChecked();
      expect(within(classmateList()).getByText('Blocked')).toBeInTheDocument();

      await user.click(checkedAlice);

      expect(onChange).toHaveBeenCalledWith([]);
    });

    it('shows blocked chips with a count heading', () => {
      renderStep({ value: ['u1', 'u3'] });

      expect(screen.getByText('Blocked classmates (2)')).toBeInTheDocument();
      const chips = screen.getAllByRole('button', { pressed: true });
      expect(chips).toHaveLength(2);
      expect(chips[0]).toHaveTextContent('Alice Anderson');
      expect(chips[1]).toHaveTextContent('carol@school.edu');
    });

    it('removes a uid when its chip is clicked', async () => {
      const user = userEvent.setup();
      const { onChange } = renderStep({ value: ['u1', 'u2'] });

      await user.click(screen.getByRole('button', { name: /Alice Anderson/, pressed: true }));

      expect(onChange).toHaveBeenCalledWith(['u2']);
    });

    it('shows the uid on a chip for someone not in the roster', () => {
      renderStep({ value: ['ghost-uid'] });

      expect(screen.getByRole('button', { name: /ghost-uid/, pressed: true })).toBeInTheDocument();
    });

    it('does not show chips or Clear all when nothing is blocked', () => {
      renderStep();

      expect(screen.queryByText(/Blocked classmates/)).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Clear all/ })).not.toBeInTheDocument();
    });

    it('treats a non-array value as nothing blocked', () => {
      renderStep({ value: 'u1' });

      expect(screen.queryByText(/Blocked classmates/)).not.toBeInTheDocument();
    });

    it('calls onChange with [] when Clear all is clicked', async () => {
      const user = userEvent.setup();
      const { onChange } = renderStep({ value: ['u1', 'u2'] });

      await user.click(screen.getByRole('button', { name: 'Clear all (2)' }));

      expect(onChange).toHaveBeenCalledWith([]);
    });
  });

  describe('heading', () => {
    it('uses question.label', () => {
      renderStep();

      expect(
        screen.getByRole('heading', { level: 2, name: 'Who would you rather not work with?' }),
      ).toBeInTheDocument();
    });

    it('falls back to "Block list" with no question', () => {
      renderStep({ question: undefined });

      expect(screen.getByRole('heading', { level: 2, name: 'Block list' })).toBeInTheDocument();
    });
  });
});
