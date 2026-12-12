import { useCallback, useEffect, useRef, useState } from 'react';

const AUDIO = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
const VIDEO = { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 24, max: 30 } };

/** Human-readable reason a getUserMedia call failed. */
export function mediaErrorMessage(err) {
  switch (err?.name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'Camera and microphone access was blocked. Allow access from the address bar, then retry.';
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'No camera or microphone was found on this device.';
    case 'NotReadableError':
    case 'AbortError':
      return 'Your camera or microphone is being used by another app. Close it, then retry.';
    default:
      return 'Could not access your camera or microphone.';
  }
}

/**
 * The local camera + microphone stream, with graceful fallbacks:
 * audio+video → audio only → video only → none (you can still see and hear your partner).
 */
export default function useLocalMedia() {
  const [stream, setStream] = useState(null);
  const [status, setStatus] = useState('idle'); // idle | requesting | ready | error
  const [error, setError] = useState(null);
  const [errorName, setErrorName] = useState(null);
  const [audioOn, setAudioOn] = useState(true);
  const [videoOn, setVideoOn] = useState(true);
  const streamRef = useRef(null);

  const stopAll = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  const acquire = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus('error');
      setError(window.isSecureContext ? 'This browser does not support video calls.' : 'Video calls need a secure (https) connection.');
      return null;
    }
    setStatus('requesting');
    setError(null);
    stopAll();
    let s = null;
    let firstErr = null;
    for (const constraints of [{ audio: AUDIO, video: VIDEO }, { audio: AUDIO, video: false }, { audio: false, video: VIDEO }]) {
      try {
        s = await navigator.mediaDevices.getUserMedia(constraints);
        break;
      } catch (err) {
        firstErr = firstErr || err;
        if (err?.name === 'NotAllowedError' || err?.name === 'SecurityError') break; // the user said no: don't prompt again
      }
    }
    if (!s) {
      setStream(null);
      setStatus('error');
      setError(mediaErrorMessage(firstErr));
      setErrorName(firstErr?.name || 'Error');
      setAudioOn(false);
      setVideoOn(false);
      return null;
    }
    streamRef.current = s;
    const hasAudio = s.getAudioTracks().length > 0;
    const hasVideo = s.getVideoTracks().length > 0;
    s.getAudioTracks().forEach((t) => { t.enabled = audioOn; });
    s.getVideoTracks().forEach((t) => { t.enabled = videoOn; });
    setAudioOn((v) => v && hasAudio);
    setVideoOn((v) => v && hasVideo);
    setStream(s);
    setStatus('ready');
    if (!hasAudio || !hasVideo) {
      setError(!hasAudio ? 'No microphone available: others will not hear you.' : 'No camera available: you will join with audio only.');
      setErrorName('Partial');
    } else {
      setErrorName(null);
    }
    return s;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stopAll]);

  const toggleAudio = useCallback(() => {
    const tracks = streamRef.current?.getAudioTracks() || [];
    if (!tracks.length) return;
    setAudioOn((on) => {
      tracks.forEach((t) => { t.enabled = !on; });
      return !on;
    });
  }, []);

  const toggleVideo = useCallback(() => {
    const tracks = streamRef.current?.getVideoTracks() || [];
    if (!tracks.length) return;
    setVideoOn((on) => {
      tracks.forEach((t) => { t.enabled = !on; });
      return !on;
    });
  }, []);

  useEffect(() => stopAll, [stopAll]);

  return {
    stream,
    status,
    error,
    errorName,
    audioOn,
    videoOn,
    hasAudio: Boolean(stream?.getAudioTracks().length),
    hasVideo: Boolean(stream?.getVideoTracks().length),
    acquire,
    toggleAudio,
    toggleVideo,
    stop: stopAll,
  };
}

/** 0..1 loudness of a stream's audio, sampled ~7 times a second (for the speaking indicator). */
export function useAudioLevel(stream, enabled = true) {
  const [level, setLevel] = useState(0);
  useEffect(() => {
    const track = stream?.getAudioTracks()[0];
    if (!track || !enabled || typeof window.AudioContext === 'undefined') {
      setLevel(0);
      return undefined;
    }
    let ctx;
    let timer;
    try {
      ctx = new AudioContext();
      const src = ctx.createMediaStreamSource(new MediaStream([track]));
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      src.connect(analyser);
      const data = new Uint8Array(analyser.fftSize);
      timer = setInterval(() => {
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) {
          const v = (data[i] - 128) / 128;
          sum += v * v;
        }
        setLevel(Math.min(1, Math.sqrt(sum / data.length) * 4));
      }, 140);
    } catch {
      /* analyser not available */
    }
    return () => {
      clearInterval(timer);
      ctx?.close().catch(() => {});
    };
  }, [stream, enabled]);
  return level;
}
