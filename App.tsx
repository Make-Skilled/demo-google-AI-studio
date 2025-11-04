import React, { useState, useRef, useEffect, useCallback } from 'react';
import { analyzeImage, analyzeVideoFrame, explainConcept, generateSpeech } from './services/geminiService';
import { captureVideoFrame } from './services/utils';
import Tabs from './components/Tabs';
import Button from './components/Button';
import FileInput from './components/FileInput';
import LoadingSpinner from './components/LoadingSpinner';
import AudioPlayer from './components/AudioPlayer';
import { TabItem } from './types';

// Define components outside the main App component to prevent re-rendering issues
const ImageAnalyzer: React.FC = () => {
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [prompt, setPrompt] = useState<string>('');
  const [analysisResult, setAnalysisResult] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (selectedImage) {
      setImagePreviewUrl(URL.createObjectURL(selectedImage));
    } else {
      if (imagePreviewUrl) {
        URL.revokeObjectURL(imagePreviewUrl);
      }
      setImagePreviewUrl(null);
    }
    // Cleanup URL on component unmount or image change
    return () => {
      if (imagePreviewUrl) {
        URL.revokeObjectURL(imagePreviewUrl);
      }
    };
  }, [selectedImage, imagePreviewUrl]);

  const handleAnalyzeImage = useCallback(async () => {
    if (!selectedImage || !prompt.trim()) {
      setError('Please upload an image and provide a prompt.');
      return;
    }
    setIsLoading(true);
    setAnalysisResult('');
    setError(null);
    try {
      const result = await analyzeImage(selectedImage, prompt);
      setAnalysisResult(result);
    } catch (e: any) {
      console.error('Image analysis failed:', e);
      setError(`Failed to analyze image: ${e.message || 'An unknown error occurred.'}`);
    } finally {
      setIsLoading(false);
    }
  }, [selectedImage, prompt]);

  return (
    <div className="p-4 sm:p-6 bg-white shadow-lg rounded-lg max-w-3xl mx-auto">
      <h2 className="text-2xl font-bold mb-6 text-center text-gray-800">Image Analysis</h2>
      <FileInput
        label="Upload an image for analysis"
        accept="image/*"
        onFileChange={setSelectedImage}
        selectedFile={selectedImage}
        filePreviewUrl={imagePreviewUrl}
        className="mb-6"
      />
      {selectedImage && (
        <>
          <label htmlFor="imagePrompt" className="block text-lg font-medium text-gray-700 mb-2">
            Prompt for analysis:
          </label>
          <textarea
            id="imagePrompt"
            className="w-full p-3 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500 mb-6 resize-y min-h-[100px]"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="e.g., Describe this image in detail, or identify the objects in it."
            rows={4}
          />
          <Button onClick={handleAnalyzeImage} isLoading={isLoading} disabled={!selectedImage || !prompt.trim()}>
            Analyze Image
          </Button>
        </>
      )}

      {error && <p className="mt-4 p-3 bg-red-100 border border-red-400 text-red-700 rounded-md">{error}</p>}
      {isLoading && <LoadingSpinner />}
      {analysisResult && (
        <div className="mt-6 p-4 bg-gray-50 rounded-md shadow-inner">
          <h3 className="text-xl font-semibold mb-3 text-gray-800">Analysis Result:</h3>
          <p className="text-gray-700 whitespace-pre-wrap">{analysisResult}</p>
        </div>
      )}
    </div>
  );
};

const VideoAnalyzer: React.FC = () => {
  const [selectedVideo, setSelectedVideo] = useState<File | null>(null);
  const [videoPreviewUrl, setVideoPreviewUrl] = useState<string | null>(null);
  const [prompt, setPrompt] = useState<string>('');
  const [analysisResult, setAnalysisResult] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (selectedVideo) {
      const url = URL.createObjectURL(selectedVideo);
      setVideoPreviewUrl(url);
      if (videoRef.current) {
        videoRef.current.load(); // Load the video to get metadata
      }
    } else {
      if (videoPreviewUrl) {
        URL.revokeObjectURL(videoPreviewUrl);
      }
      setVideoPreviewUrl(null);
    }
    return () => {
      if (videoPreviewUrl) {
        URL.revokeObjectURL(videoPreviewUrl);
      }
    };
  }, [selectedVideo, videoPreviewUrl]);

  const handleAnalyzeVideo = useCallback(async () => {
    if (!selectedVideo || !prompt.trim() || !videoRef.current) {
      setError('Please upload a video and provide a prompt.');
      return;
    }

    console.log('Analyzing video:', {
      name: selectedVideo.name,
      type: selectedVideo.type,
      size: selectedVideo.size,
      lastModified: new Date(selectedVideo.lastModified).toISOString()
    });

    // Check if video is too large (100MB limit)
    const MAX_SIZE = 100 * 1024 * 1024; // 100MB in bytes
    if (selectedVideo.size > MAX_SIZE) {
      setError(`Video file is too large (${Math.round(selectedVideo.size / 1024 / 1024)}MB). Please use a file smaller than 100MB.`);
      return;
    }

    // Wait for video metadata to load
    if (!videoRef.current.duration || videoRef.current.readyState < 2) {
      try {
        await new Promise((resolve, reject) => {
          const timeoutId = setTimeout(() => {
            reject(new Error('Video loading timed out'));
          }, 5000);

          const onLoadedData = () => {
            clearTimeout(timeoutId);
            videoRef.current?.removeEventListener('loadeddata', onLoadedData);
            resolve(true);
          };

          videoRef.current?.addEventListener('loadeddata', onLoadedData);
        });
      } catch (error) {
        setError('Video loading timed out. Please try a smaller file or different format.');
        return;
      }
    }

    // Verify video dimensions after loading
    if (!videoRef.current.videoWidth || !videoRef.current.videoHeight) {
      console.error('Video dimensions:', {
        width: videoRef.current.videoWidth,
        height: videoRef.current.videoHeight,
        readyState: videoRef.current.readyState,
        error: videoRef.current.error
      });
      setError('Unable to load video. Please try converting it to a standard MP4 format (H.264 codec).');
      return;
    }

    setIsLoading(true);
    setAnalysisResult('');
    setError(null);
    try {
      // Wait for video to be ready with timeout
      if (videoRef.current.readyState < 2) {
        await Promise.race([
          new Promise((resolve) => {
            const onCanPlay = () => {
              videoRef.current?.removeEventListener('canplay', onCanPlay);
              resolve(true);
            };
            videoRef.current?.addEventListener('canplay', onCanPlay);
          }),
          new Promise((_, reject) => 
            setTimeout(() => reject(new Error('Video loading timed out. Please try a different format or smaller file.')), 10000)
          )
        ]);
      }

      // Capture a frame at 1 second or 10% of duration, whichever is less
      const captureTime = Math.min(1, videoRef.current.duration * 0.1);
      const frameBase64 = await captureVideoFrame(videoRef.current, captureTime);
      const result = await analyzeVideoFrame(frameBase64, prompt);
      setAnalysisResult(result);
    } catch (e: any) {
      console.error('Video analysis failed:', e);
      setError(`Failed to analyze video: ${e.message || 'An unknown error occurred.'}`);
    } finally {
      setIsLoading(false);
    }
  }, [selectedVideo, prompt]);

  return (
    <div className="p-4 sm:p-6 bg-white shadow-lg rounded-lg max-w-3xl mx-auto">
      <h2 className="text-2xl font-bold mb-6 text-center text-gray-800">Video Analysis</h2>
      <FileInput
        label="Upload a video for analysis"
        accept="video/*"
        onFileChange={setSelectedVideo}
        selectedFile={selectedVideo}
        filePreviewUrl={videoPreviewUrl}
        className="mb-6"
      />
      {/* Video element for frame capture */}
      <video 
        ref={videoRef} 
        src={videoPreviewUrl || undefined} 
        muted 
        preload="auto"
        playsInline
        style={{ position: 'absolute', opacity: 0, pointerEvents: 'none' }}
      >
        {/* Fallback source with type specified */}
        {videoPreviewUrl && <source src={videoPreviewUrl} type="video/mp4" />}
      </video>

      {selectedVideo && (
        <>
          <label htmlFor="videoPrompt" className="block text-lg font-medium text-gray-700 mb-2">
            Prompt for analysis:
          </label>
          <textarea
            id="videoPrompt"
            className="w-full p-3 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500 mb-6 resize-y min-h-[100px]"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="e.g., Describe the main action in this video, or summarize its content."
            rows={4}
          />
          <Button onClick={handleAnalyzeVideo} isLoading={isLoading} disabled={!selectedVideo || !prompt.trim()}>
            Analyze Video
          </Button>
          <p className="mt-2 text-sm text-gray-600">
            Note: For analysis, only a key frame (first second) from the video is sent to Gemini.
            For more comprehensive video understanding, multi-frame extraction would be required.
          </p>
        </>
      )}
      {error && <p className="mt-4 p-3 bg-red-100 border border-red-400 text-red-700 rounded-md">{error}</p>}
      {isLoading && <LoadingSpinner />}
      {analysisResult && (
        <div className="mt-6 p-4 bg-gray-50 rounded-md shadow-inner">
          <h3 className="text-xl font-semibold mb-3 text-gray-800">Analysis Result:</h3>
          <p className="text-gray-700 whitespace-pre-wrap">{analysisResult}</p>
        </div>
      )}
    </div>
  );
};

const ThinkingMode: React.FC = () => {
  const [query, setQuery] = useState<string>('');
  const [explanation, setExplanation] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const handleExplainConcept = useCallback(async () => {
    if (!query.trim()) {
      setError('Please enter an engineering concept or question.');
      return;
    }
    setIsLoading(true);
    setExplanation('');
    setError(null);
    try {
      const result = await explainConcept(query);
      setExplanation(result);
    } catch (e: any) {
      console.error('Thinking mode failed:', e);
      setError(`Failed to get explanation: ${e.message || 'An unknown error occurred.'}`);
    } finally {
      setIsLoading(false);
    }
  }, [query]);

  return (
    <div className="p-4 sm:p-6 bg-white shadow-lg rounded-lg max-w-3xl mx-auto">
      <h2 className="text-2xl font-bold mb-6 text-center text-gray-800">Thinking Mode (Engineering Explanations)</h2>
      <label htmlFor="conceptQuery" className="block text-lg font-medium text-gray-700 mb-2">
        Enter an engineering concept or question:
      </label>
      <textarea
        id="conceptQuery"
        className="w-full p-3 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500 mb-6 resize-y min-h-[120px]"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="e.g., Explain the concept of 'React Hooks' simply."
        rows={6}
      />
      <Button onClick={handleExplainConcept} isLoading={isLoading} disabled={!query.trim()}>
        Get Explanation
      </Button>

      {error && <p className="mt-4 p-3 bg-red-100 border border-red-400 text-red-700 rounded-md">{error}</p>}
      {isLoading && <LoadingSpinner />}
      {explanation && (
        <div className="mt-6 p-4 bg-gray-50 rounded-md shadow-inner">
          <h3 className="text-xl font-semibold mb-3 text-gray-800">Explanation:</h3>
          <p className="text-gray-700 whitespace-pre-wrap">{explanation}</p>
        </div>
      )}
    </div>
  );
};

const TextToSpeech: React.FC = () => {
  const [textInput, setTextInput] = useState<string>('');
  const [base64Audio, setBase64Audio] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const handleGenerateSpeech = useCallback(async () => {
    if (!textInput.trim()) {
      setError('Please enter text to convert to speech.');
      return;
    }
    setIsLoading(true);
    setBase64Audio(null);
    setError(null);
    try {
      const audio = await generateSpeech(textInput);
      setBase64Audio(audio);
    } catch (e: any) {
      console.error('TTS failed:', e);
      setError(`Failed to generate speech: ${e.message || 'An unknown error occurred.'}`);
    } finally {
      setIsLoading(false);
    }
  }, [textInput]);

  return (
    <div className="p-4 sm:p-6 bg-white shadow-lg rounded-lg max-w-3xl mx-auto">
      <h2 className="text-2xl font-bold mb-6 text-center text-gray-800">Text-to-Speech</h2>
      <label htmlFor="ttsInput" className="block text-lg font-medium text-gray-700 mb-2">
        Enter text to convert to speech:
      </label>
      <textarea
        id="ttsInput"
        className="w-full p-3 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500 mb-6 resize-y min-h-[100px]"
        value={textInput}
        onChange={(e) => setTextInput(e.target.value)}
        placeholder="e.g., Hello, welcome to the Gemini AI Media Analyzer!"
        rows={4}
      />
      <Button onClick={handleGenerateSpeech} isLoading={isLoading} disabled={!textInput.trim()}>
        Generate Speech
      </Button>

      {error && <p className="mt-4 p-3 bg-red-100 border border-red-400 text-red-700 rounded-md">{error}</p>}
      {isLoading && <LoadingSpinner />}
      {base64Audio && (
        <div className="mt-6 p-4 bg-gray-50 rounded-md shadow-inner flex flex-col sm:flex-row items-center justify-between">
          <h3 className="text-xl font-semibold mb-3 sm:mb-0 text-gray-800">Generated Audio:</h3>
          <AudioPlayer base64Audio={base64Audio} />
        </div>
      )}
    </div>
  );
};

const App: React.FC = () => {
  const tabs: TabItem[] = [
    { id: 'image', label: 'Image Analysis', content: <ImageAnalyzer /> },
    { id: 'video', label: 'Video Analysis', content: <VideoAnalyzer /> },
    { id: 'thinking', label: 'Thinking Mode', content: <ThinkingMode /> },
    { id: 'tts', label: 'Text-to-Speech', content: <TextToSpeech /> },
  ];

  return (
    <div className="min-h-screen bg-gray-100 flex flex-col">
      <header className="bg-gradient-to-r from-blue-600 to-indigo-700 text-white p-4 shadow-md sticky top-0 z-10">
        <div className="container mx-auto flex flex-col sm:flex-row justify-between items-center">
          <h1 className="text-3xl font-extrabold mb-2 sm:mb-0">Gemini AI Media Analyzer</h1>
          <p className="text-lg opacity-90">Unlock insights from your media</p>
        </div>
      </header>

      <main className="flex-grow container mx-auto p-4 sm:p-6 lg:p-8">
        <Tabs tabs={tabs} defaultTabId="image" />
      </main>

      <footer className="bg-gray-800 text-white p-4 text-center text-sm sticky bottom-0 z-10">
        <p>&copy; {new Date().getFullYear()} Gemini AI Media Analyzer. Powered by Google Gemini API.</p>
      </footer>
    </div>
  );
};

export default App;