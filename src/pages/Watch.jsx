import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { 
  doc, getDoc, collection, getDocs, setDoc, deleteDoc, updateDoc, increment, addDoc 
} from 'firebase/firestore';
import { db } from '../firebase/firebase';
import { useAuth } from '../context/AuthContext';
import { useDownloads } from '../context/DownloadContext';
import Player from '../components/Player';
import { 
  ThumbsUp, MessageSquare, Download, Share2, Bookmark, 
  Eye, Calendar, Star, Loader2, Play, ChevronDown, ChevronUp, Send, User, Tv 
} from 'lucide-react';

const formatViews = (views) => {
  if (!views && views !== 0) return '0';
  if (typeof views === 'string' && /[kKmMbB]/.test(views)) return views;
  
  const num = Number(views);
  if (isNaN(num)) return '0';

  if (num >= 1_000_000_000) return (num / 1_000_000_000).toFixed(1).replace(/\.0$/, '') + 'B';
  if (num >= 1_000_000) return (num / 1_000_000).toFixed(1).replace(/\.0$/, '') + 'M';
  if (num >= 1_000) return (num / 1_000).toFixed(1).replace(/\.0$/, '') + 'k';
  return num.toString();
};

const Watch = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { startDownload, downloads = [] } = useDownloads() || {};

  const downloadedItem = downloads.find((d) => d.id === id && d.status === 'completed');
  const currentDownload = downloads.find((d) => d.id === id);

  const [movie, setMovie] = useState(() => {
    if (downloadedItem) {
      return {
        id: downloadedItem.id,
        title: downloadedItem.title,
        poster: downloadedItem.poster,
        videoUrl: downloadedItem.offlineUrl,
      };
    }
    return null;
  });

  const [loading, setLoading] = useState(!downloadedItem);
  const [suggestedVideos, setSuggestedVideos] = useState([]);
  const [showFullDescription, setShowFullDescription] = useState(false);

  // Interaction states
  const [isLiked, setIsLiked] = useState(false);
  const [likeCount, setLikeCount] = useState(0);
  const [isSaved, setIsSaved] = useState(false);
  const [viewCount, setViewCount] = useState(0);

  // Comments System States
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState([]);
  const [newComment, setNewComment] = useState('');
  const [isPostingComment, setIsPostingComment] = useState(false);


  useEffect(() => {
    if (downloadedItem || !navigator.onLine) {
      setLoading(false);
      return;
    }

    const fetchMediaAndIncrementViews = async () => {
      try {
        setLoading(true);

        let docRef = null;
        let docSnap = null;
        let currentCollection = 'movies';

        // 1. Try direct lookup in 'movies'
        docRef = doc(db, 'movies', id);
        docSnap = await getDoc(docRef);

        // 2. If not found in 'movies', try 'adult_videos'
        if (!docSnap.exists()) {
          docRef = doc(db, 'adult_videos', id);
          docSnap = await getDoc(docRef);
          if (docSnap.exists()) {
            currentCollection = 'adult_videos';
          } else {
            // 3. Fallback: Scan collections to find matching ID
            const moviesSnap = await getDocs(collection(db, 'movies'));
            const foundMovie = moviesSnap.docs.find((d) => d.id === id);
            if (foundMovie) {
              docSnap = foundMovie;
              docRef = doc(db, 'movies', id);
              currentCollection = 'movies';
            } else {
              const adultSnap = await getDocs(collection(db, 'adult_videos'));
              const foundAdult = adultSnap.docs.find((d) => d.id === id);
              if (foundAdult) {
                docSnap = foundAdult;
                docRef = doc(db, 'adult_videos', id);
                currentCollection = 'adult_videos';
              }
            }
          }
        }

        if (docSnap && docSnap.exists()) {
          const data = docSnap.data();
          const itemData = { id: docSnap.id, ...data, collection: currentCollection };
          
          const initialViews = Number(data.viewsCount || data.views) || 0;
          const updatedViews = initialViews + 1;
          
          setMovie({ ...itemData, viewsCount: updatedViews });
          setViewCount(updatedViews);
          setLikeCount(data.likes || 0);

          try {
            await updateDoc(docRef, {
              viewsCount: increment(1)
            });
          } catch (e) {
            console.warn('View count increment fallback update:', e);
          }

          if (user) {
            const likedRef = doc(db, 'users', user.uid, 'liked_videos', id);
            const likedSnap = await getDoc(likedRef);
            if (likedSnap.exists()) setIsLiked(true);

            const savedRef = doc(db, 'users', user.uid, 'saved_videos', id);
            const savedSnap = await getDoc(savedRef);
            if (savedSnap.exists()) setIsSaved(true);
          }
        }

        // Fetch Comments
        const commentsRef = collection(db, currentCollection, id, 'comments');
        const commentsSnap = await getDocs(commentsRef);
        const fetchedComments = commentsSnap.docs.map((d) => ({
          id: d.id,
          ...d.data()
        })).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        setComments(fetchedComments);

        // Fetch Suggested Videos from the active collection
        const suggestionsSnapshot = await getDocs(collection(db, currentCollection));
        const suggestions = suggestionsSnapshot.docs
          .map((d) => ({ id: d.id, ...d.data(), collection: currentCollection }))
          .filter((item) => item.id !== id);

        setSuggestedVideos(suggestions);
      } catch (error) {
        console.warn('Error fetching stream data:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchMediaAndIncrementViews();
  }, [id, user, downloadedItem]);

  const handleLikeToggle = async () => {
    if (!user) {
      alert('Please log in to like videos.');
      return;
    }
    if (!navigator.onLine) {
      alert('Liking videos requires an active internet connection.');
      return;
    }

    const likedRef = doc(db, 'users', user.uid, 'liked_videos', id);
    const videoRef = doc(db, movie?.collection || 'movies', id);

    try {
      if (isLiked) {
        setIsLiked(false);
        setLikeCount((prev) => Math.max(0, prev - 1));
        await deleteDoc(likedRef);
        await updateDoc(videoRef, { likes: increment(-1) });
      } else {
        setIsLiked(true);
        setLikeCount((prev) => prev + 1);
        await setDoc(likedRef, { videoId: id, likedAt: new Date().toISOString() });
        await updateDoc(videoRef, { likes: increment(1) });
      }
    } catch (error) {
      console.error('Error updating like state:', error);
      setIsLiked(!isLiked);
      setLikeCount((prev) => (isLiked ? prev + 1 : prev - 1));
    }
  };

  const handleSaveToggle = async () => {
    if (!user) {
      alert('Please log in to save videos.');
      return;
    }
    if (!navigator.onLine) {
      alert('Saving videos requires an active internet connection.');
      return;
    }

    const savedRef = doc(db, 'users', user.uid, 'saved_videos', id);
    try {
      if (isSaved) {
        await deleteDoc(savedRef);
        setIsSaved(false);
      } else {
        await setDoc(savedRef, {
          title: movie?.title || 'Untitled',
          poster: movie?.poster || movie?.img || '',
          category: movie?.category || movie?.catagory || '',
          star: movie?.star || '',
          views: movie?.views || '1K',
          duration: movie?.duration || '10:00',
          collection: movie?.collection || 'movies',
          savedAt: new Date().toISOString()
        });
        setIsSaved(true);
      }
    } catch (error) {
      console.error('Error saving video:', error);
    }
  };

  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!newComment.trim()) return;

    if (!user) {
      alert('Please log in to post comments.');
      return;
    }
    if (!navigator.onLine) {
      alert('Posting comments requires an active internet connection.');
      return;
    }

    try {
      setIsPostingComment(true);
      const commentData = {
        userId: user.uid,
        userName: user.displayName || user.email?.split('@')[0] || 'Anonymous User',
        userPhoto: user.photoURL || '',
        text: newComment.trim(),
        createdAt: new Date().toISOString()
      };

      const targetCollection = movie?.collection || 'movies';
      const commentsRef = collection(db, targetCollection, id, 'comments');
      const docAdded = await addDoc(commentsRef, commentData);

      setComments((prev) => [{ id: docAdded.id, ...commentData }, ...prev]);
      setNewComment('');
    } catch (error) {
      console.error('Error posting comment:', error);
      alert('Failed to post comment. Please try again.');
    } finally {
      setIsPostingComment(false);
    }
  };

  const handleShare = () => {
    if (navigator.share) {
      navigator.share({
        title: movie?.title || 'Flixo Video',
        url: window.location.href,
      }).catch(console.error);
    } else {
      navigator.clipboard.writeText(window.location.href);
      alert('Link copied to clipboard!');
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-black text-neutral-400 gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-red-600" />
        <span className="text-xs font-semibold tracking-wider">Loading Stream...</span>
      </div>
    );
  }

  const sourcesMap = downloadedItem?.offlineUrl
    ? {
        default: downloadedItem.offlineUrl,
        '1080p': downloadedItem.offlineUrl,
        '720p': downloadedItem.offlineUrl,
      }
    : {
        '1080p': movie?.videoUrl_1080p || movie?.videourl_1080p,
        '720p': movie?.videoUrl_720p || movie?.videourl_720p,
        '480p': movie?.videoUrl_480p || movie?.videourl_480p,
        '360p': movie?.videoUrl_360p || movie?.videourl_360p,
        default: movie?.videoUrl || movie?.videourl || movie?.url || movie?.videoURL,
      };

  return (
    <div className="min-h-screen bg-black text-white pb-[max(2rem,env(safe-area-inset-bottom))]">
      <div className="sticky top-0 z-30 w-full bg-black pt-[env(safe-area-inset-top)]">
        <div className="w-full aspect-video bg-neutral-950 relative">
          <Player 
            videoSources={sourcesMap} 
            poster={movie?.poster || movie?.img || downloadedItem?.poster} 
            title={movie?.title || downloadedItem?.title}
          />
        </div>
      </div>

      <div className="px-4 py-4 space-y-4">
        {/* Title and Dynamic View Counter */}
        <div className="space-y-1.5">
          <h1 className="text-base font-black tracking-wide text-white leading-tight uppercase">
            {movie?.title || downloadedItem?.title || 'Untitled Stream'}
          </h1>

          <div className="flex items-center gap-2.5 text-[11px] text-neutral-400 font-medium">
            <span className="flex items-center gap-1 text-red-500 font-bold">
              <Eye className="w-3.5 h-3.5" />
              {formatViews(viewCount || movie?.views)} views
            </span>
            <span>•</span>
            <span className="flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5" />
              {movie?.timeAgo || 'Recently'}
            </span>
            {movie?.rating && (
              <>
                <span>•</span>
                <span className="flex items-center gap-1 text-amber-400 font-bold bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/20">
                  <Star className="w-3 h-3 fill-amber-400" />
                  {movie.rating}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Action Controls Toolbar */}
        <div className="flex items-center justify-around py-2.5 border-y border-neutral-800/80 text-neutral-300 relative">
          <button 
            onClick={handleLikeToggle}
            className={`flex flex-col items-center gap-1 active:scale-90 transition-all cursor-pointer ${
              isLiked ? 'text-red-500 font-bold' : 'hover:text-white'
            }`}
          >
            <ThumbsUp className={`w-5 h-5 ${isLiked ? 'fill-red-500' : ''}`} />
            <span className="text-[10px]">{likeCount}</span>
          </button>

          <button 
            onClick={() => setShowComments(!showComments)}
            className={`flex flex-col items-center gap-1 active:scale-90 transition-all cursor-pointer ${
              showComments ? 'text-red-500 font-bold' : 'hover:text-white'
            }`}
          >
            <MessageSquare className={`w-5 h-5 ${showComments ? 'fill-red-500/20' : ''}`} />
            <span className="text-[10px]">{comments.length} Comments</span>
          </button>


          <button 
            onClick={() => {
              if (!movie) return;
              startDownload({
                ...movie,
                videoUrl: movie.videoUrl || movie.videoUrl_720p || movie.videoUrl_1080p || movie.videoUrl_480p || movie.videourl || movie.url
              });
            }}
            className={`flex flex-col items-center gap-1 active:scale-90 transition-all cursor-pointer ${
              currentDownload ? 'text-red-500 font-bold' : 'hover:text-white'
            }`}
          >
            <Download className="w-5 h-5" />
            <span className="text-[10px]">
              {currentDownload 
                ? currentDownload.status === 'completed' 
                  ? 'Downloaded' 
                  : `${currentDownload.progress}%` 
                : 'Download'}
            </span>
          </button>

          <button 
            onClick={handleShare}
            className="flex flex-col items-center gap-1 hover:text-white active:scale-90 transition-all cursor-pointer"
          >
            <Share2 className="w-5 h-5" />
            <span className="text-[10px]">Share</span>
          </button>

          <button 
            onClick={handleSaveToggle}
            className={`flex flex-col items-center gap-1 active:scale-90 transition-all cursor-pointer ${
              isSaved ? 'text-red-500 font-bold' : 'hover:text-white'
            }`}
          >
            <Bookmark className={`w-5 h-5 ${isSaved ? 'fill-red-500' : ''}`} />
            <span className="text-[10px]">{isSaved ? 'Saved' : 'Save'}</span>
          </button>
        </div>

        {/* Description Box */}
        <div className="bg-neutral-900/60 border border-neutral-800 rounded-2xl p-3.5 space-y-2 backdrop-blur-md">
          <div 
            onClick={() => setShowFullDescription(!showFullDescription)}
            className="flex items-center justify-between cursor-pointer"
          >
            <span className="text-xs font-bold uppercase tracking-wider text-neutral-300">
              Description & Details
            </span>
            {showFullDescription ? (
              <ChevronUp className="w-4 h-4 text-neutral-400" />
            ) : (
              <ChevronDown className="w-4 h-4 text-neutral-400" />
            )}
          </div>

          <p className={`text-xs text-neutral-300 leading-relaxed ${
            showFullDescription ? '' : 'line-clamp-2'
          }`}>
            {movie?.description || 'Enjoy uninterrupted playback exclusively on Flixo.'}
          </p>

          {movie?.channel && (
            <p className="text-[11px] text-sky-400 font-semibold pt-1 flex items-center gap-1.5">
              <Tv className="w-3.5 h-3.5 text-sky-400" />
              <span>Studio / Channel:</span>
              <span 
                onClick={() => {
                  if (movie.channelId) {
                    navigate(`/channel/${movie.channelId}`);
                  }
                }}
                className={`text-white ${movie.channelId ? 'underline cursor-pointer hover:text-sky-300' : ''}`}
              >
                {movie.channel}
              </span>
            </p>
          )}

          {movie?.star && (
            <p className="text-[11px] text-red-400 font-semibold pt-1">
              Starring: <span className="text-white">{movie.star}</span>
            </p>
          )}
        </div>

        {/* Comments Section */}
        {showComments && (
          <div className="bg-neutral-900/80 border border-neutral-800/90 rounded-2xl p-4 space-y-4 backdrop-blur-xl animate-in fade-in slide-in-from-top-2 duration-300">
            <div className="flex items-center justify-between border-b border-neutral-800/80 pb-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-200 flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-red-500" />
                Comments ({comments.length})
              </h3>
            </div>

            <form onSubmit={handleAddComment} className="flex gap-2 items-center">
              <div className="w-8 h-8 rounded-full bg-neutral-800 border border-neutral-700 flex items-center justify-center shrink-0 overflow-hidden">
                {user?.photoURL ? (
                  <img src={user.photoURL} alt="User" className="w-full h-full object-cover" />
                ) : (
                  <User className="w-4 h-4 text-neutral-400" />
                )}
              </div>

              <input
                type="text"
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                placeholder={user ? "Add a public comment..." : "Log in to join conversation..."}
                disabled={!user || isPostingComment}
                className="flex-1 bg-neutral-950 border border-neutral-800 rounded-xl px-3.5 py-2 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-red-600 transition-colors disabled:opacity-50"
              />

              <button
                type="submit"
                disabled={!newComment.trim() || isPostingComment || !user}
                className="p-2 bg-gradient-to-r from-red-600 to-red-700 text-white rounded-xl disabled:opacity-40 active:scale-95 transition-all cursor-pointer shrink-0"
              >
                {isPostingComment ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
              </button>
            </form>

            <div className="space-y-3 pt-1 max-h-72 overflow-y-auto no-scrollbar">
              {comments.length === 0 ? (
                <p className="text-center py-6 text-xs text-neutral-500 font-semibold">
                  No comments yet. Be the first to share your thoughts!
                </p>
              ) : (
                comments.map((comment) => (
                  <div key={comment.id} className="flex gap-2.5 text-xs border-b border-neutral-800/40 pb-2.5 last:border-0">
                    <div className="w-7 h-7 rounded-full bg-neutral-800 border border-neutral-700 flex items-center justify-center shrink-0 overflow-hidden mt-0.5">
                      {comment.userPhoto ? (
                        <img src={comment.userPhoto} alt={comment.userName} className="w-full h-full object-cover" />
                      ) : (
                        <User className="w-3.5 h-3.5 text-neutral-400" />
                      )}
                    </div>

                    <div className="flex-1 space-y-0.5 min-w-0">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-neutral-300 text-[11px] truncate">
                          {comment.userName}
                        </span>
                        <span className="text-[9px] text-neutral-500 font-mono">
                          {comment.createdAt ? new Date(comment.createdAt).toLocaleDateString() : 'Just now'}
                        </span>
                      </div>
                      <p className="text-neutral-200 text-xs leading-snug break-words">
                        {comment.text}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* Suggested Videos Section */}
        <div className="space-y-3 pt-1">
          <h2 className="text-sm font-black text-white uppercase tracking-wider">
            Suggested Videos
          </h2>

          {!navigator.onLine ? (
            <p className="text-xs text-neutral-500">Suggested videos are unavailable while offline.</p>
          ) : suggestedVideos.length === 0 ? (
            <p className="text-xs text-neutral-500">No other suggested videos found.</p>
          ) : (
            <div className="space-y-3">
              {suggestedVideos.map((item) => (
                <div
                  key={item.id}
                  onClick={() => navigate(`/watch/${item.id}`)}
                  className="flex gap-3 bg-neutral-900/40 border border-neutral-800/80 p-2 rounded-2xl cursor-pointer group hover:border-red-600/50 transition-all active:scale-95"
                >
                  <div className="relative aspect-[16/10] w-28 shrink-0 rounded-xl overflow-hidden bg-neutral-950">
                    <img
                      src={item.poster || item.img}
                      alt={item.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-black/30 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                      <Play className="w-4 h-4 fill-white text-white" />
                    </div>
                  </div>

                  <div className="flex flex-col justify-between py-0.5 flex-1 min-w-0">
                    <h3 className="text-xs font-bold text-white truncate group-hover:text-red-500 transition-colors">
                      {item.title}
                    </h3>

                    <p className="text-[10px] text-neutral-400 truncate">
                      {item.star || item.category || item.catagory || 'Flixo Original'}
                    </p>

                    <div className="flex items-center gap-2 text-[10px] text-neutral-500">
                      <span>{formatViews(item.viewsCount || item.views)} views</span>
                      <span>•</span>
                      <span>{item.duration || '10:00'}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Watch;