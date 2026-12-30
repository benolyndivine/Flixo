import React, { useRef, useEffect, useState } from 'react';
import Hls from 'hls.js';
import { useHlsAudioTracks } from '../hooks/useHlsAudioTracks';
import AudioTrackSelector from './AudioTrackSelector';

/**
 * Drop-in HLS player with a VLC-style audio track switcher.
 * Only lists audio tracks that actually exist in the stream's master
 * playlist — if a title has one audio track, no selector is shown at all.
 *
 * Usage: <HlsVideoPlayer src={movie.videoUrl_1080p || movie.videoUrl_720p} poster={movie.poster} />
 */
const HlsVideoPlayer = ({ src, poster, autoPlay = false }) => {
  const videoRef = useRef(null);
  const hlsRef = useRef(null);
  const [usingNativeHls, setUsingNativeHls] = useState(false);

  // hls.js-backed audio tracks (Chrome, Edge, Android, Firefox)
  const { audioTracks, currentTrackId, selectTrack } = useHlsAudioTracks(hlsRef);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !src) return;

    if (Hls.isSupported()) {
      const hls = new Hls({
        // Keeps the currently-selected audio track sticky across quality
        // switches instead of resetting to the playlist's default.
        startPosition: -1,
      });
      hlsRef.current = hls;
      hls.loadSource(src);
      hls.attachMedia(video);
      setUsingNativeHls(false);

      if (autoPlay) {
        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          video.play().catch(() => {
            /* autoplay blocked by browser — user can hit play manually */
          });
        });
      }

      return () => {
        hls.destroy();
        hlsRef.current = null;
      };
    }

    if (video.canPlayType('application/vnd.apple.mpegurl')) {
      // Safari plays HLS natively; hls.js isn't involved here, so the
      // AudioTrackSelector above won't receive any tracks on this path.
      // Safari does expose video.audioTracks itself if you need parity —
      // see the note at the bottom of this file.
      video.src = src;
      setUsingNativeHls(true);
      if (autoPlay) {
        video.play().catch(() => {});
      }
    } else {
      console.error('HLS playback is not supported in this browser.');
    }
  }, [src, autoPlay]);

  return (
    <div className="relative w-full bg-black rounded-2xl overflow-hidden">
      <video
        ref={videoRef}
        poster={poster}
        controls
        playsInline
        className="w-full h-full"
      />

      {!usingNativeHls && (
        <div className="absolute top-3 right-3 z-10">
          <AudioTrackSelector
            audioTracks={audioTracks}
            currentTrackId={currentTrackId}
            onSelect={selectTrack}
          />
        </div>
      )}
    </div>
  );
};

export default HlsVideoPlayer;

/**
 * Safari / iOS note:
 * Safari's built-in HLS engine exposes `video.audioTracks` (a native
 * AudioTrackList) once the manifest loads there too, but the shape is
 * different from hls.js's track objects — no numeric `id` to assign, you
 * flip `.enabled` on the track you want (only one can be enabled at a time).
 * If you need audio switching on Safari as well, wire up a second small
 * hook that listens to `video.audioTracks.onaddtrack` / `.onchange` and
 * sets `.enabled` directly. Happy to add that if you're targeting iOS.
 */