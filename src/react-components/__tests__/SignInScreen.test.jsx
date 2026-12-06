import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SignInScreen from '../screens/SignInScreen.jsx';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { signInWithGoogle, useRedirectWhenSignedIn } from '@authent/authShared.jsx';

jest.mock('firebase/auth', () => ({ signInWithEmailAndPassword: jest.fn() }));
jest.mock('@authent/auth.js', () => ({
  auth: { name: 'mock-auth' },
  friendlyError: jest.fn((e) => `friendly: ${e.message}`),
}));
jest.mock('@authent/authShared.jsx', () => {
  const actual = jest.requireActual('@authent/authShared.jsx');
  return {
    ...actual,
    signInWithGoogle: jest.fn(),
    useRedirectWhenSignedIn: jest.fn(),
    FinishSetup: () => <div>Finish setup form</div>,
  };
});

beforeEach(() => {
  jest.clearAllMocks();
  useRedirectWhenSignedIn.mockReturnValue({ user: null, profile: null, loading: false });
});

async function fillAndSubmit(u) {
  render(<SignInScreen />);
  await u.type(screen.getByLabelText('Email'), 'a@b.edu');
  await u.type(screen.getByLabelText('Password'), 'pw1234');
  await u.click(screen.getByRole('button', { name: 'Sign in' }));
}

describe('SignInScreen', () => {
  it('renders the sign-in form with a link to sign up', () => {
    render(<SignInScreen />);
    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sign up' })).toHaveAttribute('href', '/signup');
    expect(screen.getByRole('button', { name: 'Continue with Google' })).toBeInTheDocument();
  });

  it('signs in with the typed email and password', async () => {
    signInWithEmailAndPassword.mockResolvedValue({});
    await fillAndSubmit(userEvent.setup());
    expect(signInWithEmailAndPassword).toHaveBeenCalledWith({ name: 'mock-auth' }, 'a@b.edu', 'pw1234');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows the friendly error when sign-in fails', async () => {
    signInWithEmailAndPassword.mockRejectedValue(new Error('bad creds'));
    await fillAndSubmit(userEvent.setup());
    expect(await screen.findByRole('alert')).toHaveTextContent('friendly: bad creds');
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled();
  });

  it('shows "Signing in..." and disables the button while waiting', async () => {
    signInWithEmailAndPassword.mockReturnValue(new Promise(() => {}));
    await fillAndSubmit(userEvent.setup());
    expect(screen.getByRole('button', { name: 'Signing in...' })).toBeDisabled();
  });

  it('starts Google sign-in from the Google button', async () => {
    signInWithGoogle.mockResolvedValue();
    render(<SignInScreen />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Continue with Google' }));
    expect(signInWithGoogle).toHaveBeenCalledTimes(1);
  });

  it('shows the error when Google sign-in fails', async () => {
    signInWithGoogle.mockRejectedValue(new Error('popup closed'));
    render(<SignInScreen />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Continue with Google' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('friendly: popup closed');
  });

  it('shows "Signing you in…" while the profile loads', () => {
    useRedirectWhenSignedIn.mockReturnValue({ user: { uid: '1' }, profile: null, loading: true });
    render(<SignInScreen />);
    expect(screen.getByRole('heading', { name: 'Signing you in…' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Email')).not.toBeInTheDocument();
  });

  it('shows "Signing you in…" once the profile exists', () => {
    useRedirectWhenSignedIn.mockReturnValue({ user: { uid: '1' }, profile: { role: 'student' }, loading: false });
    render(<SignInScreen />);
    expect(screen.getByRole('heading', { name: 'Signing you in…' })).toBeInTheDocument();
  });

  it('asks a signed-in user with no profile to finish setting up', () => {
    useRedirectWhenSignedIn.mockReturnValue({ user: { uid: '1' }, profile: null, loading: false });
    render(<SignInScreen />);
    expect(screen.getByRole('heading', { name: 'Finish setting up' })).toBeInTheDocument();
    expect(screen.getByText('Finish setup form')).toBeInTheDocument();
  });
});
