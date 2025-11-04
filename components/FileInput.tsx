import React, { useRef } from 'react';
import Button from './Button';

interface FileInputProps {
  label: string;
  accept: string;
  onFileChange: (file: File | null) => void;
  selectedFile: File | null;
  filePreviewUrl: string | null;
  className?: string;
}

const FileInput: React.FC<FileInputProps> = ({
  label,
  accept,
  onFileChange,
  selectedFile,
  filePreviewUrl,
  className,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files && event.target.files.length > 0) {
      onFileChange(event.target.files[0]);
    } else {
      onFileChange(null);
    }
  };

  const handleButtonClick = () => {
    fileInputRef.current?.click();
  };

  const handleClearFile = () => {
    onFileChange(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const isVideo = accept.startsWith('video');

  return (
    <div className={`flex flex-col items-center p-4 border-2 border-dashed border-gray-300 rounded-lg ${className}`}>
      <input
        type="file"
        accept={accept}
        ref={fileInputRef}
        onChange={handleFileChange}
        className="hidden"
      />
      {!selectedFile && (
        <div className="flex flex-col items-center">
          <p className="text-gray-700 mb-4">{label}</p>
          <Button onClick={handleButtonClick}>Upload {isVideo ? 'Video' : 'Image'}</Button>
        </div>
      )}
      {selectedFile && filePreviewUrl && (
        <div className="mt-4 flex flex-col items-center w-full">
          {isVideo ? (
            <video
              src={filePreviewUrl}
              controls
              className="max-w-full h-auto rounded-md shadow-md mb-4"
              onLoadedMetadata={(e) => {
                const videoElement = e.target as HTMLVideoElement;
                console.log('Video metadata loaded:', {
                  width: videoElement.videoWidth,
                  height: videoElement.videoHeight,
                  duration: videoElement.duration,
                  readyState: videoElement.readyState,
                  error: videoElement.error,
                  currentSrc: videoElement.currentSrc
                });
                if (videoElement.videoWidth === 0 && videoElement.videoHeight === 0) {
                  console.error('Video metadata loaded, but dimensions are zero. This video format may not be supported.');
                }
              }}
              onLoadedData={(e) => {
                const videoElement = e.target as HTMLVideoElement;
                console.log('Video data loaded and ready to play');
              }}
              onError={(e) => {
                const videoElement = e.target as HTMLVideoElement;
                const error = videoElement.error;
                console.error('Video loading error:', {
                  code: error?.code,
                  message: error?.message,
                  mediaError: error
                });
              }}
            />
          ) : (
            <img
              src={filePreviewUrl}
              alt="Preview"
              className="max-w-full h-auto max-h-80 rounded-md shadow-md mb-4"
            />
          )}
          <p className="text-sm text-gray-600 mb-2 truncate max-w-full">{selectedFile.name}</p>
          <Button onClick={handleClearFile} className="bg-red-500 hover:bg-red-600">
            Remove {isVideo ? 'Video' : 'Image'}
          </Button>
        </div>
      )}
    </div>
  );
};

export default FileInput;
