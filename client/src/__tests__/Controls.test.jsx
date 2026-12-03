import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import Controls from '../components/Controls.jsx';

describe('Controls', () => {
  it('fires handlers and reflects disabled state', () => {
    const p = { onToggleAudio: vi.fn(), onToggleVideo: vi.fn(), onLeave: vi.fn() };
    const { rerender } = render(<Controls audioEnabled videoEnabled hasAudio hasVideo {...p} />);
    fireEvent.click(screen.getByLabelText('Mute microphone'));
    fireEvent.click(screen.getByLabelText('Turn camera off'));
    fireEvent.click(screen.getByLabelText('Leave meeting'));
    expect(p.onToggleAudio).toHaveBeenCalled(); expect(p.onToggleVideo).toHaveBeenCalled(); expect(p.onLeave).toHaveBeenCalled();
    rerender(<Controls audioEnabled={false} videoEnabled={false} hasAudio hasVideo {...p} />);
    expect(screen.getByLabelText('Unmute microphone')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText('Turn camera on')).toBeInTheDocument();
  });
  it('disables controls for missing devices', () => {
    render(<Controls audioEnabled hasAudio={false} videoEnabled hasVideo onToggleAudio={() => {}} onToggleVideo={() => {}} onLeave={() => {}} />);
    expect(screen.getByLabelText('Mute microphone')).toBeDisabled();
  });
});
