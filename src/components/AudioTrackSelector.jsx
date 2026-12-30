import React, { useState } from 'react';
import { AudioLines, Check, X } from 'lucide-react';

const trackLabel = (track, idx) => {
  const lang = track.lang || track.language;
  const name = track.name;
  if (name && lang) return `${name} (${lang.toUpperCase()})`;
  if (name) return name;
  if (lang) return lang.toUpperCase();
  return `Audio Track ${idx + 1}`;
};

/**
 * @param {Array} audioTracks - hls.js audio track objects (id, name, lang, groupId...)
 * @param {number} currentTrackId - hls.js's currently active audioTrack id
 * @param {(id:number)=>void} onSelect - called with the chosen track's id
 */
const AudioTrackSelector = ({ audioTracks, currentTrackId, onSelect }) => {
  const [open, setOpen] = useState(false);

  // Same behavior as VLC: don't show a picker when there's only one (or zero)
  // audio track actually present in the source — nothing to choose between.
  if (!audioTracks || audioTracks.length <= 1) return null;

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="p-2.5 rounded-full bg-black/50 hover:bg-black/70 backdrop-blur-md border border-white/15 text-white active:scale-95 transition-all cursor-pointer"
        title="Audio Track"
      >
        <AudioLines className="w-4 h-4" />
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[70] flex items-end sm:items-center sm:justify-center bg-black/70 backdrop-blur-sm"
          onClick={() => setOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-xs bg-neutral-900 border border-neutral-800 rounded-t-3xl sm:rounded-2xl p-4 space-y-1 shadow-2xl"
          >
            <div className="flex items-center justify-between pb-2 border-b border-neutral-800 mb-1">
              <h3 className="text-xs font-black uppercase tracking-wider text-neutral-300 flex items-center gap-1.5">
                <AudioLines className="w-3.5 h-3.5 text-red-500" />
                Audio Track
              </h3>
              <button onClick={() => setOpen(false)} className="text-neutral-500 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            {audioTracks.map((track, idx) => {
              const isActive = track.id === currentTrackId;
              return (
                <button
                  key={track.id ?? idx}
                  onClick={() => {
                    onSelect(track.id);
                    setOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-red-600/15 text-red-400 border border-red-600/30'
                      : 'text-neutral-300 hover:bg-neutral-800 border border-transparent'
                  }`}
                >
                  <span>{trackLabel(track, idx)}</span>
                  {isActive && <Check className="w-4 h-4" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
};

export default AudioTrackSelector;