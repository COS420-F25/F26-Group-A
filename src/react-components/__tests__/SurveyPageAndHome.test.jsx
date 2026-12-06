import { render, screen, within } from '@testing-library/react';
import SurveyPage from '../screens/SurveyPage.jsx';
import InstructorHome, { STEPS } from '../screens/InstructorHome.jsx';

const mockGate = jest.fn();
jest.mock('@/RoleGate.jsx', () => ({
  __esModule: true,
  default: (props) => props.children(mockGate()),
}));
jest.mock('@survey/InstructorSurveys', () => (props) => (
  <div>Instructor surveys for {props.user.uid} ({props.profile.role})</div>
));
jest.mock('@survey/StudentSurveys', () => (props) => (
  <div>Student surveys for {props.user.uid} ({props.profile.role})</div>
));

describe('SurveyPage', () => {
  it('shows the instructor view for instructors', () => {
    mockGate.mockReturnValue({ user: { uid: 'i1' }, profile: { role: 'instructor' } });
    render(<SurveyPage />);
    expect(screen.getByText('Instructor surveys for i1 (instructor)')).toBeInTheDocument();
    expect(screen.queryByText(/Student surveys/)).not.toBeInTheDocument();
  });

  it('shows the student view for students', () => {
    mockGate.mockReturnValue({ user: { uid: 's1' }, profile: { role: 'student' } });
    render(<SurveyPage />);
    expect(screen.getByText('Student surveys for s1 (student)')).toBeInTheDocument();
    expect(screen.queryByText(/Instructor surveys/)).not.toBeInTheDocument();
  });
});

describe('InstructorHome', () => {
  it('has a headline and a link to start the survey builder', () => {
    render(<InstructorHome />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/small group they can be honest with/);
    expect(screen.getByRole('link', { name: /Set up reflection groups/ })).toHaveAttribute('href', '#create');
  });

  it('lists every setup step in order with its time and title', () => {
    render(<InstructorHome />);
    const items = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(items).toHaveLength(STEPS.length);
    STEPS.forEach((step, i) => {
      expect(items[i]).toHaveTextContent(`STEP ${i + 1} · ${step.time}`);
      expect(within(items[i]).getByRole('heading', { level: 3, name: step.title })).toBeInTheDocument();
    });
  });

  it('links to the demo groups page', () => {
    render(<InstructorHome />);
    expect(screen.getByRole('link', { name: 'See Demo Groups' })).toHaveAttribute('href', '/groups-demo');
  });
});
