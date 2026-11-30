import '@testing-library/jest-dom';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

global.fetch = global.fetch || jest.fn();

import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
} from 'firebase/auth';
import {
  auth,
  createProfile,
  friendlyError,
  signOutAndGoHome,
  useUserProfile,
} from '@authent/auth.js';
import { signInWithGoogle } from '@authent/authShared.jsx';
import FirebaseAuth from '@authent/FirebaseAuth.jsx';

// ---------- Mocks ----------
jest.mock('@authent/auth.js', () => ({
  auth: { name: 'mock-auth' },
  createProfile: jest.fn(),
  friendlyError: jest.fn(),
  signOutAndGoHome: jest.fn(),
  useUserProfile: jest.fn(),
}));

jest.mock('@authent/authShared.jsx', () => ({
  signInWithGoogle: jest.fn(),
}));

jest.mock('firebase/auth', () => ({
  signInWithEmailAndPassword: jest.fn(),
  createUserWithEmailAndPassword: jest.fn(),
  updateProfile: jest.fn(),
}));

// ---------- Fixtures & helpers ----------
const fbUser = { uid: 'u1', email: 'jane@example.com', displayName: 'Jane Doe' };
const loggedOut = { user: null, profile: null, loading: false, error: null };
const loading = { user: null, profile: null, loading: true, error: null };
const noRole = { user: fbUser, profile: null, loading: false, error: null };
const signedIn = {
  user: fbUser,
  profile: { role: 'student', displayName: 'Jane Doe' },
  loading: false,
  error: null,
};

const FRIENDLY_MAP = {
  'auth/invalid-credential': 'Wrong email or password.',
  'auth/wrong-password': 'Wrong email or password.',
  'auth/user-not-found': 'Wrong email or password.',
  'auth/email-already-in-use': 'An account with that email already exists.',
  'auth/weak-password': 'Password must be at least 6 characters.',
  'permission-denied': 'The instructor code was not accepted.',
};

const makeErr = (code, message = 'raw firebase message') =>
  Object.assign(new Error(message), { code });

const deferred = () => {
  let resolve, reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

const submitButton = () =>
  screen.getAllByRole('button').find((b) => b.getAttribute('type') === 'submit');

function renderAuth(hookState = loggedOut, props = {}) {
  useUserProfile.mockReturnValue(hookState);
  const user = userEvent.setup();
  const utils = render(<FirebaseAuth {...props} />);
  return { user, ...utils };
}

async function openProfileMenu(user, name = /Jane Doe/) {
  await user.click(screen.getByRole('button', { name }));
}

async function fillSignIn(user, email = 'jane@example.com', password = 'hunter22') {
  await user.type(screen.getByPlaceholderText('Email'), email);
  await user.type(screen.getByPlaceholderText('Password'), password);
}

async function switchToSignUp(user) {
  await user.click(screen.getByRole('button', { name: 'Create one' }));
}

async function fillSignUp(
  user,
  { name = 'Jane Doe', email = 'jane@example.com', password = 'hunter22' } = {}
) {
  await user.type(screen.getByPlaceholderText('Name'), name);
  await fillSignIn(user, email, password);
}

beforeEach(() => {
  jest.resetAllMocks();
  useUserProfile.mockReturnValue(loggedOut);
  friendlyError.mockImplementation(
    (err) => FRIENDLY_MAP[err?.code] || err?.message || 'Something went wrong.'
  );
  signInWithEmailAndPassword.mockResolvedValue({ user: fbUser });
  createUserWithEmailAndPassword.mockResolvedValue({ user: fbUser });
  updateProfile.mockResolvedValue();
  createProfile.mockResolvedValue();
  signInWithGoogle.mockResolvedValue({ user: fbUser });
  signOutAndGoHome.mockResolvedValue();
});

// =====================================================================
// 1. AUTH FLOW TRIGGERS
// =====================================================================
describe('FirebaseAuth – auth flow triggers', () => {
  describe('sign in', () => {
    it('calls signInWithEmailAndPassword with auth, email and password', async () => {
      const { user } = renderAuth();
      await fillSignIn(user, 'a@b.com', 'secret123');
      await user.click(submitButton());

      expect(signInWithEmailAndPassword).toHaveBeenCalledTimes(1);
      expect(signInWithEmailAndPassword).toHaveBeenCalledWith(auth, 'a@b.com', 'secret123');
    });

    it('does NOT create an account or profile when signing in', async () => {
      const { user } = renderAuth();
      await fillSignIn(user);
      await user.click(submitButton());

      await waitFor(() => expect(signInWithEmailAndPassword).toHaveBeenCalled());
      expect(createUserWithEmailAndPassword).not.toHaveBeenCalled();
      expect(createProfile).not.toHaveBeenCalled();
    });

    it('disables the submit button while pending, then re-enables it', async () => {
      const d = deferred();
      signInWithEmailAndPassword.mockReturnValue(d.promise);
      const { user } = renderAuth();
      await fillSignIn(user);
      await user.click(submitButton());

      await waitFor(() => expect(submitButton()).toBeDisabled());
      d.resolve({ user: fbUser });
      await waitFor(() => expect(submitButton()).toBeEnabled());
    });

    it('Firebase check when user logs in', async () => {
      signInWithEmailAndPassword.mockResolvedValueOnce({
        user: { uid: '123' },
      });
      const { user } = renderAuth();
      await fillSignIn(user, 'test@example.com', 'password123');
      await user.click(submitButton());

      await waitFor(() => expect(signInWithEmailAndPassword).toHaveBeenCalled());
    });
  });

  describe('sign up', () => {
    it('shows Name and role fields only in sign-up mode', async () => {
      const { user } = renderAuth();
      expect(screen.queryByPlaceholderText('Name')).not.toBeInTheDocument();
      expect(screen.queryByRole('radio', { name: /student/i })).not.toBeInTheDocument();

      await switchToSignUp(user);

      expect(screen.getByPlaceholderText('Name')).toBeInTheDocument();
      expect(screen.getByRole('radio', { name: /student/i })).toBeChecked();
      expect(screen.getByRole('radio', { name: /instructor/i })).not.toBeChecked();
    });

    it('creates the account, sets a trimmed display name, then saves the profile (student)', async () => {
      const newUser = { uid: 'new1', email: 'n@x.com' };
      createUserWithEmailAndPassword.mockResolvedValue({ user: newUser });
      const { user } = renderAuth();
      await switchToSignUp(user);
      await fillSignUp(user, { name: '  Jane Doe  ', email: 'n@x.com', password: 'hunter22' });
      await user.click(screen.getByRole('button', { name: 'Create account' }));

      await waitFor(() => expect(createProfile).toHaveBeenCalled());
      expect(createUserWithEmailAndPassword).toHaveBeenCalledWith(auth, 'n@x.com', 'hunter22');
      expect(updateProfile).toHaveBeenCalledWith(newUser, { displayName: 'Jane Doe' });
      expect(createProfile).toHaveBeenCalledWith(newUser, {
        role: 'student',
        displayName: 'Jane Doe',
        instructorCode: '',
      });
      expect(signInWithEmailAndPassword).not.toHaveBeenCalled();
    });

    it('runs create → updateProfile → createProfile in that order', async () => {
      const { user } = renderAuth();
      await switchToSignUp(user);
      await fillSignUp(user);
      await user.click(screen.getByRole('button', { name: 'Create account' }));

      await waitFor(() => expect(createProfile).toHaveBeenCalled());
      const order = (fn) => fn.mock.invocationCallOrder[0];
      expect(order(createUserWithEmailAndPassword)).toBeLessThan(order(updateProfile));
      expect(order(updateProfile)).toBeLessThan(order(createProfile));
    });

    it('hides the instructor code for students and reveals it for instructors', async () => {
      const { user } = renderAuth();
      await switchToSignUp(user);
      expect(screen.queryByPlaceholderText('Instructor code')).not.toBeInTheDocument();

      await user.click(screen.getByRole('radio', { name: /instructor/i }));
      expect(screen.getByPlaceholderText('Instructor code')).toBeInTheDocument();

      await user.click(screen.getByRole('radio', { name: /student/i }));
      expect(screen.queryByPlaceholderText('Instructor code')).not.toBeInTheDocument();
    });

    it('sends role=instructor and the typed code to createProfile', async () => {
      const { user } = renderAuth();
      await switchToSignUp(user);
      await fillSignUp(user);
      await user.click(screen.getByRole('radio', { name: /instructor/i }));
      await user.type(screen.getByPlaceholderText('Instructor code'), 'LETMEIN');
      await user.click(screen.getByRole('button', { name: 'Create account' }));

      await waitFor(() => expect(createProfile).toHaveBeenCalled());
      expect(createProfile).toHaveBeenCalledWith(
        fbUser,
        expect.objectContaining({ role: 'instructor', instructorCode: 'LETMEIN' })
      );
    });

    it('does not call updateProfile/createProfile if account creation fails', async () => {
      createUserWithEmailAndPassword.mockRejectedValue(makeErr('auth/email-already-in-use'));
      const { user } = renderAuth();
      await switchToSignUp(user);
      await fillSignUp(user);
      await user.click(screen.getByRole('button', { name: 'Create account' }));

      await screen.findByText(/already exists/i);
      expect(updateProfile).not.toHaveBeenCalled();
      expect(createProfile).not.toHaveBeenCalled();
    });

    it('can switch back to sign-in mode', async () => {
      const { user } = renderAuth();
      await switchToSignUp(user);
      await user.click(screen.getByRole('button', { name: 'Sign in' }));

      expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
      expect(screen.queryByPlaceholderText('Name')).not.toBeInTheDocument();
    });
  });

  describe('Google sign-in', () => {
    it('calls signInWithGoogle on click', async () => {
      const { user } = renderAuth();
      await user.click(screen.getByRole('button', { name: /continue with google/i }));

      expect(signInWithGoogle).toHaveBeenCalledTimes(1);
    });
  });

  describe('sign out', () => {
    it('full view: calls signOutAndGoHome', async () => {
      const { user } = renderAuth(signedIn);
      await user.click(screen.getByRole('button', { name: 'Sign out' }));
      expect(signOutAndGoHome).toHaveBeenCalledTimes(1);
    });

    it('compact view: opens the profile menu, then calls signOutAndGoHome', async () => {
      const { user } = renderAuth(signedIn, { compact: true });
      expect(screen.queryByRole('button', { name: 'Sign out' })).not.toBeInTheDocument();
      await openProfileMenu(user);
      await user.click(screen.getByRole('button', { name: 'Sign out' }));
      expect(signOutAndGoHome).toHaveBeenCalledTimes(1);
    });

    it('compact view: the menu closes after signing out', async () => {
      const { user } = renderAuth(signedIn, { compact: true });
      await openProfileMenu(user);
      await user.click(screen.getByRole('button', { name: 'Sign out' }));
      expect(screen.queryByRole('button', { name: 'Sign out' })).not.toBeInTheDocument();
    });

    it('finish-setup view: calls signOutAndGoHome', async () => {
      const { user } = renderAuth(noRole);
      await user.click(screen.getByRole('button', { name: 'Sign out' }));
      expect(signOutAndGoHome).toHaveBeenCalledTimes(1);
    });
  });

  describe('finish setup (signed in, no role)', () => {
    it("saves a student profile using the user's displayName", async () => {
      const { user } = renderAuth(noRole);
      await user.click(screen.getByRole('button', { name: 'Continue' }));

      await waitFor(() => expect(createProfile).toHaveBeenCalled());
      expect(createProfile).toHaveBeenCalledWith(fbUser, {
        role: 'student',
        displayName: 'Jane Doe',
        instructorCode: '',
      });
    });

    it('saves an instructor profile with the code', async () => {
      const { user } = renderAuth(noRole);
      await user.click(screen.getByRole('radio', { name: /instructor/i }));
      await user.type(screen.getByPlaceholderText('Instructor code'), 'SECRET');
      await user.click(screen.getByRole('button', { name: 'Continue' }));

      await waitFor(() => expect(createProfile).toHaveBeenCalled());
      expect(createProfile).toHaveBeenCalledWith(fbUser, {
        role: 'instructor',
        displayName: 'Jane Doe',
        instructorCode: 'SECRET',
      });
    });

    it('falls back to the email prefix when there is no displayName', async () => {
      const u = { uid: 'u2', email: 'sam.smith@example.com', displayName: null };
      const { user } = renderAuth({ user: u, profile: null, loading: false, error: null });
      await user.click(screen.getByRole('button', { name: 'Continue' }));

      await waitFor(() => expect(createProfile).toHaveBeenCalled());
      expect(createProfile).toHaveBeenCalledWith(
        u,
        expect.objectContaining({ displayName: 'sam.smith' })
      );
    });

    it('falls back to an empty string when there is neither displayName nor email', async () => {
      const u = { uid: 'u3', email: null, displayName: null };
      const { user } = renderAuth({ user: u, profile: null, loading: false, error: null });
      await user.click(screen.getByRole('button', { name: 'Continue' }));

      await waitFor(() => expect(createProfile).toHaveBeenCalled());
      expect(createProfile).toHaveBeenCalledWith(
        u,
        expect.objectContaining({ displayName: '' })
      );
    });
  });
});

// =====================================================================
// 2. ERROR MESSAGES
// =====================================================================
describe('FirebaseAuth – error messages', () => {
  it('shows no error initially', () => {
    renderAuth();
    expect(
      screen.queryByText(/wrong email|already exists|at least 6|not accepted/i)
    ).not.toBeInTheDocument();
  });

  it.each([['auth/invalid-credential'], ['auth/wrong-password'], ['auth/user-not-found']])(
    "sign-in failure %s shows 'Wrong email or password.'",
    async (code) => {
      signInWithEmailAndPassword.mockRejectedValue(makeErr(code, 'Firebase: raw text'));
      const { user } = renderAuth();
      await fillSignIn(user);
      await user.click(submitButton());

      expect(await screen.findByText('Wrong email or password.')).toBeInTheDocument();
      expect(screen.queryByText(/Firebase: raw text/)).not.toBeInTheDocument();
    }
  );

  it('sign-up with auth/email-already-in-use shows the friendly message', async () => {
    createUserWithEmailAndPassword.mockRejectedValue(makeErr('auth/email-already-in-use'));
    const { user } = renderAuth();
    await switchToSignUp(user);
    await fillSignUp(user);
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(
      await screen.findByText('An account with that email already exists.')
    ).toBeInTheDocument();
  });

  it('sign-up with auth/weak-password shows the friendly message', async () => {
    createUserWithEmailAndPassword.mockRejectedValue(makeErr('auth/weak-password'));
    const { user } = renderAuth();
    await switchToSignUp(user);
    await fillSignUp(user, { password: '123' });
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(
      await screen.findByText('Password must be at least 6 characters.')
    ).toBeInTheDocument();
  });

  it('sign-up with a rejected instructor code (permission-denied) shows the friendly message', async () => {
    createProfile.mockRejectedValue(makeErr('permission-denied'));
    const { user } = renderAuth();
    await switchToSignUp(user);
    await fillSignUp(user);
    await user.click(screen.getByRole('radio', { name: /instructor/i }));
    await user.type(screen.getByPlaceholderText('Instructor code'), 'WRONG');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByText('The instructor code was not accepted.')).toBeInTheDocument();
  });

  it('finish-setup with a rejected instructor code shows the friendly message and keeps the form', async () => {
    createProfile.mockRejectedValue(makeErr('permission-denied'));
    const { user } = renderAuth(noRole);
    await user.click(screen.getByRole('radio', { name: /instructor/i }));
    await user.type(screen.getByPlaceholderText('Instructor code'), 'WRONG');
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    expect(await screen.findByText('The instructor code was not accepted.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Continue' })).toBeInTheDocument();
  });

  it('falls back to err.message for unknown error codes', async () => {
    signInWithEmailAndPassword.mockRejectedValue(
      makeErr('auth/too-many-requests', 'Too many attempts, slow down.')
    );
    const { user } = renderAuth();
    await fillSignIn(user);
    await user.click(submitButton());

    expect(await screen.findByText('Too many attempts, slow down.')).toBeInTheDocument();
  });

  it('shows an error when Google sign-in fails', async () => {
    signInWithGoogle.mockRejectedValue(
      makeErr('auth/popup-closed-by-user', 'Popup closed before finishing.')
    );
    const { user } = renderAuth();
    await user.click(screen.getByRole('button', { name: /continue with google/i }));

    expect(await screen.findByText('Popup closed before finishing.')).toBeInTheDocument();
  });

  it('clears a previous error when the user submits again', async () => {
    signInWithEmailAndPassword
      .mockRejectedValueOnce(makeErr('auth/invalid-credential'))
      .mockResolvedValueOnce({ user: fbUser });
    const { user } = renderAuth();
    await fillSignIn(user);
    await user.click(submitButton());
    await screen.findByText('Wrong email or password.');

    await user.click(submitButton());
    await waitFor(() =>
      expect(screen.queryByText('Wrong email or password.')).not.toBeInTheDocument()
    );
  });

  it('re-enables the submit button after a failure', async () => {
    signInWithEmailAndPassword.mockRejectedValue(makeErr('auth/invalid-credential'));
    const { user } = renderAuth();
    await fillSignIn(user);
    await user.click(submitButton());

    await screen.findByText('Wrong email or password.');
    expect(submitButton()).toBeEnabled();
  });
});

// =====================================================================
// 3. STATE SYNCHRONIZATION
// =====================================================================
describe('FirebaseAuth – state synchronization', () => {
  describe('loading', () => {
    it("compact: shows 'Loading...' and no sign-in button", () => {
      renderAuth(loading, { compact: true });
      expect(screen.getByText('Loading...')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Sign in' })).not.toBeInTheDocument();
    });

    it("full: has no loading message, it shows the sign-in form while loading", () => {
      renderAuth(loading);
      expect(screen.queryByText('Loading...')).not.toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
    });

    it('compact: does not flash the finish-setup button while a signed-in user is still loading', () => {
      renderAuth({ user: fbUser, profile: null, loading: true, error: null }, { compact: true });
      expect(screen.getByText('Loading...')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Choose role' })).not.toBeInTheDocument();
      expect(screen.queryByText('Finish setting up')).not.toBeInTheDocument();
    });

    it('full: does not show the finish-setup form while a signed-in user is still loading', () => {
      renderAuth({ user: fbUser, profile: null, loading: true, error: null });
      expect(screen.queryByText('Finish setting up')).not.toBeInTheDocument();
    });

    it('compact: shows a short error when the profile could not be loaded', () => {
      renderAuth({ user: fbUser, profile: null, loading: false, error: new Error('denied') }, { compact: true });
      expect(screen.getByText('Auth error')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Choose role' })).not.toBeInTheDocument();
    });
  });

  describe('logged out', () => {
    it('full: shows sign-in form, no sign-out button', () => {
      renderAuth(loggedOut);
      expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Sign out' })).not.toBeInTheDocument();
    });

    it('compact: shows Sign up and Sign in links to the full pages, no form', () => {
      renderAuth(loggedOut, { compact: true });
      expect(screen.getByRole('link', { name: 'Sign up' })).toHaveAttribute('href', '/signup');
      expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/signin');
      expect(screen.queryByPlaceholderText('Email')).not.toBeInTheDocument();
    });
  });

  describe('signed in with a role', () => {
    it('full: shows name, role badge and Sign out; no form', () => {
      renderAuth(signedIn);
      expect(screen.getByText(/Signed in as Jane Doe/)).toBeInTheDocument();
      expect(screen.getByText('student')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument();
      expect(screen.queryByPlaceholderText('Email')).not.toBeInTheDocument();
    });

    it('compact: shows the initial, name and role on one button, with the menu closed', () => {
      renderAuth(
        { ...signedIn, profile: { role: 'instructor', displayName: 'Prof X' } },
        { compact: true }
      );
      const trigger = screen.getByRole('button', { name: /Prof X/ });
      expect(trigger).toHaveAttribute('aria-expanded', 'false');
      expect(screen.getByText('P')).toBeInTheDocument();
      expect(screen.getByText('Prof X')).toBeInTheDocument();
      expect(screen.getByText('instructor')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Sign out' })).not.toBeInTheDocument();
    });

    it('compact: the menu shows the name, email, role and a Sign out button', async () => {
      const { user } = renderAuth(
        { ...signedIn, profile: { role: 'instructor', displayName: 'Prof X' } },
        { compact: true }
      );
      await openProfileMenu(user, /Prof X/);
      expect(screen.getByRole('button', { name: /Prof X/ })).toHaveAttribute('aria-expanded', 'true');
      expect(screen.getByText('jane@example.com')).toBeInTheDocument();
      expect(screen.getByText('Role: instructor')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument();
    });

    it('compact: clicking the button again closes the menu', async () => {
      const { user } = renderAuth(signedIn, { compact: true });
      await openProfileMenu(user);
      await openProfileMenu(user);
      expect(screen.queryByRole('button', { name: 'Sign out' })).not.toBeInTheDocument();
    });

    it('compact: clicking outside the menu closes it', async () => {
      const { user } = renderAuth(signedIn, { compact: true });
      await openProfileMenu(user);
      await user.click(document.body);
      expect(screen.queryByRole('button', { name: 'Sign out' })).not.toBeInTheDocument();
    });

    it('compact: clicking inside the menu does not close it', async () => {
      const { user } = renderAuth(signedIn, { compact: true });
      await openProfileMenu(user);
      await user.click(screen.getByText('Role: student'));
      expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument();
    });

    it('name falls back: profile.displayName → user.displayName → user.email', () => {
      const first = renderAuth({
        user: { ...fbUser, displayName: 'Auth Name' },
        profile: { role: 'student', displayName: 'Profile Name' },
        loading: false,
        error: null,
      });
      expect(screen.getByText(/Profile Name/)).toBeInTheDocument();
      first.unmount();

      const second = renderAuth({
        user: { ...fbUser, displayName: 'Auth Name' },
        profile: { role: 'student' },
        loading: false,
        error: null,
      });
      expect(screen.getByText(/Auth Name/)).toBeInTheDocument();
      second.unmount();

      renderAuth({
        user: { ...fbUser, displayName: null },
        profile: { role: 'student' },
        loading: false,
        error: null,
      });
      expect(screen.getByText(/jane@example\.com/)).toBeInTheDocument();
    });
  });

  describe('signed in without a role', () => {
    it('full: shows the finish-setup form instead of sign-in', () => {
      renderAuth(noRole);
      expect(screen.getByRole('heading', { name: 'Finish setting up' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Continue' })).toBeInTheDocument();
      expect(screen.queryByPlaceholderText('Email')).not.toBeInTheDocument();
      expect(screen.queryByText(/Signed in as/)).not.toBeInTheDocument();
    });

    it("compact: shows a 'Choose role' button and the popover starts closed", () => {
      renderAuth(noRole, { compact: true });
      const toggle = screen.getByRole('button', { name: 'Choose role' });
      expect(toggle).toHaveAttribute('aria-expanded', 'false');
      expect(screen.queryByText('Finish setting up')).not.toBeInTheDocument();
    });

    it("compact: clicking 'Choose role' opens the finish-setup form, and clicking again closes it", async () => {
      const { user } = renderAuth(noRole, { compact: true });
      const toggle = screen.getByRole('button', { name: 'Choose role' });

      await user.click(toggle);
      expect(toggle).toHaveAttribute('aria-expanded', 'true');
      expect(screen.getByText('Finish setting up')).toBeInTheDocument();

      await user.click(toggle);
      expect(screen.queryByText('Finish setting up')).not.toBeInTheDocument();
    });

    it('compact: clicking outside closes the finish-setup popover', async () => {
      const { user } = renderAuth(noRole, { compact: true });
      await user.click(screen.getByRole('button', { name: 'Choose role' }));
      await user.click(document.body);
      expect(screen.queryByText('Finish setting up')).not.toBeInTheDocument();
    });

    it('compact: the finish-setup popover saves the chosen role', async () => {
      const { user } = renderAuth(noRole, { compact: true });
      await user.click(screen.getByRole('button', { name: 'Choose role' }));
      await user.click(screen.getByRole('button', { name: 'Continue' }));
      await waitFor(() => expect(createProfile).toHaveBeenCalledTimes(1));
      expect(createProfile.mock.calls[0][1]).toMatchObject({ role: 'student' });
    });
  });

  describe('transitions', () => {
    it('logged out → logged in swaps the form for the signed-in view', () => {
      const { rerender } = renderAuth(loggedOut);
      expect(screen.getByPlaceholderText('Email')).toBeInTheDocument();

      useUserProfile.mockReturnValue(signedIn);
      rerender(<FirebaseAuth />);

      expect(screen.queryByPlaceholderText('Email')).not.toBeInTheDocument();
      expect(screen.getByText(/Signed in as Jane Doe/)).toBeInTheDocument();
    });

    it('logged in → logged out swaps back to the sign-in form', () => {
      const { rerender } = renderAuth(signedIn);
      useUserProfile.mockReturnValue(loggedOut);
      rerender(<FirebaseAuth />);

      expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
      expect(screen.queryByText(/Signed in as/)).not.toBeInTheDocument();
    });

    it('loading → logged out reveals the form', () => {
      const { rerender } = renderAuth(loading);
      useUserProfile.mockReturnValue(loggedOut);
      rerender(<FirebaseAuth />);
      expect(screen.getByPlaceholderText('Email')).toBeInTheDocument();
    });

    it("compact: a user with no role gets a 'Choose role' button, then the profile button once a role exists", async () => {
      const { user, rerender } = renderAuth(loggedOut, { compact: true });
      expect(screen.getByRole('link', { name: 'Sign in' })).toBeInTheDocument();

      useUserProfile.mockReturnValue(noRole);
      rerender(<FirebaseAuth compact />);
      expect(screen.getByRole('button', { name: 'Choose role' })).toBeInTheDocument();
      expect(screen.queryByText('Finish setting up')).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Choose role' }));
      expect(screen.getByText('Finish setting up')).toBeInTheDocument();

      useUserProfile.mockReturnValue(signedIn);
      rerender(<FirebaseAuth compact />);
      expect(screen.queryByText('Finish setting up')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Choose role' })).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Jane Doe/ })).toBeInTheDocument();
    });

    it("shows the finish-setup form with a disabled 'Saving...' button while the role is being saved right after sign-up", async () => {
      const profileSave = deferred();
      createProfile.mockReturnValue(profileSave.promise);

      const { user, rerender } = renderAuth(loggedOut);
      await switchToSignUp(user);
      await fillSignUp(user);
      await user.click(screen.getByRole('button', { name: 'Create account' }));
      await waitFor(() => expect(createProfile).toHaveBeenCalled());

      useUserProfile.mockReturnValue(noRole);
      rerender(<FirebaseAuth />);
      expect(screen.getByText('Finish setting up')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Saving...' })).toBeDisabled();

      useUserProfile.mockReturnValue(signedIn);
      profileSave.resolve();
      rerender(<FirebaseAuth />);
      expect(await screen.findByText(/Signed in as Jane Doe/)).toBeInTheDocument();
    });

    it('after a failed instructor code at sign-up, finish-setup shows the error so they can retry', async () => {
      createProfile.mockRejectedValueOnce(makeErr('permission-denied'));
      const { user, rerender } = renderAuth(loggedOut);
      await switchToSignUp(user);
      await fillSignUp(user);
      await user.click(screen.getByRole('radio', { name: /instructor/i }));
      await user.type(screen.getByPlaceholderText('Instructor code'), 'BAD');
      await user.click(screen.getByRole('button', { name: 'Create account' }));
      await screen.findByText('The instructor code was not accepted.');

      useUserProfile.mockReturnValue(noRole);
      rerender(<FirebaseAuth />);

      expect(screen.getByText('Finish setting up')).toBeInTheDocument();
      expect(screen.getByText('The instructor code was not accepted.')).toBeInTheDocument();
    });
  });
});
