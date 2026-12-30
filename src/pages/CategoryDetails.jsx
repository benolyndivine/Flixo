import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { doc, getDoc, collection, getDocs } from 'firebase/firestore';
import { db } from '../firebase/firebase';
import { ArrowLeft, Play, Eye, Star, Clock, Video, Loader2 } from 'lucide-react';

// Formats view counts into shorthand (e.g. 1000 -> 1k, 1000000 -> 1M)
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

// Formats upload dates dynamically into s, m, h, d, y
const formatTimeAgo = (timestamp) => {
  if (!timestamp) return 'Recently';

  const date = new Date(timestamp);
  if (isNaN(date.getTime())) return timestamp;

  const seconds = Math.floor((new Date() - date) / 1000);
  if (seconds < 60) return `${Math.max(1, seconds)}s`;

  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;

  const days = Math.floor(hours / 24);
  if (days < 365) return `${days}d`;

  const years = Math.floor(days / 365);
  return `${years}y`;
};

// Formats duration into MM:SS or HH:MM:SS
const formatDuration = (duration) => {
  if (!duration && duration !== 0) return '10:00';
  if (typeof duration === 'string' && duration.includes(':')) return duration;

  const totalSeconds = Number(duration);
  if (isNaN(totalSeconds)) return '10:00';

  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = Math.floor(totalSeconds % 60);

  const formattedMins = String(mins).padStart(2, '0');
  const formattedSecs = String(secs).padStart(2, '0');

  if (hrs > 0) return `${hrs}:${formattedMins}:${formattedSecs}`;
  return `${mins}:${formattedSecs}`;
};

const CategoryDetails = () => {
  const { id } = useParams();
  const navigate = useNavigate();

  const [category, setCategory] = useState(null);
  const [videos, setVideos] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchCategoryAndVideos = async () => {
      try {
        setLoading(true);

        let categoryData = null;
        const catRef = doc(db, 'adult_categories', id);
        const catSnap = await getDoc(catRef);

        if (catSnap.exists()) {
          categoryData = { id: catSnap.id, ...catSnap.data() };
        } else {
          const categoriesSnap = await getDocs(collection(db, 'adult_categories'));
          const found = categoriesSnap.docs.find(
            (d) => d.id.toLowerCase() === id.toLowerCase() || d.data().name?.toLowerCase() === id.toLowerCase()
          );
          if (found) {
            categoryData = { id: found.id, ...found.data() };
          }
        }

        // Fetch videos associated with this category
        const adultVideosSnap = await getDocs(collection(db, 'adult_videos'));
        const allVideos = adultVideosSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

        // If category is not explicitly in adult_categories, resolve it dynamically
        if (!categoryData) {
          const rawName = decodeURIComponent(id).replace(/[-_]/g, ' ');
          const formattedName = rawName.charAt(0).toUpperCase() + rawName.slice(1);
          const firstMatching = allVideos.find((v) => {
            const vCat = (v.category || v.catagory || '').toLowerCase();
            return vCat === rawName.toLowerCase() || vCat.includes(rawName.toLowerCase()) || rawName.toLowerCase().includes(vCat);
          });
          categoryData = {
            id,
            name: firstMatching?.category || formattedName,
            img: firstMatching?.poster || firstMatching?.img || 'https://images.unsplash.com/photo-1518791841217-8f162f1e1131',
          };
        }

        setCategory(categoryData);

        if (categoryData) {
          const categoryName = categoryData.name?.toLowerCase().trim() || '';
          const matchedVideos = allVideos.filter((v) => {
            const vCat = (v.category || v.catagory || '').toLowerCase().trim();
            const vCatId = (v.categoryId || '').toLowerCase().trim();

            return (
              (vCatId && vCatId === categoryData.id.toLowerCase().trim()) ||
              (vCat && (vCat === categoryName || vCat.includes(categoryName) || categoryName.includes(vCat)))
            );
          });

          setVideos(matchedVideos);
        } else {
          setVideos(allVideos);
        }
      } catch (error) {
        console.error('Error fetching category details:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchCategoryAndVideos();
  }, [id]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-black text-neutral-400 gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-red-600" />
        <span className="text-xs font-semibold tracking-wider">Loading Category Videos...</span>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-black text-white pb-28 px-4 py-4 space-y-4">
      {/* Top Header */}
      <div className="flex items-center gap-3">
        <button
          onClick={() => navigate('/18+', { state: { tab: 'categories' } })}
          className="p-2.5 bg-neutral-900 rounded-full text-white border border-neutral-800 hover:bg-neutral-800 transition-all active:scale-90 cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <div className="min-w-0 flex-1">
          <h1 className="text-lg font-black tracking-wide text-white uppercase truncate">
            {category?.name || 'Category'}
          </h1>
          <p className="text-[11px] text-red-500 font-bold flex items-center gap-1 mt-0.5">
            <Video className="w-3.5 h-3.5" />
            <span>{videos.length} {videos.length === 1 ? 'Video Available' : 'Videos Available'}</span>
          </p>
        </div>
      </div>

      {/* Videos Listing */}
      {videos.length === 0 ? (
        <div className="text-center py-20 bg-neutral-900/40 rounded-2xl border border-neutral-800/60 space-y-1">
          <p className="text-xs text-neutral-400 font-semibold">No videos found under this category.</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 pt-2">
          {videos.map((item) => (
            <div
              key={item.id}
              onClick={() => navigate(`/watch/${item.id}`)}
              className="group flex flex-col bg-neutral-900/40 border border-neutral-800/80 rounded-2xl overflow-hidden hover:border-red-600/60 transition-all duration-300 shadow-xl cursor-pointer active:scale-95"
            >
              <div className="relative aspect-[16/10] w-full overflow-hidden bg-neutral-950">
                <img
                  src={item.poster || item.img}
                  alt={item.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                  <div className="p-2.5 sm:p-3 bg-red-600/90 rounded-full text-white shadow-xl shadow-red-950/80 backdrop-blur-sm group-hover:scale-110 transition-transform">
                    <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-white ml-0.5" />
                  </div>
                </div>
              </div>

              <div className="p-2.5 sm:p-3 space-y-1 sm:space-y-1.5">
                <h3 className="text-xs font-bold text-white group-hover:text-red-500 transition-colors truncate">
                  {item.title}
                </h3>

                <div className="flex items-center justify-between text-[10px] text-neutral-400 gap-1">
                  <span className="text-neutral-300 font-semibold truncate">
                    {item.channel || item.star || 'Original'}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <span className="flex items-center gap-0.5 text-red-400 font-bold">
                      <Eye className="w-3 h-3 text-red-500" />
                      {formatViews(item.viewsCount || item.views)}
                    </span>
                    <span>•</span>
                    <span>{formatTimeAgo(item.createdAt || item.uploadedAt || item.timeAgo)}</span>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1 border-t border-neutral-800/60 text-[10px]">
                  <span className="flex items-center gap-1 text-neutral-400 font-mono font-medium">
                    <Clock className="w-3 h-3 text-red-500" />
                    <span>{formatDuration(item.duration)}</span>
                  </span>

                  <span className="flex items-center gap-1 text-amber-400 font-bold bg-amber-500/10 px-1.5 py-0.5 rounded-md border border-amber-500/20">
                    <Star className="w-3 h-3 fill-amber-400" />
                    <span>{item.rating || '8.5'}</span>
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default CategoryDetails;