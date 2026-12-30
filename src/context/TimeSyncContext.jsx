import React, { createContext, useContext, useState, useEffect } from 'react';

const TimeSyncContext = createContext();

export const TimeSyncProvider = ({ children }) => {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Format helper: converts total seconds into h, m, s format
  const formatTime = (totalSeconds) => {
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    if (hours > 0) {
      return `${hours}h ${minutes}m ${seconds}s`;
    }
    if (minutes > 0) {
      return `${minutes}m ${seconds}s`;
    }
    return `${seconds}s`;
  };

  return (
    <TimeSyncContext.Provider value={{ elapsedSeconds, formatTime }}>
      {children}
    </TimeSyncContext.Provider>
  );
};

export const useTimeSync = () => useContext(TimeSyncContext);