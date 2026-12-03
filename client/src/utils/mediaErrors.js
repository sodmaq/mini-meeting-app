/** Turns getUserMedia failures into messages a person can act on. */
export function describeMediaError(error) {
  switch (error?.name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
      return 'Camera or microphone access was blocked. Allow access in your browser’s site settings, then try again.';
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return 'No camera or microphone was found. Connect a device and try again.';
    case 'NotReadableError':
    case 'TrackStartError':
      return 'Your camera or microphone is in use by another app. Close it and try again.';
    case 'OverconstrainedError':
      return 'Your camera or microphone does not support the requested settings.';
    case 'SecurityError':
      return 'Media access needs a secure page (HTTPS or localhost).';
    default:
      return 'Could not access your camera or microphone.';
  }
}

export const isMediaDevicesSupported = () => Boolean(navigator.mediaDevices?.getUserMedia);
