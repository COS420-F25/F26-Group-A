import '@testing-library/jest-dom';
import { render, screen, fireEvent } from '@testing-library/react';
import AvailabilityGrid, { AvailabilityLegend } from '@survey/AvailabilityGrid.jsx';

describe('AvailabilityGrid Component', () => {
  const defaultProps = {
    startHour: 9,
    endHour: 12,
    value: new Set(),
    ifNeededValue: new Set(),
    onChange: jest.fn(),
    disabled: false,
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders days of the week and hours correctly', () => {
    render(<AvailabilityGrid {...defaultProps} />);

    expect(screen.getByRole('group', { name: /Weekly availability chart/i })).toBeInTheDocument();
    expect(screen.getByText('Mon')).toBeInTheDocument();
    expect(screen.getByText('Sun')).toBeInTheDocument();
    expect(screen.getByText('9 AM')).toBeInTheDocument();
    expect(screen.getByText('11 AM')).toBeInTheDocument();
  });

  it('toggles time slot selection via click', () => {
    const onChange = jest.fn();
    render(<AvailabilityGrid {...defaultProps} onChange={onChange} mode="paint" />);

    const slotButton = screen.getByRole('button', { name: /Mon 9 AM/i });
    fireEvent.click(slotButton, { detail: 0 });

    expect(onChange).toHaveBeenCalledTimes(1);
    const newSet = onChange.mock.calls[0][0];
    expect(newSet.has('Mon-09')).toBe(true);
  });

  it('does not allow interaction when disabled prop is true', () => {
    const onChange = jest.fn();
    render(<AvailabilityGrid {...defaultProps} disabled={true} onChange={onChange} />);

    const slotButton = screen.getByRole('button', { name: /Mon 9 AM/i });
    fireEvent.click(slotButton, { detail: 0 });

    expect(onChange).not.toHaveBeenCalled();
  });

  it('reflects initial values correctly with aria-pressed', () => {
    const initialValue = new Set(['Mon-09', 'Tue-10']);
    render(<AvailabilityGrid {...defaultProps} value={initialValue} />);

    expect(screen.getByRole('button', { name: /Mon 9 AM/i })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /Tue 10 AM/i })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /Wed 9 AM/i })).toHaveAttribute('aria-pressed', 'false');
  });

  describe('mode', () => {
    it('paint mode marks a cell and returns updated set', () => {
      const onChange = jest.fn();
      render(<AvailabilityGrid {...defaultProps} value={new Set(['Mon-09'])} mode="paint" onChange={onChange} />);

      fireEvent.click(screen.getByRole('button', { name: /Tue 9 AM/i }), { detail: 0 });
      expect(onChange).toHaveBeenCalledTimes(1);
      expect([...onChange.mock.calls[0][0]].sort()).toEqual(['Mon-09', 'Tue-09']);
    });

    it('erase mode clears a marked cell', () => {
      const onChange = jest.fn();
      render(<AvailabilityGrid {...defaultProps} value={new Set(['Mon-09'])} mode="erase" onChange={onChange} />);

      fireEvent.click(screen.getByRole('button', { name: /Mon 9 AM/i }), { detail: 0 });
      expect(onChange).toHaveBeenCalledTimes(1);
      expect(onChange.mock.calls[0][0].has('Mon-09')).toBe(false);
    });

    it('does not change the Set it was given', () => {
      const value = new Set(['Mon-09']);
      render(<AvailabilityGrid {...defaultProps} value={value} mode="paint" />);
      fireEvent.click(screen.getByRole('button', { name: /Tue 9 AM/i }), { detail: 0 });
      expect([...value]).toEqual(['Mon-09']);
    });

    it('a mouse click (detail 1) is left to pointer events', () => {
      const onChange = jest.fn();
      render(<AvailabilityGrid {...defaultProps} onChange={onChange} />);
      fireEvent.click(screen.getByRole('button', { name: /Mon 9 AM/i }), { detail: 1 });
      expect(onChange).not.toHaveBeenCalled();
    });
  });

  describe('offered and suggested cells', () => {
    const weekdayMornings = ['Mon-09', 'Tue-09', 'Wed-09', 'Wed-10'];

    it('a not-offered cell ignores a click', () => {
      const onChange = jest.fn();
      render(<AvailabilityGrid {...defaultProps} offeredWindows={weekdayMornings} onChange={onChange} mode="paint" />);

      fireEvent.click(screen.getByRole('button', { name: /Sat 9 AM/ }), { detail: 0 });

      expect(onChange).not.toHaveBeenCalled();
    });

    it('a drag across a not-offered cell does not mark it', () => {
      const onChange = jest.fn();
      render(<AvailabilityGrid {...defaultProps} offeredWindows={weekdayMornings} onChange={onChange} mode="paint" />);
      const offered = screen.getByRole('button', { name: /Mon 9 AM/ });
      const notOffered = screen.getByRole('button', { name: /Sat 9 AM/ });
      document.elementFromPoint = jest.fn(() => notOffered);

      try {
        fireEvent.pointerDown(offered);
        fireEvent.pointerMove(offered);

        expect(onChange).toHaveBeenCalledTimes(1);
        expect([...onChange.mock.calls[0][0]]).toEqual(['Mon-09']);
      } finally {
        // Remove the stub even if an assertion fails, so later tests are not affected.
        delete document.elementFromPoint;
      }
    });

    it('a not-offered cell says so in its label and is disabled', () => {
      render(<AvailabilityGrid {...defaultProps} offeredWindows={weekdayMornings} />);

      const cell = screen.getByRole('button', { name: 'Sat 9 AM, not offered' });
      expect(cell).toBeDisabled();
      expect(cell).toHaveAttribute('data-offered', 'false');
    });

    it('an offered cell keeps its plain label', () => {
      render(<AvailabilityGrid {...defaultProps} offeredWindows={weekdayMornings} />);

      expect(screen.getByRole('button', { name: 'Mon 9 AM' })).toBeEnabled();
    });

    it('with no offeredWindows every cell is offered', () => {
      render(<AvailabilityGrid {...defaultProps} />);

      expect(screen.getByRole('button', { name: 'Sun 11 AM' })).toBeEnabled();
      expect(screen.queryByRole('button', { name: /not offered/ })).not.toBeInTheDocument();
    });

    it('a suggested cell says so in its label', () => {
      render(<AvailabilityGrid {...defaultProps} offeredWindows={weekdayMornings} suggested={['Wed-10']} />);

      const cell = screen.getByRole('button', { name: 'Wed 10 AM, suggested by your instructor' });
      expect(cell).toHaveAttribute('data-suggested', 'true');
    });

    it('a suggested cell can still be painted', () => {
      const onChange = jest.fn();
      render(
        <AvailabilityGrid {...defaultProps} offeredWindows={weekdayMornings} suggested={['Wed-10']} onChange={onChange} mode="ifNeeded" />,
      );

      fireEvent.click(screen.getByRole('button', { name: /Wed 10 AM/ }), { detail: 0 });

      expect([...onChange.mock.calls[0][1]]).toEqual(['Wed-10']);
    });

    it('the legend names the four cell states', () => {
      render(<AvailabilityLegend />);

      for (const label of ['Available', 'If needed', 'Suggested by your instructor', 'Not offered']) {
        expect(screen.getByText(label)).toBeInTheDocument();
      }
    });
  });
});
