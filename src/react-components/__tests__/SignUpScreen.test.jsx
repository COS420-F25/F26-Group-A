import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SignUpScreen, { ROLES } from '../screens/SignUpScreen.jsx';
import { createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';
import { createProfile } from '@authent/auth.js';
import { signInWithGoogle, useRedirectWhenSignedIn } from '@authent/authShared.jsx';

jest.mock('firebase/auth', () => ({
  createUserWithEmailAndPassword: jest.fn(),
  updateProfile: jest.fn(),
}));
jest.mock('@authent/auth.js', () => ({
  auth: { name: 'mock-auth' },
  createProfile: jest.fn(),
  friendlyError: jest.fn((e) => `friendly: ${e.message}`),
}));
jest.mock('@authent/authShared.jsx', () => {
  const actual = jest.requireActual('@authent/authShared.jsx');
  return {
    ...actual,
    signInWithGoogle: jest.fn(),
    useRedirectWhenSignedIn: jest.fn(),
    FinishSetup: (props) => (
      <div>Finish setup form ({props.initialRole}) {props.initialError}</div>
    ),
  };
});

beforeEach(() => {
  jest.clearAllMocks();
  useRedirectWhenSignedIn.mockReturnValue({ user: null, profile: null, loading: false });
});

async function chooseRole(u, title) {
  await u.click(screen.getByRole('button', { name: new RegExp(title) }));
}

async function fillForm(u, { code } = {}) {
  await u.type(screen.getByLabelText('Name'), '  Jo Doe ');
  await u.type(screen.getByLabelText('Email'), 'jo@school.edu');
  await u.type(screen.getByLabelText('Password'), 'pw1234');
  if (code) await u.type(screen.getByLabelText('Instructor code'), code);
  await u.click(screen.getByRole('button', { name: 'Create account' }));
}

describe('SignUpScreen role step', () => {
  it('offers a button for each role and a link to sign in', () => {
    render(<SignUpScreen />);
    expect(ROLES).toHaveLength(2);
    expect(screen.getByRole('button', { name: /Student/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Instructor/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/signin');
  });

  it('shows the form for the chosen role', async () => {
    const u = userEvent.setup();
    render(<SignUpScreen />);
    await chooseRole(u, 'Student');
    expect(screen.getByText('Signing up as Student')).toBeInTheDocument();
    expect(screen.getByLabelText('Name')).toBeInTheDocument();
    expect(screen.queryByLabelText('Instructor code')).not.toBeInTheDocument();
  });

  it('shows the instructor code field for instructors', async () => {
    const u = userEvent.setup();
    render(<SignUpScreen />);
    await chooseRole(u, 'Instructor');
    expect(screen.getByLabelText('Instructor code')).toBeInTheDocument();
  });

  it('"Change role" returns to the role step', async () => {
    const u = userEvent.setup();
    render(<SignUpScreen />);
    await chooseRole(u, 'Student');
    await u.click(screen.getByRole('button', { name: 'Change role' }));
    expect(screen.getByText("I'm signing up as a…")).toBeInTheDocument();
    expect(screen.queryByLabelText('Name')).not.toBeInTheDocument();
  });

  it('"Change role" clears an earlier error', async () => {
    const u = userEvent.setup();
    createUserWithEmailAndPassword.mockRejectedValue(new Error('taken'));
    render(<SignUpScreen />);
    await chooseRole(u, 'Student');
    await fillForm(u);
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Change role' }));
    await chooseRole(u, 'Student');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('SignUpScreen submit', () => {
  it('creates the account, sets the display name, then creates the profile', async () => {
    const u = userEvent.setup();
    const calls = [];
    const cred = { user: { uid: 'new' } };
    createUserWithEmailAndPassword.mockImplementation(async () => { calls.push('create'); return cred; });
    updateProfile.mockImplementation(async () => { calls.push('update'); });
    createProfile.mockImplementation(async () => { calls.push('profile'); });
    render(<SignUpScreen />);
    await chooseRole(u, 'Instructor');
    await fillForm(u, { code: 'secret' });

    expect(await screen.findByRole('button', { name: 'Create account' })).toBeEnabled();
    expect(calls).toEqual(['create', 'update', 'profile']);
    expect(createUserWithEmailAndPassword).toHaveBeenCalledWith({ name: 'mock-auth' }, 'jo@school.edu', 'pw1234');
    expect(updateProfile).toHaveBeenCalledWith(cred.user, { displayName: 'Jo Doe' });
    expect(createProfile).toHaveBeenCalledWith(cred.user, {
      role: 'instructor', displayName: 'Jo Doe', instructorCode: 'secret',
    });
  });

  it('shows the friendly error when account creation fails and skips later steps', async () => {
    const u = userEvent.setup();
    createUserWithEmailAndPassword.mockRejectedValue(new Error('email taken'));
    render(<SignUpScreen />);
    await chooseRole(u, 'Student');
    await fillForm(u);
    expect(await screen.findByRole('alert')).toHaveTextContent('friendly: email taken');
    expect(updateProfile).not.toHaveBeenCalled();
    expect(createProfile).not.toHaveBeenCalled();
  });

  it('shows the error when saving the profile fails', async () => {
    const u = userEvent.setup();
    createUserWithEmailAndPassword.mockResolvedValue({ user: { uid: 'n' } });
    updateProfile.mockResolvedValue();
    createProfile.mockRejectedValue(new Error('bad code'));
    render(<SignUpScreen />);
    await chooseRole(u, 'Instructor');
    await fillForm(u, { code: 'x' });
    expect(await screen.findByRole('alert')).toHaveTextContent('friendly: bad code');
  });

  it('shows "Creating account..." and disables the button while waiting', async () => {
    const u = userEvent.setup();
    createUserWithEmailAndPassword.mockReturnValue(new Promise(() => {}));
    render(<SignUpScreen />);
    await chooseRole(u, 'Student');
    await fillForm(u);
    expect(screen.getByRole('button', { name: 'Creating account...' })).toBeDisabled();
  });

  it('starts Google sign-up, and shows an error if it fails', async () => {
    const u = userEvent.setup();
    signInWithGoogle.mockRejectedValue(new Error('popup closed'));
    render(<SignUpScreen />);
    await chooseRole(u, 'Student');
    await u.click(screen.getByRole('button', { name: 'Continue with Google' }));
    expect(signInWithGoogle).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole('alert')).toHaveTextContent('friendly: popup closed');
  });
});

describe('SignUpScreen when already signed in', () => {
  it('shows "Signing you in…" while the profile loads', () => {
    useRedirectWhenSignedIn.mockReturnValue({ user: { uid: '1' }, profile: null, loading: true });
    render(<SignUpScreen />);
    expect(screen.getByRole('heading', { name: 'Signing you in…' })).toBeInTheDocument();
  });

  it('shows "Signing you in…" when the profile exists', () => {
    useRedirectWhenSignedIn.mockReturnValue({ user: { uid: '1' }, profile: { role: 'student' }, loading: false });
    render(<SignUpScreen />);
    expect(screen.getByRole('heading', { name: 'Signing you in…' })).toBeInTheDocument();
  });

  it('shows the finish-setup step for a user with no profile, defaulting to student', () => {
    useRedirectWhenSignedIn.mockReturnValue({ user: { uid: '1' }, profile: null, loading: false });
    render(<SignUpScreen />);
    expect(screen.getByRole('heading', { name: 'Finish setting up' })).toBeInTheDocument();
    expect(screen.getByText(/Finish setup form \(student\)/)).toBeInTheDocument();
  });
});
