import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useLocalMedia } from '../hooks/useLocalMedia.js';

const makeTrack = (kind) => ({ kind, enabled: true, stop: vi.fn() });
const makeStream = (kinds) => {
  const tracks = kinds.map(makeTrack);
  return { tracks, getTracks: () => tracks, getAudioTracks: () => tracks.filter((t) => t.kind === 'audio'), getVideoTracks: () => tracks.filter((t) => t.kind === 'video') };
};
const setGum = (impl) => { Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: impl }, configurable: true }); };

describe('useLocalMedia', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('toggles real track.enabled and stops tracks on unmount', async () => {
    const stream = makeStream(['audio', 'video']);
    setGum(vi.fn().mockResolvedValue(stream));
    const { result, unmount } = renderHook(() => useLocalMedia());
    await waitFor(() => expect(result.current.stream).toBe(stream));

    act(() => result.current.toggleAudio());
    expect(stream.tracks[0].enabled).toBe(false);
    expect(result.current.audioEnabled).toBe(false);
    act(() => result.current.toggleVideo());
    expect(stream.tracks[1].enabled).toBe(false);
    act(() => result.current.toggleVideo());
    expect(stream.tracks[1].enabled).toBe(true);

    unmount();
    stream.tracks.forEach((t) => expect(t.stop).toHaveBeenCalled());
  });

  it('reports permission denial', async () => {
    setGum(vi.fn().mockRejectedValue(Object.assign(new Error('denied'), { name: 'NotAllowedError' })));
    const { result } = renderHook(() => useLocalMedia());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toMatch(/blocked/i);
    expect(result.current.stream).toBeNull();
  });

  it('falls back to audio-only when no camera exists', async () => {
    const audioOnly = makeStream(['audio']);
    const gum = vi.fn()
      .mockRejectedValueOnce(Object.assign(new Error('none'), { name: 'NotFoundError' }))
      .mockResolvedValueOnce(audioOnly);
    setGum(gum);
    const { result } = renderHook(() => useLocalMedia());
    await waitFor(() => expect(result.current.stream).toBe(audioOnly));
    expect(result.current.notice).toMatch(/no camera/i);
    expect(result.current.videoEnabled).toBe(false);
  });

  it('stops a stream that resolves after unmount (no leaked camera)', async () => {
    const stream = makeStream(['audio', 'video']);
    let resolve; setGum(vi.fn(() => new Promise((r) => { resolve = r; })));
    const { unmount } = renderHook(() => useLocalMedia());
    unmount();
    await act(async () => { resolve(stream); });
    stream.tracks.forEach((t) => expect(t.stop).toHaveBeenCalled());
  });
});
