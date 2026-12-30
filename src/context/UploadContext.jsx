import React, { createContext, useContext, useState, useRef } from 'react';

const UploadContext = createContext();

export const UploadProvider = ({ children }) => {
  const [activeUpload, setActiveUpload] = useState({
    isUploading: false,
    fileName: '',
    progress: 0,
    loadedBytes: 0,
    totalBytes: 0,
    speedBytesPerSec: 0,
    estimatedTimeRemainingSec: 0,
    targetTab: 'movies',
  });

  const uploadStartTimeRef = useRef(0);
  const abortControllerRef = useRef(null);

  const startUpload = (fileName, targetTab = 'movies') => {
    uploadStartTimeRef.current = Date.now();
    abortControllerRef.current = new AbortController();
    setActiveUpload({
      isUploading: true,
      fileName,
      progress: 0,
      loadedBytes: 0,
      totalBytes: 0,
      speedBytesPerSec: 0,
      estimatedTimeRemainingSec: 0,
      targetTab,
    });
  };

  const updateProgress = (loaded, total) => {
    if (!total || total <= 0) return;
    const now = Date.now();
    const elapsedSec = (now - uploadStartTimeRef.current) / 1000;
    const progress = Math.min(Math.round((loaded / total) * 100), 100);

    const speed = elapsedSec > 0 ? loaded / elapsedSec : 0;
    const remainingBytes = total - loaded;
    const estimatedTimeRemainingSec = speed > 0 ? Math.ceil(remainingBytes / speed) : 0;

    setActiveUpload((prev) => ({
      ...prev,
      progress,
      loadedBytes: loaded,
      totalBytes: total,
      speedBytesPerSec: speed,
      estimatedTimeRemainingSec,
    }));
  };

  const cancelUpload = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    setActiveUpload((prev) => ({
      ...prev,
      isUploading: false,
      progress: 0,
    }));
  };

  const finishUpload = () => {
    setActiveUpload((prev) => ({
      ...prev,
      isUploading: false,
      progress: 100,
      estimatedTimeRemainingSec: 0,
    }));
  };

  return (
    <UploadContext.Provider
      value={{
        activeUpload,
        abortSignal: abortControllerRef.current?.signal,
        startUpload,
        updateProgress,
        cancelUpload,
        finishUpload,
      }}
    >
      {children}
    </UploadContext.Provider>
  );
};

export const useUpload = () => useContext(UploadContext);