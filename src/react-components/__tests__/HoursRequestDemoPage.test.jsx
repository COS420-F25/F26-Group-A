import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import HoursRequestDemoPage from '../screens/HoursRequestDemoPage.jsx';

const marked = () =>
  screen.getAllByRole('button', { pressed: true }).filter((el) => el.dataset.slot).map((el) => el.dataset.slot).sort();

test('the demo shows the mockup data without Firebase', async () => {
  render(<HoursRequestDemoPage />);

  expect(await screen.findByRole('heading', { name: 'Can you add an hour or two?' })).toBeInTheDocument();
  expect(marked()).toEqual(['Mon-17', 'Mon-18', 'Thu-19']);
  expect(screen.getByText('Wed 6–7 PM ET')).toBeInTheDocument();
  expect(screen.getByText(/Answer by Fri, Nov 13\./)).toBeInTheDocument();
});

test('adding the suggested hours works in the demo', async () => {
  const u = userEvent.setup();
  render(<HoursRequestDemoPage />);

  await u.click(await screen.findByRole('button', { name: 'Add these hours as "If needed"' }));

  expect(await screen.findByText('Thanks. Your instructor has your answer.')).toBeInTheDocument();
  expect(marked()).toEqual(['Mon-17', 'Mon-18', 'Thu-19', 'Wed-18', 'Wed-19']);
});

test('the closed demo shows the request with its choices disabled', async () => {
  render(<HoursRequestDemoPage surveyStatus="closed" />);

  expect(await screen.findByRole('button', { name: 'My instructor can decide' })).toBeDisabled();
});
