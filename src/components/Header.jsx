import React, { useState, useEffect } from 'react';
import { Search, Bell, Tv, X, Download, UploadCloud } from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../firebase/firebase';
import { useAuth } from '../context/AuthContext';
import { useDownloads } from '../context/DownloadContext';
import SearchBar from './SearchBar';
import logo from '../assets/logos/logo.png';

const Header = () => {
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [hasUnread, setHasUnread] = useState(false);

  const navigate = useNavigate();
  const location = useLocation();
  const { user, is18Plus } = useAuth();

  // Define authorized admin emails matching your setup
  const ADMIN_EMAILS = ["admin@flixo.com", "benolynd@gmail.com"];
  const isAdmin = user?.email && ADMIN_EMAILS.includes(user.email);

  const { downloads = [] } = useDownloads() || {};
  const activeCount = downloads.filter((d) => d.status === 'downloading').length;

  // Check for unread notifications
  useEffect(() => {
    const checkUnread = async () => {
      try {
        const lastReadMovies = Number(localStorage.getItem('lastRead_movies') || 0);
        const lastReadAdult = Number(localStorage.getItem('lastRead_adult') || 0);

        let unreadMovies = false;
        let unreadAdult = false;

        // Check movies collection
        const moviesSnap = await getDocs(collection(db, 'movies'));
        unreadMovies = moviesSnap.docs.some((doc) => {
          const data = doc.data();
          const time = new Date(data.createdAt || data.uploadedAt || 0).getTime();
          return time > lastReadMovies;
        });

        // Check adult collection if 18+ is enabled & user is logged in
        if (is18Plus && user) {
          const subsSnap = await getDocs(collection(db, 'users', user.uid, 'subscriptions'));
          const subIds = subsSnap.docs.map((d) => d.id);
          const subNames = subsSnap.docs.map((d) => d.data().channelName?.toLowerCase()).filter(Boolean);

          if (subIds.length > 0 || subNames.length > 0) {
            const adultSnap = await getDocs(collection(db, 'adult_videos'));
            unreadAdult = adultSnap.docs.some((doc) => {
              const data = doc.data();
              const time = new Date(data.createdAt || data.uploadedAt || 0).getTime();
              const chId = data.channelId || '';
              const chName = (data.channel || data.star || '').toLowerCase();
              const isFromSub = subIds.includes(chId) || subNames.some((n) => chName.includes(n));
              return isFromSub && time > lastReadAdult;
            });
          }
        }

        setHasUnread(unreadMovies || unreadAdult);
      } catch (error) {
        console.error('Error checking unread notifications:', error);
      }
    };

    checkUnread();
  }, [location.pathname, is18Plus, user]);

  return (
    <header className="sticky top-0 z-40 w-full bg-gradient-to-b from-black via-black/90 to-transparent backdrop-blur-md px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] transition-all duration-300">
      <div className="flex items-center justify-between gap-3">
        
        {/* Left Side: Logo */}
        {!isSearchOpen && (
          <div onClick={() => navigate('/')} className="flex items-center gap-3 cursor-pointer active:scale-95 transition-transform">
            <img 
              src={logo} 
              alt="Flixo Logo" 
              className="w-10 h-10 object-contain drop-shadow-[0_0_12px_rgba(239,68,68,0.7)]" 
            />
            <span className="text-xl font-black tracking-widest text-white leading-none">
              FLIXO
            </span>
          </div>
        )}

        {/* Search Bar Input */}
        {isSearchOpen ? (
          <div className="flex items-center gap-2 flex-1">
            <div className="flex-1">
              <SearchBar 
                autoFocus 
                onNavigate={() => setIsSearchOpen(false)} 
              />
            </div>
            <button
              onClick={() => setIsSearchOpen(false)}
              className="p-2 text-neutral-400 hover:text-white shrink-0 cursor-pointer"
              aria-label="Close search"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        ) : (
          /* Right Utilities */
          <div className="flex items-center gap-2">
            
            {/* ADMIN UPLOAD CENTER BUTTON (Visible only for admins) */}
            {isAdmin && (
              <button 
                onClick={() => navigate('/admin/center')}
                aria-label="Admin Upload Center"
                className="relative p-2.5 rounded-full text-red-500 hover:text-red-400 hover:bg-neutral-800/60 active:scale-95 transition-all cursor-pointer"
                title="Admin Upload Center"
              >
                <UploadCloud className="w-5 h-5" />
                <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-red-600 rounded-full animate-pulse" />
              </button>
            )}

            {/* DOWNLOADS BUTTON */}
            <button 
              onClick={() => navigate('/downloads')}
              aria-label="Downloads"
              className="relative p-2.5 rounded-full text-neutral-300 hover:text-white hover:bg-neutral-800/60 active:scale-95 transition-all cursor-pointer"
            >
              <Download className="w-5 h-5" />
              {activeCount > 0 && (
                <span className="absolute top-1.5 right-1.5 bg-red-600 text-white text-[9px] font-black w-4 h-4 rounded-full flex items-center justify-center animate-pulse">
                  {activeCount}
                </span>
              )}
            </button>

            {/* CAST TO TV */}
            <button 
              onClick={() => alert('Searching for Cast-enabled devices on your local Wi-Fi...')}
              aria-label="Cast to TV"
              className="p-2.5 rounded-full text-neutral-300 hover:text-white hover:bg-neutral-800/60 active:scale-95 transition-all cursor-pointer"
            >
              <Tv className="w-5 h-5" />
            </button>

            {/* NOTIFICATIONS BUTTON WITH UNREAD RED DOT */}
            <button 
              onClick={() => navigate('/notifications')}
              aria-label="Notifications"
              className="relative p-2.5 rounded-full text-neutral-300 hover:text-white hover:bg-neutral-800/60 active:scale-95 transition-all cursor-pointer"
            >
              <Bell className="w-5 h-5" />
              {hasUnread && (
                <>
                  <span className="absolute top-2 right-2 w-2 h-2 bg-red-600 rounded-full ring-2 ring-black animate-ping" />
                  <span className="absolute top-2 right-2 w-2 h-2 bg-red-600 rounded-full ring-2 ring-black" />
                </>
              )}
            </button>

            {/* SEARCH TRIGGER */}
            <button 
              onClick={() => setIsSearchOpen(true)}
              aria-label="Search"
              className="p-2.5 rounded-full text-neutral-300 hover:text-white hover:bg-neutral-800/60 active:scale-95 transition-all cursor-pointer"
            >
              <Search className="w-5 h-5" />
            </button>
          </div>
        )}
      </div>
    </header>
  );
};

export default Header;