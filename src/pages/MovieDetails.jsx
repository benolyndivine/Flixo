import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../firebase/firebase';
import { useDownloads } from '../context/DownloadContext';
import {
  ArrowLeft,
  Play,
  Plus,
  Check,
  Share2,
  Star,
  Download,
  Flame,
  ChevronDown,
} from 'lucide-react';

const MovieDetails = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { startDownload, downloads = [] } = useDownloads() || {};

  const [movie, setMovie] = useState(null);
  const [loading, setLoading] = useState(true);
  const [inWatchlist, setInWatchlist] = useState(false);
  const [posterLoaded, setPosterLoaded] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const currentDownload = downloads.find((d) => d.id === id);

  useEffect(() => {
    const fetchMovie = async () => {
      try {
        setLoading(true);
        let docRef = doc(db, 'movies', id);
        let docSnap = await getDoc(docRef);

        if (!docSnap.exists()) {
          docRef = doc(db, 'adult_videos', id);
          docSnap = await getDoc(docRef);
        }

        if (docSnap.exists()) {
          setMovie({ id: docSnap.id, ...docSnap.data() });
        }
      } catch (error) {
        console.error('Error fetching movie details:', error);
      } finally {
        setLoading(false);
      }
    };

    setPosterLoaded(false);
    setExpanded(false);
    fetchMovie();
  }, [id]);

  const handleShare = () => {
    if (navigator.share) {
      navigator
        .share({
          title: movie?.title || 'Flixo Movie',
          url: window.location.href,
        })
        .catch(console.error);
    } else {
      navigator.clipboard.writeText(window.location.href);
      alert('Link copied to clipboard!');
    }
  };

  const posterSrc = movie?.poster || movie?.img;
  const isAdult = movie?.collection === 'adult_videos';
  const description =
    movie?.description ||
    'Enjoy uninterrupted streaming in high definition exclusively on Flixo.';
  const isLongDescription = description.length > 140;

  // ---- Loading skeleton (shimmer, matches final layout) ----
  if (loading) {
    return (
      <div className="min-h-screen bg-black pb-24">
        <div className="relative w-full aspect-[4/5] max-h-[480px] bg-neutral-900 overflow-hidden">
          <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.6s_infinite] bg-gradient-to-r from-transparent via-white/5 to-transparent" />
        </div>
        <div className="px-4 py-5 space-y-4">
          <div className="h-3 w-16 bg-neutral-800 rounded-full animate-pulse" />
          <div className="h-7 w-3/4 bg-neutral-800 rounded-lg animate-pulse" />
          <div className="h-3 w-1/2 bg-neutral-800 rounded-full animate-pulse" />
          <div className="h-12 w-full bg-neutral-800 rounded-2xl animate-pulse mt-2" />
          <div className="h-16 w-full bg-neutral-800 rounded-2xl animate-pulse" />
          <div className="space-y-2 pt-2">
            <div className="h-3 w-full bg-neutral-800 rounded-full animate-pulse" />
            <div className="h-3 w-5/6 bg-neutral-800 rounded-full animate-pulse" />
            <div className="h-3 w-2/3 bg-neutral-800 rounded-full animate-pulse" />
          </div>
        </div>
        <style>{`
          @keyframes shimmer { 100% { transform: translateX(100%); } }
        `}</style>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-black text-white pb-28">
      {/* ================= Cinematic Backdrop ================= */}
      <div className="relative w-full aspect-[4/5] max-h-[480px] overflow-hidden bg-neutral-950">
        {/* Blurred ambient backdrop, keyed off the poster */}
        {posterSrc && (
          <img
            src={posterSrc}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover scale-125 blur-3xl opacity-50 saturate-150"
          />
        )}

        {/* Crisp poster on top */}
        <img
          src={posterSrc}
          alt={movie?.title}
          onLoad={() => setPosterLoaded(true)}
          className={`relative w-full h-full object-cover transition-all duration-700 ease-out ${
            posterLoaded ? 'opacity-100 scale-100' : 'opacity-0 scale-105'
          }`}
        />

        {/* Film-grain vignette */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_35%,rgba(0,0,0,0.55)_100%)] pointer-events-none" />
        {/* Scrim for legibility */}
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/50 to-black/10" />
        <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/70 to-transparent" />

        {/* Top bar */}
        <div className="absolute top-0 inset-x-0 flex items-center justify-between px-4 pt-[max(1rem,env(safe-area-inset-top))] z-10">
          <button
            onClick={() => navigate(-1)}
            className="p-2.5 bg-black/50 backdrop-blur-md rounded-full text-white border border-white/10 active:scale-90 transition-all cursor-pointer"
            aria-label="Go back"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <button
            onClick={handleShare}
            className="p-2.5 bg-black/50 backdrop-blur-md rounded-full text-white border border-white/10 active:scale-90 transition-all cursor-pointer"
            aria-label="Share"
          >
            <Share2 className="w-4.5 h-4.5" />
          </button>
        </div>

        {/* Floating content over backdrop */}
        <div className="absolute bottom-0 left-0 right-0 px-4 pb-5 space-y-2.5">
          <div className="flex items-center gap-1.5 flex-wrap">
            {movie?.category && (
              <span className="bg-red-600 text-white text-[10px] font-black uppercase px-2.5 py-1 rounded-md tracking-wider shadow-lg shadow-red-950/50">
                {movie.category}
              </span>
            )}
            {isAdult && (
              <span className="flex items-center gap-1 bg-black/60 backdrop-blur-md border border-red-600/40 text-red-500 text-[10px] font-black px-2.5 py-1 rounded-md tracking-wider">
                <Flame className="w-3 h-3" /> 18+
              </span>
            )}
          </div>

          <h1 className="text-[28px] leading-[1.1] font-black uppercase tracking-tight text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.8)]">
            {movie?.title || 'Movie Title'}
          </h1>

          <div className="flex items-center gap-2.5 text-xs text-neutral-200 font-semibold flex-wrap">
            {movie?.rating && (
              <span className="flex items-center gap-1 text-amber-400 font-bold bg-amber-500/10 backdrop-blur-sm px-2 py-0.5 rounded-md border border-amber-500/25">
                <Star className="w-3.5 h-3.5 fill-amber-400" />
                {movie.rating}
              </span>
            )}
            {movie?.year && <span className="text-neutral-300">{movie.year}</span>}
            {movie?.star && (
              <>
                <span className="w-1 h-1 rounded-full bg-neutral-500" />
                <span className="text-neutral-300 truncate max-w-[140px]">{movie.star}</span>
              </>
            )}
            <span className="bg-white/10 backdrop-blur-sm px-1.5 py-0.5 rounded text-[10px] border border-white/15 font-bold tracking-wide">
              HD
            </span>
          </div>
        </div>
      </div>

      {/* ================= Body ================= */}
      <div className="px-4 -mt-1 relative z-10 space-y-6">
        {/* Play CTA */}
        <button
          onClick={() => navigate(`/watch/${movie?.id}`)}
          className="group relative w-full overflow-hidden bg-gradient-to-r from-red-600 to-red-700 hover:from-red-500 hover:to-red-600 text-white font-black py-3.5 rounded-2xl flex items-center justify-center gap-2 shadow-[0_8px_24px_-6px_rgba(220,38,38,0.6)] active:scale-[0.98] transition-all cursor-pointer mt-3"
        >
          <span className="absolute inset-0 -translate-x-full group-active:translate-x-full transition-transform duration-500 bg-white/10 skew-x-12" />
          <Play className="w-5 h-5 fill-white relative" />
          <span className="relative tracking-wide">Play Movie</span>
        </button>

        {/* Action row */}
        <div className="grid grid-cols-3 gap-2 bg-neutral-900/60 backdrop-blur-sm border border-neutral-800/80 rounded-2xl p-1.5">
          <button
            onClick={() => setInWatchlist(!inWatchlist)}
            className={`flex flex-col items-center justify-center gap-1.5 py-3 rounded-xl active:scale-95 transition-all cursor-pointer ${
              inWatchlist ? 'bg-red-600/15 text-red-500' : 'text-neutral-300 hover:bg-white/5 hover:text-white'
            }`}
          >
            {inWatchlist ? <Check className="w-5 h-5" /> : <Plus className="w-5 h-5" />}
            <span className="text-[11px] font-semibold">{inWatchlist ? 'Added' : 'Watchlist'}</span>
          </button>

          <button
            onClick={() => startDownload(movie)}
            className={`flex flex-col items-center justify-center gap-1.5 py-3 rounded-xl active:scale-95 transition-all cursor-pointer ${
              currentDownload ? 'bg-red-600/15 text-red-500' : 'text-neutral-300 hover:bg-white/5 hover:text-white'
            }`}
          >
            <Download className="w-5 h-5" />
            <span className="text-[11px] font-semibold">
              {currentDownload
                ? currentDownload.status === 'completed'
                  ? 'Downloaded'
                  : `${currentDownload.progress}%`
                : 'Download'}
            </span>
          </button>

          <button
            onClick={handleShare}
            className="flex flex-col items-center justify-center gap-1.5 py-3 rounded-xl text-neutral-300 hover:bg-white/5 hover:text-white active:scale-95 transition-all cursor-pointer"
          >
            <Share2 className="w-5 h-5" />
            <span className="text-[11px] font-semibold">Share</span>
          </button>
        </div>

        {/* Download progress bar */}
        {currentDownload && currentDownload.status !== 'completed' && (
          <div className="-mt-3">
            <div className="h-1 w-full bg-neutral-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-red-600 to-red-400 transition-all duration-300"
                style={{ width: `${currentDownload.progress || 0}%` }}
              />
            </div>
          </div>
        )}

        {/* Overview */}
        <div className="space-y-2">
          <h2 className="text-xs font-black uppercase tracking-wider text-neutral-400 flex items-center gap-2">
            <span className="w-1 h-3.5 bg-red-600 rounded-full inline-block" />
            Overview
          </h2>
          <p
            className={`text-[13px] text-neutral-300 leading-relaxed ${
              !expanded && isLongDescription ? 'line-clamp-3' : ''
            }`}
          >
            {description}
          </p>
          {isLongDescription && (
            <button
              onClick={() => setExpanded((v) => !v)}
              className="flex items-center gap-1 text-[11px] font-bold text-red-500 cursor-pointer active:scale-95 transition-all"
            >
              {expanded ? 'Show less' : 'Read more'}
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${expanded ? 'rotate-180' : ''}`} />
            </button>
          )}
        </div>

        {/* Details grid — only renders fields that actually exist */}
        {(movie?.star || movie?.category || movie?.year || movie?.language) && (
          <div className="space-y-2">
            <h2 className="text-xs font-black uppercase tracking-wider text-neutral-400 flex items-center gap-2">
              <span className="w-1 h-3.5 bg-red-600 rounded-full inline-block" />
              Details
            </h2>
            <div className="grid grid-cols-2 gap-2.5">
              {movie?.star && (
                <div className="bg-neutral-900/60 border border-neutral-800/80 rounded-xl px-3 py-2.5">
                  <p className="text-[10px] text-neutral-500 font-semibold uppercase tracking-wide">Starring</p>
                  <p className="text-xs text-white font-semibold mt-0.5 truncate">{movie.star}</p>
                </div>
              )}
              {movie?.category && (
                <div className="bg-neutral-900/60 border border-neutral-800/80 rounded-xl px-3 py-2.5">
                  <p className="text-[10px] text-neutral-500 font-semibold uppercase tracking-wide">Genre</p>
                  <p className="text-xs text-white font-semibold mt-0.5 truncate">{movie.category}</p>
                </div>
              )}
              {movie?.year && (
                <div className="bg-neutral-900/60 border border-neutral-800/80 rounded-xl px-3 py-2.5">
                  <p className="text-[10px] text-neutral-500 font-semibold uppercase tracking-wide">Released</p>
                  <p className="text-xs text-white font-semibold mt-0.5">{movie.year}</p>
                </div>
              )}
              {movie?.language && (
                <div className="bg-neutral-900/60 border border-neutral-800/80 rounded-xl px-3 py-2.5">
                  <p className="text-[10px] text-neutral-500 font-semibold uppercase tracking-wide">Language</p>
                  <p className="text-xs text-white font-semibold mt-0.5 truncate">{movie.language}</p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default MovieDetails;