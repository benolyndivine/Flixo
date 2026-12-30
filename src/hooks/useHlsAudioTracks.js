import { useState, useEffect, useCallback, useRef } from 'react';
import Hls from 'hls.js';

/**
 * Mirrors whatever audio tracks hls.js parsed out of the HLS master playlist
 * (#EXT-X-MEDIA:TYPE=AUDIO entries) — never a hardcoded list. If the source
 * only has one audio track, `audioTracks` will have length 1, same as VLC
 * showing a single/disabled entry for a mono-audio file.
 *
 * @param {React.MutableRefObject<Hls|null>} hlsRef - ref holding the active Hls instance
 */
export function useHlsAudioTracks(hlsRef) {
  const [audioTracks, setAudioTracks] = useState([]);
  const [currentTrackId, setCurrentTrackId] = useState(-1);

  // Keep stable references so hls.off(...) in cleanup actually removes
  // the same function that was passed to hls.on(...).
  const handlersRef = useRef({});

  useEffect(() => {
    const hls = hlsRef.current;
    if (!hls) return;

    const syncTracks = () => {
      setAudioTracks(hls.audioTracks || []);
      setCurrentTrackId(hls.audioTrack);
    };

    const onSwitched = (_event, data) => {
      setCurrentTrackId(data.id);
    };

    handlersRef.current = { syncTracks, onSwitched };

    hls.on(Hls.Events.MANIFEST_PARSED, syncTracks);
    hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, syncTracks);
    hls.on(Hls.Events.AUDIO_TRACK_SWITCHED, onSwitched);

    // Manifest may have already parsed before this hook mounted
    // (e.g. player remounted while the same Hls instance lives on).
    if (hls.audioTracks && hls.audioTracks.length) syncTracks();

    return () => {
      hls.off(Hls.Events.MANIFEST_PARSED, syncTracks);
      hls.off(Hls.Events.AUDIO_TRACKS_UPDATED, syncTracks);
      hls.off(Hls.Events.AUDIO_TRACK_SWITCHED, onSwitched);
    };
  }, [hlsRef]);

  const selectTrack = useCallback((id) => {
    const hls = hlsRef.current;
    if (!hls) return;
    hls.audioTrack = id; // hls.js swaps the audio playlist and keeps playback position
  }, [hlsRef]);

  return { audioTracks, currentTrackId, selectTrack };
}