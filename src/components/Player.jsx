import React, { useState, useRef, useEffect, useCallback } from 'react';
import Hls from 'hls.js';
import { 
  Play, Pause, RotateCcw, RotateCw, Volume2, VolumeX, 
  Maximize, Minimize, ArrowLeft, Settings, Loader2, X, Sliders, Gauge, Maximize2, MessageSquareText, Globe, Sun, Check, AudioLines
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { ScreenOrientation } from '@capacitor/screen-orientation';
import { StatusBar } from '@capacitor/status-bar';
import { Mute } from '@capgo/capacitor-mute';

const DEFAULT_SAMPLE = "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4";

export function useHlsAudioTracks(hlsRef) {
  const [audioTracks, setAudioTracks] = useState([]);
  const [currentTrackId, setCurrentTrackId] = useState(-1);
  const handlersRef = useRef({});

  useEffect(() => {
    const hls = hlsRef.current;
    if (!hls) return;

    const syncTracks = () => {
      const tracks = hls.audioTracks || [];
      setAudioTracks(tracks);
      setCurrentTrackId(hls.audioTrack);

      // Automatically default to Tamil audio track if found in the stream
      const tamilIndex = tracks.findIndex(t => {
        const lang = (t.lang || '').toLowerCase();
        const name = (t.name || '').toLowerCase();
        return lang.includes('ta') || lang.includes('tamil') || name.includes('tamil');
      });

      if (tamilIndex !== -1 && hls.audioTrack !== tamilIndex) {
        hls.audioTrack = tamilIndex;
        setCurrentTrackId(tamilIndex);
      }
    };

    const onSwitched = (_event, data) => {
      setCurrentTrackId(data.id);
    };

    handlersRef.current = { syncTracks, onSwitched };

    hls.on(Hls.Events.MANIFEST_PARSED, syncTracks);
    hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, syncTracks);
    hls.on(Hls.Events.AUDIO_TRACK_SWITCHED, onSwitched);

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
    hls.audioTrack = id;
  }, [hlsRef]);

  return { audioTracks, currentTrackId, selectTrack };
}

const trackLabel = (track, idx) => {
  const lang = track.lang || track.language;
  const name = track.name;
  if (name && lang) return `${name} (${lang.toUpperCase()})`;
  if (name) return name;
  if (lang) return lang.toUpperCase();
  return `Audio Track ${idx + 1}`;
};

const Player = ({ videoSources, poster, title }) => {
  const navigate = useNavigate();
  const videoRef = useRef(null);
  const playerContainerRef = useRef(null);
  const hlsRef = useRef(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [isStarting, setIsStarting] = useState(true);
  const [isSeeking, setIsSeeking] = useState(false);

  const [brightness, setBrightness] = useState(1.0); 
  const [volumeLevel, setVolumeLevel] = useState(1);
  const [gestureOverlay, setGestureOverlay] = useState(null);

  const touchStartY = useRef(0);
  const touchStartValue = useRef(0);
  const isDraggingGesture = useRef(false);
  const gestureSide = useRef(null);
  const isControlTouch = useRef(false);

  const [availableQualities, setAvailableQualities] = useState([]);
  const [selectedQuality, setSelectedQuality] = useState('Auto');
  const [bestQualityKey, setBestQualityKey] = useState('720p');

  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [activeSettingsTab, setActiveSettingsTab] = useState('menu');
  const [selectedSpeed, setSelectedSpeed] = useState('1.0x');
  const [objectFitStyle, setObjectFitStyle] = useState('object-contain');
  const [selectedSubtitle, setSelectedSubtitle] = useState('Off');

  const { audioTracks, currentTrackId, selectTrack } = useHlsAudioTracks(hlsRef);
  const [nativeAudioTracks, setNativeAudioTracks] = useState([]);
  const [nativeTrackId, setNativeTrackId] = useState(0);

  const [tapAnimation, setTapAnimation] = useState(null);

  const controlsTimeoutRef = useRef(null);
  const lastTapRef = useRef(0);
  const singleTapTimerRef = useRef(null);

  const startControlsTimer = () => {
    if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
    controlsTimeoutRef.current = setTimeout(() => {
      setShowControls(false);
    }, 2000);
  };

  const updateBrightness = (newVal) => {
    const clampedVal = Math.min(Math.max(newVal, 0.1), 1.0);
    setBrightness(clampedVal);
  };

  const updateVolume = async (newVol) => {
    const clampedVol = Math.min(Math.max(newVol, 0), 1.0);
    setVolumeLevel(clampedVol);

    if (videoRef.current) {
      videoRef.current.volume = clampedVol;
      if (clampedVol === 0) {
        videoRef.current.muted = true;
        setIsMuted(true);
      } else {
        videoRef.current.muted = false;
        setIsMuted(false);
      }
    }

    if (Capacitor.isNativePlatform()) {
      try {
        if (clampedVol === 0) {
          await Mute.mute();
        } else {
          await Mute.unmute();
        }
      } catch (e) {
        console.warn('Native mute plugin error:', e);
      }
    }
  };

  useEffect(() => {
    const qualityPriority = ['1080p', '720p', '480p', '360p', 'videoUrl_1080p', 'videoUrl_720p', 'videoUrl_480p'];
    const found = [];

    if (videoSources && typeof videoSources === 'object') {
      qualityPriority.forEach((q) => {
        if (videoSources[q] && typeof videoSources[q] === 'string' && videoSources[q].trim() !== '') {
          const cleanKey = q.replace('videoUrl_', '');
          if (!found.includes(cleanKey)) found.push(cleanKey);
        }
      });
      
      if (found.length === 0) {
        for (const key in videoSources) {
          if (videoSources[key] && typeof videoSources[key] === 'string' && videoSources[key].trim() !== '') {
            found.push(key.replace('videoUrl_', ''));
            break;
          }
        }
      }
    }

    const finalAvailable = found.length > 0 ? found : ['720p'];
    setAvailableQualities(finalAvailable);
    setBestQualityKey(finalAvailable[0]);
  }, [videoSources]);

  const getStreamUrl = () => {
    if (!videoSources) return DEFAULT_SAMPLE;
    if (typeof videoSources === 'string') {
      return videoSources.trim() !== '' ? videoSources.trim() : DEFAULT_SAMPLE;
    }

    const targetKey = selectedQuality === 'Auto' ? bestQualityKey : selectedQuality;
    const possibleKeys = [targetKey, `videoUrl_${targetKey}`, 'videoUrl_1080p', 'videoUrl_720p', 'videoUrl_480p', 'videoUrl', 'videourl', 'default', '720p', '1080p', '480p'];
    
    for (const key of possibleKeys) {
      if (videoSources[key] && typeof videoSources[key] === 'string' && videoSources[key].trim() !== '') {
        return videoSources[key].trim();
      }
    }

    for (const key in videoSources) {
      if (videoSources[key] && typeof videoSources[key] === 'string' && videoSources[key].trim() !== '') {
        return videoSources[key].trim();
      }
    }

    return DEFAULT_SAMPLE;
  };

  const currentStreamUrl = getStreamUrl();

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !currentStreamUrl) return;

    setIsStarting(true);
    video.muted = false;
    setNativeAudioTracks([]);

    if (currentStreamUrl.includes('.m3u8')) {
      if (Hls.isSupported()) {
        if (hlsRef.current) hlsRef.current.destroy();

        const hls = new Hls({
          enableWorker: true,
          lowLatencyMode: true,
          backBufferLength: 90,
          startPosition: -1,
        });

        hls.loadSource(currentStreamUrl);
        hls.attachMedia(video);
        hlsRef.current = hls;

        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          video.muted = false;
          video.play().catch(() => setIsPlaying(false));
        });
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = currentStreamUrl;
        video.load();
      }
    } else {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
      video.src = currentStreamUrl;
      video.load();
    }

    return () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [currentStreamUrl]);

  const handleLoadedMetadata = () => {
    const video = videoRef.current;
    if (!video) return;

    setDuration(video.duration);
    video.muted = false;
    video.play().catch(() => setIsPlaying(false));

    if (!hlsRef.current && video.audioTracks && video.audioTracks.length > 0) {
      const tracks = [];
      for (let i = 0; i < video.audioTracks.length; i++) {
        const track = video.audioTracks[i];
        tracks.push({
          id: i,
          name: track.label || `Track ${i + 1}`,
          lang: track.language || '',
          enabled: track.enabled
        });
        if (track.enabled) setNativeTrackId(i);
      }
      setNativeAudioTracks(tracks);
    }
  };

  const activeTracksList = hlsRef.current ? audioTracks : nativeAudioTracks;
  const activeTrackIndex = hlsRef.current ? currentTrackId : nativeTrackId;

  const handleSelectActiveTrack = (id) => {
    if (hlsRef.current) {
      selectTrack(id);
    } else {
      const video = videoRef.current;
      if (video && video.audioTracks) {
        for (let i = 0; i < video.audioTracks.length; i++) {
          video.audioTracks[i].enabled = (i === id);
        }
        setNativeTrackId(id);
      }
    }
    setIsSettingsOpen(false);
    setActiveSettingsTab('menu');
  };

  const currentActiveTrackObj = activeTracksList.find(t => t.id === activeTrackIndex) || activeTracksList[0];
  const activeAudioLabel = currentActiveTrackObj ? trackLabel(currentActiveTrackObj, activeTrackIndex) : 'Default Audio';

  const resetToPortrait = async () => {
    if (Capacitor.isNativePlatform()) {
      await StatusBar.show().catch(() => {});
      await ScreenOrientation.lock({ orientation: 'portrait' }).catch(() => {});
      await ScreenOrientation.unlock().catch(() => {});
    } else if (screen.orientation && screen.orientation.unlock) {
      try {
        screen.orientation.unlock();
      } catch (e) {
        console.warn("Orientation unlock error:", e);
      }
    }
  };

  useEffect(() => {
    const handleFullscreenChange = async () => {
      const isCurrentlyFull = !!document.fullscreenElement;
      setIsFullscreen(isCurrentlyFull);

      if (!isCurrentlyFull) {
        await resetToPortrait();
      }
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);

    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      resetToPortrait();
      if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
      if (singleTapTimerRef.current) clearTimeout(singleTapTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (isPlaying && showControls && !isSettingsOpen) {
      startControlsTimer();
    } else if (!isPlaying || isSettingsOpen) {
      if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
    }
  }, [isPlaying, showControls, isSettingsOpen]);

  const handleBackClick = async (e) => {
    e.stopPropagation();
    if (isSettingsOpen) {
      setIsSettingsOpen(false);
      setActiveSettingsTab('menu');
      return;
    }

    if (document.fullscreenElement || isFullscreen) {
      try {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        }
      } catch (err) {
        console.warn("Fullscreen exit error:", err);
      }
      setIsFullscreen(false);
      await resetToPortrait();
    } else {
      navigate(-1);
    }
  };

  const handleTouchStart = (e) => {
    if (isSettingsOpen || isSeeking) return;

    const target = e.target;
    if (target.closest('button') || target.closest('input') || target.closest('.no-gesture')) {
      isControlTouch.current = true;
      return;
    }

    isControlTouch.current = false;
    const touch = e.touches[0];
    const container = playerContainerRef.current;
    if (!container) return;

    const rect = container.getBoundingClientRect();
    const touchX = touch.clientX - rect.left;
    const isLeft = touchX < rect.width / 2;

    gestureSide.current = isLeft ? 'left' : 'right';
    touchStartY.current = touch.clientY;
    touchStartValue.current = isLeft ? brightness : volumeLevel;
    isDraggingGesture.current = false;
  };

  const handleTouchMove = (e) => {
    if (isSettingsOpen || isSeeking || isControlTouch.current || !gestureSide.current) return;

    const touch = e.touches[0];
    const deltaY = touchStartY.current - touch.clientY;

    if (Math.abs(deltaY) > 10) {
      isDraggingGesture.current = true;
      const sensitivity = 0.005;

      if (gestureSide.current === 'left') {
        const newBrightness = touchStartValue.current + deltaY * sensitivity;
        updateBrightness(newBrightness);
        setGestureOverlay({ type: 'brightness', value: Math.round(Math.min(Math.max(newBrightness, 0.1), 1) * 100) });
      } else {
        const newVolume = touchStartValue.current + deltaY * sensitivity;
        updateVolume(newVolume);
        setGestureOverlay({ type: 'volume', value: Math.round(Math.min(Math.max(newVolume, 0), 1) * 100) });
      }
    }
  };

  const handleTouchEnd = () => {
    if (isDraggingGesture.current) {
      setTimeout(() => setGestureOverlay(null), 800);
    }
    gestureSide.current = null;
    isDraggingGesture.current = false;
    isControlTouch.current = false;
  };

  const handleContainerClick = (e) => {
    if (isDraggingGesture.current || isSettingsOpen) return;
    e.stopPropagation();

    const now = Date.now();
    const DOUBLE_TAP_DELAY = 300;
    const timeSinceLastTap = now - lastTapRef.current;

    if (timeSinceLastTap < DOUBLE_TAP_DELAY) {
      if (singleTapTimerRef.current) clearTimeout(singleTapTimerRef.current);

      const container = playerContainerRef.current;
      if (container) {
        const rect = container.getBoundingClientRect();
        const clickX = e.clientX - rect.left;
        const isLeftSide = clickX < rect.width / 2;

        if (isLeftSide) {
          skipTime(null, -5);
          triggerTapFeedback('left');
        } else {
          skipTime(null, 5);
          triggerTapFeedback('right');
        }
      }

      lastTapRef.current = 0;
    } else {
      lastTapRef.current = now;

      singleTapTimerRef.current = setTimeout(() => {
        setShowControls((prev) => {
          const nextState = !prev;
          if (nextState && isPlaying) {
            startControlsTimer();
          }
          return nextState;
        });
      }, DOUBLE_TAP_DELAY);
    }
  };

  const triggerTapFeedback = (side) => {
    setTapAnimation(side);
    setTimeout(() => {
      setTapAnimation(null);
    }, 600);
  };

  const togglePlay = (e) => {
    e?.stopPropagation();
    if (videoRef.current) {
      if (isPlaying) {
        videoRef.current.pause();
      } else {
        if (!isMuted) {
          videoRef.current.muted = false;
        }
        videoRef.current.play().catch((err) => console.error("Playback error:", err));
        startControlsTimer();
      }
    }
  };

  const skipTime = (e, seconds) => {
    e?.stopPropagation();
    if (videoRef.current) {
      videoRef.current.currentTime += seconds;
      if (isPlaying) startControlsTimer();
    }
  };

  const toggleMute = (e) => {
    e?.stopPropagation();
    if (videoRef.current) {
      if (isMuted) {
        updateVolume(volumeLevel > 0 ? volumeLevel : 1.0);
      } else {
        updateVolume(0);
      }
      if (isPlaying) startControlsTimer();
    }
  };

  const toggleFullscreen = async (e) => {
    e?.stopPropagation();
    if (!playerContainerRef.current) return;

    try {
      if (!document.fullscreenElement) {
        await playerContainerRef.current.requestFullscreen();
        setIsFullscreen(true);

        if (Capacitor.isNativePlatform()) {
          await StatusBar.hide().catch(() => {});
          await ScreenOrientation.lock({ orientation: 'landscape' });
        } else if (screen.orientation && screen.orientation.lock) {
          await screen.orientation.lock('landscape').catch(() => {});
        }
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
        await resetToPortrait();
      }
    } catch (err) {
      console.error("Fullscreen/Orientation toggle error:", err);
    }
  };

  const changeSpeed = (speedValue) => {
    const numericSpeed = parseFloat(speedValue.replace('x', ''));
    if (videoRef.current) {
      videoRef.current.playbackRate = numericSpeed;
    }
    setSelectedSpeed(speedValue);
    setIsSettingsOpen(false);
    setActiveSettingsTab('menu');
  };

  const changeQuality = (newQuality) => {
    if (videoRef.current) {
      const savedTime = videoRef.current.currentTime;
      const wasPlaying = isPlaying;

      setSelectedQuality(newQuality);
      setIsSettingsOpen(false);
      setActiveSettingsTab('menu');
      setIsStarting(true);

      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.currentTime = savedTime;
          if (wasPlaying) {
            videoRef.current.play().catch(console.error);
          }
        }
      }, 100);
    }
  };

  const formatTime = (timeInSeconds) => {
    if (isNaN(timeInSeconds) || timeInSeconds < 0) return '00:00';
    const hours = Math.floor(timeInSeconds / 3600);
    const minutes = Math.floor((timeInSeconds % 3600) / 60);
    const seconds = Math.floor(timeInSeconds % 60);

    if (hours > 0) {
      return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    }
    return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  };

  const handleSeekChange = (e) => {
    e.stopPropagation();
    setIsSeeking(true);
    const seekTime = (parseFloat(e.target.value) / 100) * duration;
    setCurrentTime(seekTime);
  };

  const handleSeekCommit = (e) => {
    e.stopPropagation();
    const seekTime = (parseFloat(e.target.value) / 100) * duration;
    if (videoRef.current) {
      videoRef.current.currentTime = seekTime;
    }
    setIsSeeking(false);
    if (isPlaying) startControlsTimer();
  };

  return (
    <div 
      ref={playerContainerRef}
      onClick={handleContainerClick}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      className={`bg-black overflow-hidden shadow-2xl group select-none flex items-center justify-center cursor-pointer transition-all ${
        isFullscreen 
          ? 'fixed inset-0 z-50 h-screen w-screen rounded-none' 
          : 'relative w-full aspect-video rounded-2xl'
      }`}
    >
      <video
        ref={videoRef}
        poster={poster}
        autoPlay
        playsInline
        preload="auto"
        className={`w-full h-full pointer-events-none transition-all ${objectFitStyle}`}
        onTimeUpdate={() => {
          if (!isSeeking && videoRef.current) {
            setCurrentTime(videoRef.current.currentTime);
          }
        }}
        onLoadedMetadata={handleLoadedMetadata}
        onWaiting={() => setIsBuffering(true)}
        onPlaying={() => {
          setIsStarting(false);
          setIsBuffering(false);
          setIsPlaying(true);
          if (videoRef.current && !isMuted) {
            videoRef.current.muted = false;
          }
        }}
        onCanPlay={() => setIsStarting(false)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => setIsPlaying(false)}
      />

      <div 
        className="absolute inset-0 bg-black pointer-events-none z-0 transition-opacity duration-100"
        style={{ opacity: 1 - brightness }}
      />

      {(isStarting || isBuffering) && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/80 backdrop-blur-md z-30 pointer-events-none transition-opacity duration-300">
          <Loader2 className="w-12 h-12 animate-spin text-red-600 mb-3" />
          <p className="text-xs font-bold uppercase tracking-widest text-neutral-300">
            {isStarting ? 'Loading Stream...' : 'Buffering...'}
          </p>
        </div>
      )}

      {gestureOverlay && (
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-black/80 backdrop-blur-md px-6 py-3.5 rounded-2xl border border-neutral-800 flex items-center gap-3 z-30 shadow-2xl animate-in fade-in duration-150">
          {gestureOverlay.type === 'brightness' ? (
            <Sun className="w-6 h-6 text-amber-400" />
          ) : (
            <Volume2 className="w-6 h-6 text-white" />
          )}
          <div className="flex flex-col">
            <span className="text-[10px] uppercase font-black text-neutral-400 tracking-wider">
              {gestureOverlay.type === 'brightness' ? 'Video Brightness' : 'Volume'}
            </span>
            <span className="text-sm font-black font-mono text-white">
              {gestureOverlay.value}%
            </span>
          </div>
        </div>
      )}

      {tapAnimation === 'left' && (
        <div className="absolute left-0 top-0 bottom-0 w-1/2 bg-white/10 backdrop-blur-xs rounded-r-full flex items-center justify-center pointer-events-none z-30 animate-pulse">
          <div className="flex flex-col items-center text-white">
            <RotateCcw className="w-8 h-8 animate-spin" />
            <span className="text-xs font-bold mt-1">-5s</span>
          </div>
        </div>
      )}

      {tapAnimation === 'right' && (
        <div className="absolute right-0 top-0 bottom-0 w-1/2 bg-white/10 backdrop-blur-xs rounded-l-full flex items-center justify-center pointer-events-none z-30 animate-pulse">
          <div className="flex flex-col items-center text-white">
            <RotateCw className="w-8 h-8 animate-spin" />
            <span className="text-xs font-bold mt-1">+5s</span>
          </div>
        </div>
      )}

      <div 
        onTouchStart={(e) => e.stopPropagation()}
        onTouchMove={(e) => e.stopPropagation()}
        className={`absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-black/80 flex flex-col justify-between p-4 ${
          isFullscreen ? 'pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] px-[max(1rem,env(safe-area-inset-right))]' : ''
        } transition-opacity duration-500 z-10 ${
          showControls && !isSettingsOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="flex items-center justify-between">
          <button 
            onClick={handleBackClick}
            className="p-2 bg-neutral-900/60 hover:bg-neutral-800 backdrop-blur-md rounded-full text-white border border-neutral-700/50 active:scale-95 transition-all cursor-pointer z-30"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          
          <h2 className="text-xs font-bold text-white tracking-wide truncate max-w-[200px]">
            {title || 'Flixo Stream Player'}
          </h2>

          <button 
            onClick={(e) => {
              e.stopPropagation();
              setIsSettingsOpen(true);
              setActiveSettingsTab('menu');
            }}
            className="p-2 bg-neutral-900/60 hover:bg-neutral-800 backdrop-blur-md rounded-full text-white border border-neutral-700/50 active:scale-95 transition-all cursor-pointer z-30"
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center justify-center gap-6">
          <button 
            onClick={(e) => skipTime(e, -5)}
            className="p-3 bg-black/50 hover:bg-black/80 backdrop-blur-md rounded-full text-white active:scale-95 transition-all cursor-pointer"
            title="Rewind 5 seconds"
          >
            <RotateCcw className="w-5 h-5" />
          </button>

          <button 
            onClick={togglePlay}
            className="p-4 bg-red-600 hover:bg-red-700 text-white rounded-full shadow-lg shadow-red-950 active:scale-90 transition-transform cursor-pointer"
          >
            {isPlaying ? (
              <Pause className="w-7 h-7 fill-white" />
            ) : (
              <Play className="w-7 h-7 fill-white ml-0.5" />
            )}
          </button>

          <button 
            onClick={(e) => skipTime(e, 5)}
            className="p-3 bg-black/50 hover:bg-black/80 backdrop-blur-md rounded-full text-white active:scale-95 transition-all cursor-pointer"
            title="Forward 5 seconds"
          >
            <RotateCw className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-2 no-gesture">
          <input
            type="range"
            min="0"
            max="100"
            step="0.1"
            value={duration ? (currentTime / duration) * 100 : 0}
            onChange={handleSeekChange}
            onMouseDown={() => setIsSeeking(true)}
            onTouchStart={(e) => {
              e.stopPropagation();
              setIsSeeking(true);
            }}
            onMouseUp={handleSeekCommit}
            onTouchEnd={handleSeekCommit}
            onClick={(e) => e.stopPropagation()}
            className="w-full h-1.5 bg-neutral-700 accent-red-600 rounded-lg cursor-pointer"
          />

          <div className="flex items-center justify-between text-xs text-neutral-300 font-mono">
            <div className="flex items-center gap-2">
              <button onClick={toggleMute} className="hover:text-white transition-colors cursor-pointer">
                {isMuted ? (
                  <VolumeX className="w-4 h-4 text-red-500" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>
              <span>{formatTime(currentTime)} / {formatTime(duration)}</span>
            </div>

            <button onClick={toggleFullscreen} className="hover:text-white transition-colors cursor-pointer">
              {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>

      {isSettingsOpen && (
        <div 
          onClick={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          onTouchMove={(e) => e.stopPropagation()}
          className="absolute inset-0 bg-black/80 backdrop-blur-md z-40 p-4 flex flex-col justify-between text-white animate-in fade-in duration-200"
        >
          <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
            <div className="flex items-center gap-2">
              {activeSettingsTab !== 'menu' && (
                <button 
                  onClick={() => setActiveSettingsTab('menu')}
                  className="p-1 hover:bg-neutral-800 rounded-lg text-neutral-400 hover:text-white cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
              )}
              <span className="text-xs font-bold uppercase tracking-wider text-red-500">
                {activeSettingsTab === 'menu' && 'Playback Settings'}
                {activeSettingsTab === 'quality' && 'Video Quality'}
                {activeSettingsTab === 'speed' && 'Playback Speed'}
                {activeSettingsTab === 'resize' && 'Screen Fit'}
                {activeSettingsTab === 'subtitles' && 'Subtitles'}
                {activeSettingsTab === 'audio' && 'Audio Track'}
              </span>
            </div>
            <button 
              onClick={() => {
                setIsSettingsOpen(false);
                setActiveSettingsTab('menu');
              }}
              className="p-1 text-neutral-400 hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto py-3 space-y-2">
            {activeSettingsTab === 'menu' && (
              <div className="space-y-2">
                <button 
                  onClick={() => setActiveSettingsTab('quality')}
                  className="w-full flex items-center justify-between p-3 bg-neutral-900/80 border border-neutral-800 rounded-xl hover:bg-neutral-800 transition-all text-xs cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <Sliders className="w-4 h-4 text-red-500" />
                    <span>Quality</span>
                  </div>
                  <span className="text-neutral-400 text-[11px] font-mono">
                    {selectedQuality === 'Auto' ? `Auto (${bestQualityKey})` : selectedQuality}
                  </span>
                </button>

                <button 
                  onClick={() => setActiveSettingsTab('speed')}
                  className="w-full flex items-center justify-between p-3 bg-neutral-900/80 border border-neutral-800 rounded-xl hover:bg-neutral-800 transition-all text-xs cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <Gauge className="w-4 h-4 text-red-500" />
                    <span>Speed</span>
                  </div>
                  <span className="text-neutral-400 text-[11px] font-mono">{selectedSpeed}</span>
                </button>

                <button 
                  onClick={() => setActiveSettingsTab('resize')}
                  className="w-full flex items-center justify-between p-3 bg-neutral-900/80 border border-neutral-800 rounded-xl hover:bg-neutral-800 transition-all text-xs cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <Maximize2 className="w-4 h-4 text-red-500" />
                    <span>Resize / Screen Fit</span>
                  </div>
                  <span className="text-neutral-400 text-[11px] capitalize">{objectFitStyle.replace('object-', '')}</span>
                </button>

                <button 
                  onClick={() => setActiveSettingsTab('subtitles')}
                  className="w-full flex items-center justify-between p-3 bg-neutral-900/80 border border-neutral-800 rounded-xl hover:bg-neutral-800 transition-all text-xs cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <MessageSquareText className="w-4 h-4 text-red-500" />
                    <span>Subtitles</span>
                  </div>
                  <span className="text-neutral-400 text-[11px]">{selectedSubtitle}</span>
                </button>

                {/* Dynamically display Audio Track option strictly when more than 1 audio track is available */}
                {activeTracksList.length > 1 && (
                  <button 
                    onClick={() => setActiveSettingsTab('audio')}
                    className="w-full flex items-center justify-between p-3 bg-neutral-900/80 border border-neutral-800 rounded-xl hover:bg-neutral-800 transition-all text-xs cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <AudioLines className="w-4 h-4 text-red-500" />
                      <span>Audio Track</span>
                    </div>
                    <span className="text-neutral-400 text-[11px]">{activeAudioLabel}</span>
                  </button>
                )}
              </div>
            )}

            {activeSettingsTab === 'quality' && (
              <div className="space-y-2">
                <button
                  onClick={() => changeQuality('Auto')}
                  className={`w-full flex items-center justify-between p-3 rounded-xl border text-xs cursor-pointer ${
                    selectedQuality === 'Auto'
                      ? 'bg-red-600/20 border-red-500 text-red-400 font-bold'
                      : 'bg-neutral-900 border-neutral-800 text-neutral-300 hover:bg-neutral-800'
                  }`}
                >
                  <span>Auto (Recommended: {bestQualityKey})</span>
                  {selectedQuality === 'Auto' && <span className="text-red-500 font-bold">✓</span>}
                </button>

                {availableQualities.map((q) => (
                  <button
                    key={q}
                    onClick={() => changeQuality(q)}
                    className={`w-full flex items-center justify-between p-3 rounded-xl border text-xs cursor-pointer ${
                      selectedQuality === q
                        ? 'bg-red-600/20 border-red-500 text-red-400 font-bold'
                        : 'bg-neutral-900 border-neutral-800 text-neutral-300 hover:bg-neutral-800'
                    }`}
                  >
                    <span>{q} {q === '1080p' ? 'Full HD' : q === '720p' ? 'HD' : ''}</span>
                    {selectedQuality === q && <span className="text-red-500 font-bold">✓</span>}
                  </button>
                ))}
              </div>
            )}

            {activeSettingsTab === 'speed' && (
              <div className="space-y-2">
                {['0.5x', '0.75x', '1.0x', '1.25x', '1.5x', '2.0x'].map((s) => (
                  <button
                    key={s}
                    onClick={() => changeSpeed(s)}
                    className={`w-full flex items-center justify-between p-3 rounded-xl border text-xs cursor-pointer ${
                      selectedSpeed === s
                        ? 'bg-red-600/20 border-red-500 text-red-400 font-bold'
                        : 'bg-neutral-900 border-neutral-800 text-neutral-300 hover:bg-neutral-800'
                    }`}
                  >
                    <span>{s} {s === '1.0x' && '(Normal)'}</span>
                    {selectedSpeed === s && <span className="text-red-500 font-bold">✓</span>}
                  </button>
                ))}
              </div>
            )}

            {activeSettingsTab === 'resize' && (
              <div className="space-y-2">
                {[
                  { label: 'Fit to Screen (Original)', value: 'object-contain' },
                  { label: 'Zoom to Fill (Crop)', value: 'object-cover' },
                  { label: 'Stretch to Fit', value: 'object-fill' },
                ].map((r) => (
                  <button
                    key={r.value}
                    onClick={() => {
                      setObjectFitStyle(r.value);
                      setIsSettingsOpen(false);
                      setActiveSettingsTab('menu');
                    }}
                    className={`w-full flex items-center justify-between p-3 rounded-xl border text-xs cursor-pointer ${
                      objectFitStyle === r.value
                        ? 'bg-red-600/20 border-red-500 text-red-400 font-bold'
                        : 'bg-neutral-900 border-neutral-800 text-neutral-300 hover:bg-neutral-800'
                    }`}
                  >
                    <span>{r.label}</span>
                    {objectFitStyle === r.value && <span className="text-red-500 font-bold">✓</span>}
                  </button>
                ))}
              </div>
            )}

            {activeSettingsTab === 'subtitles' && (
              <div className="space-y-2">
                {['Off', 'English', 'Spanish', 'French', 'Tamil', 'Hindi'].map((sub) => (
                  <button
                    key={sub}
                    onClick={() => {
                      setSelectedSubtitle(sub);
                      setIsSettingsOpen(false);
                      setActiveSettingsTab('menu');
                    }}
                    className={`w-full flex items-center justify-between p-3 rounded-xl border text-xs cursor-pointer ${
                      selectedSubtitle === sub
                        ? 'bg-red-600/20 border-red-500 text-red-400 font-bold'
                        : 'bg-neutral-900 border-neutral-800 text-neutral-300 hover:bg-neutral-800'
                    }`}
                  >
                    <span>{sub}</span>
                    {selectedSubtitle === sub && <span className="text-red-500 font-bold">✓</span>}
                  </button>
                ))}
              </div>
            )}

            {activeSettingsTab === 'audio' && (
              <div className="space-y-2">
                {activeTracksList.map((track, idx) => {
                  const trackId = track.id !== undefined ? track.id : idx;
                  const isActive = trackId === activeTrackIndex;
                  return (
                    <button
                      key={trackId}
                      onClick={() => handleSelectActiveTrack(trackId)}
                      className={`w-full flex items-center justify-between p-3 rounded-xl border text-xs cursor-pointer ${
                        isActive
                          ? 'bg-red-600/20 border-red-500 text-red-400 font-bold'
                          : 'bg-neutral-900 border-neutral-800 text-neutral-300 hover:bg-neutral-800'
                      }`}
                    >
                      <span>{trackLabel(track, idx)}</span>
                      {isActive && <span className="text-red-500 font-bold">✓</span>}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default Player;