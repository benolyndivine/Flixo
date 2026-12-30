import React from 'react';
import { NavLink } from 'react-router-dom';
import { Home, Film, ShieldAlert, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const BottomNav = () => {
  const { user, is18Plus } = useAuth();

  const baseItems = [
    { label: 'Home', path: '/', icon: Home },
    { label: 'Movies', path: '/movies', icon: Film },
    ...(is18Plus ? [{ label: '18+', path: '/18+', icon: ShieldAlert }] : []),
    { label: 'Profile', path: '/profile', icon: User },
  ];

  return (
    <div className="fixed bottom-0 left-0 right-0 z-50 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2 max-w-md mx-auto pointer-events-none">
      <nav className="bg-neutral-900/90 backdrop-blur-2xl border border-neutral-800/80 rounded-3xl shadow-[0_10px_30px_rgba(0,0,0,0.8)] p-1.5 pointer-events-auto">
        <div className="flex justify-around items-center h-14">
          {baseItems.map((item) => {
            const Icon = item.icon;
            const isProfileTab = item.label === 'Profile';

            return (
              <NavLink
                key={item.label}
                to={item.path}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center w-full h-full rounded-2xl transition-all duration-300 ${
                    isActive
                      ? 'bg-red-600/20 text-red-500 font-bold scale-105'
                      : 'text-neutral-400 hover:text-white active:scale-95'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {isProfileTab ? (
                      user?.photoURL ? (
                        <img
                          src={user.photoURL}
                          alt="Profile"
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            e.target.onerror = null;
                            e.target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(
                              user.displayName || user.email || 'User'
                            )}&background=ef4444&color=fff`;
                          }}
                          className={`w-6 h-6 rounded-full object-cover mb-0.5 transition-all ${
                            isActive
                              ? 'ring-2 ring-red-500 scale-105 shadow-[0_0_10px_rgba(239,68,68,0.5)]'
                              : 'border border-neutral-700 opacity-80 hover:opacity-100'
                          }`}
                        />
                      ) : (
                        <User className="w-5 h-5 mb-0.5" />
                      )
                    ) : (
                      <Icon className="w-5 h-5 mb-0.5" />
                    )}

                    <span className="text-[10px] tracking-wide font-medium">
                      {item.label}
                    </span>
                  </>
                )}
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
};

export default BottomNav;