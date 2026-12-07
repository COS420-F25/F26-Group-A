import { render, screen, waitFor, renderHook } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  DESTINATIONS,
  destinationFor,
  signInWithGoogle,
  useRedirectWhenSignedIn,
  AuthCard,
  TextField,
  RolePicker,
  FinishSetup,
} from '@authent/authShared.jsx';
import { signInWithPopup, GoogleAuthProvider } from 'firebase/auth';
import { createProfile, friendlyError, signOutAndGoHome, useUserProfile } from '@authent/auth.js';
import { navigate } from '@utils/ui.jsx';

jest.mock('firebase/auth', () => ({
  GoogleAuthProvider: jest.fn(),
  signInWithPopup: jest.fn(),
}));
jest.mock('@authent/auth.js', () => ({
  auth: { name: 'mock-auth' },
  createProfile: jest.fn(),
  friendlyError: jest.fn((e) => `friendly: ${e.message}`),
  signOutAndGoHome: jest.fn(),
  useUserProfile: jest.fn(),
}));
jest.mock('@utils/ui.jsx', () => ({ navigate: { to: jest.fn() } }));

beforeEach(() => {
  jest.clearAllMocks();
  useUserProfile.mockReturnValue({ user: null, profile: null, loading: false, error: null });
});

describe('destinationFor', () => {
  it('sends students to /survey and instructors to /instructor', () => {
    expect(destinationFor('student')).toBe('/survey');
    expect(destinationFor('instructor')).toBe('/instructor');
  });

  it('falls back to the student page for unknown or missing roles', () => {
    expect(destinationFor('admin')).toBe(DESTINATIONS.student);
    expect(destinationFor(undefined)).toBe(DESTINATIONS.student);
  });
});

describe('signInWithGoogle', () => {
  it('opens the popup with the auth object and a Google provider', async () => {
    await signInWithGoogle();
    expect(GoogleAuthProvider).toHaveBeenCalledTimes(1);
    expect(signInWithPopup).toHaveBeenCalledWith(
      { name: 'mock-auth' },
      GoogleAuthProvider.mock.instances[0],
    );
  });

  it('lets a popup failure propagate to the caller', async () => {
    signInWithPopup.mockRejectedValueOnce(new Error('popup closed'));
    await expect(signInWithGoogle()).rejects.toThrow('popup closed');
  });
});

describe('useRedirectWhenSignedIn', () => {
  it('navigates to the role destination once user and role exist', () => {
    useUserProfile.mockReturnValue({ user: { uid: '1' }, profile: { role: 'instructor' } });
    renderHook(() => useRedirectWhenSignedIn());
    expect(navigate.to).toHaveBeenCalledWith('/instructor');
  });

  it('does not navigate with a user but no profile', () => {
    useUserProfile.mockReturnValue({ user: { uid: '1' }, profile: null });
    renderHook(() => useRedirectWhenSignedIn());
    expect(navigate.to).not.toHaveBeenCalled();
  });

  it('does not navigate when signed out, and returns the profile state', () => {
    const state = { user: null, profile: null, loading: false };
    useUserProfile.mockReturnValue(state);
    const { result } = renderHook(() => useRedirectWhenSignedIn());
    expect(navigate.to).not.toHaveBeenCalled();
    expect(result.current).toBe(state);
  });
});

describe('AuthCard', () => {
  it('renders the title, optional subtitle and children', () => {
    render(<AuthCard title="Hello" subtitle="Sub"><p>child</p></AuthCard>);
    expect(screen.getByRole('heading', { level: 1, name: 'Hello' })).toBeInTheDocument();
    expect(screen.getByText('Sub')).toBeInTheDocument();
    expect(screen.getByText('child')).toBeInTheDocument();
  });

  it('omits the subtitle when none is given', () => {
    const { container } = render(<AuthCard title="Hello" />);
    expect(container.querySelector('p')).toBeNull();
  });
});

describe('TextField', () => {
  it('links its label to the input and reports typed text', async () => {
    const onChange = jest.fn();
    render(<TextField id="f" label="Email" type="email" value="" onChange={onChange} />);
    const input = screen.getByLabelText('Email');
    expect(input).toHaveAttribute('type', 'email');
    expect(input).toBeRequired();
    await userEvent.setup().type(input, 'a');
    expect(onChange).toHaveBeenCalledWith('a');
  });

  it('can be made optional', () => {
    render(<TextField id="f" label="Opt" value="" onChange={() => {}} required={false} />);
    expect(screen.getByLabelText('Opt')).not.toBeRequired();
  });
});

describe('RolePicker', () => {
  it('checks the current role and reports a change', async () => {
    const setRole = jest.fn();
    render(<RolePicker role="student" setRole={setRole} />);
    expect(screen.getByRole('radio', { name: 'Student' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Instructor' })).not.toBeChecked();
    await userEvent.setup().click(screen.getByRole('radio', { name: 'Instructor' }));
    expect(setRole).toHaveBeenCalledWith('instructor');
  });
});

describe('FinishSetup', () => {
  const user = { uid: 'u1', email: 'jo@school.edu', displayName: 'Jo Doe' };
  beforeEach(() => {
    useUserProfile.mockReturnValue({ user, profile: null, loading: false });
  });

  it('shows the instructor code field only for instructors', async () => {
    const u = userEvent.setup();
    render(<FinishSetup />);
    expect(screen.queryByLabelText('Instructor code')).not.toBeInTheDocument();
    await u.click(screen.getByRole('radio', { name: 'Instructor' }));
    expect(screen.getByLabelText('Instructor code')).toBeInTheDocument();
  });

  it('starts on the given initial role and shows the initial error', () => {
    render(<FinishSetup initialRole="instructor" initialError="Earlier problem" />);
    expect(screen.getByRole('radio', { name: 'Instructor' })).toBeChecked();
    expect(screen.getByRole('alert')).toHaveTextContent('Earlier problem');
  });

  it('creates a student profile using the account display name', async () => {
    createProfile.mockResolvedValue();
    render(<FinishSetup />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Continue' }));
    await waitFor(() =>
      expect(createProfile).toHaveBeenCalledWith(user, {
        role: 'student', displayName: 'Jo Doe', instructorCode: '',
      }),
    );
  });

  it('falls back to the email prefix and sends the instructor code', async () => {
    useUserProfile.mockReturnValue({ user: { uid: 'u2', email: 'sam@school.edu' } });
    createProfile.mockResolvedValue();
    const u = userEvent.setup();
    render(<FinishSetup />);
    await u.click(screen.getByRole('radio', { name: 'Instructor' }));
    await u.type(screen.getByLabelText('Instructor code'), 'secret');
    await u.click(screen.getByRole('button', { name: 'Continue' }));
    await waitFor(() =>
      expect(createProfile).toHaveBeenCalledWith(
        { uid: 'u2', email: 'sam@school.edu' },
        { role: 'instructor', displayName: 'sam', instructorCode: 'secret' },
      ),
    );
  });

  it('shows the friendly error when saving fails, then re-enables the button', async () => {
    createProfile.mockRejectedValue(new Error('nope'));
    render(<FinishSetup />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('friendly: nope');
    expect(friendlyError).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled();
  });

  it('shows "Saving..." and disables the button while saving', async () => {
    let finish;
    createProfile.mockReturnValue(new Promise((r) => { finish = r; }));
    render(<FinishSetup />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByRole('button', { name: 'Saving...' })).toBeDisabled();
    finish();
    expect(await screen.findByRole('button', { name: 'Continue' })).toBeEnabled();
  });

  it('signs out when "Sign out" is clicked', async () => {
    render(<FinishSetup />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Sign out' }));
    expect(signOutAndGoHome).toHaveBeenCalledTimes(1);
  });
});
