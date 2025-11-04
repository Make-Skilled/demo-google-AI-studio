import React, { useState, useEffect, useRef, useCallback } from 'react';
import { decode, decodeAudioData } from '../services/utils';
import Button from './Button';

interface AudioPlayerProps {
  base64Audio: string | null;
  sampleRate?: number;
  numChannels?: number;
}

const AudioPlayer: React.FC<AudioPlayerProps> = ({
  base64Audio,
  sampleRate = 24000,
  numChannels = 1,
}) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const audioBufferRef = useRef<AudioBuffer | null>(audioContextRef);

  const cleanupAudio = useCallback(() => {
    if (audioSourceRef.current) {
      audioSourceRef.current.stop();
      audioSourceRef.current.disconnect();
      audioSourceRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close(); // Close to release resources
      audioContextRef.current = null;
    }
    setIsPlaying(false);
  }, []);

  const prepareAudio = useCallback(async (audioData: string) => {
    setIsLoading(true);
    cleanupAudio(); // Ensure previous audio context/source is cleaned

    try {
      // Fix: Add type assertion for window.webkitAudioContext to resolve TypeScript error.
      const AudioContextCtor = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioContextCtor({ sampleRate });
      audioContextRef.current = ctx;

      const pcmData = decode(audioData);
      const audioBuffer = await decodeAudioData(pcmData, ctx, sampleRate, numChannels);
      audioBufferRef.current = audioBuffer;
    } catch (error) {
      console.error('Error preparing audio:', error);
      alert('Failed to prepare audio for playback. Check console for details.');
      cleanupAudio();
    } finally {
      setIsLoading(false);
    }
  }, [sampleRate, numChannels, cleanupAudio]);

  useEffect(() => {
    if (base64Audio) {
      prepareAudio(base64Audio);
    } else {
      cleanupAudio();
    }
    return () => {
      cleanupAudio();
    };
  }, [base64Audio, prepareAudio, cleanupAudio]);

  const playAudio = () => {
    if (!audioBufferRef.current || !audioContextRef.current) {
      console.error('Audio not loaded or context not initialized.');
      return;
    }

    // Stop any currently playing audio before starting a new one
    if (audioSourceRef.current) {
      audioSourceRef.current.stop();
      audioSourceRef.current.disconnect();
    }

    const source = audioContextRef.current.createBufferSource();
    source.buffer = audioBufferRef.current;
    source.connect(audioContextRef.current.destination);
    source.onended = () => {
      setIsPlaying(false);
      audioSourceRef.current = null;
    };

    source.start(0);
    audioSourceRef.current = source;
    setIsPlaying(true);
  };

  const stopAudio = () => {
    if (audioSourceRef.current) {
      audioSourceRef.current.stop();
      audioSourceRef.current.disconnect();
      audioSourceRef.current = null;
      setIsPlaying(false);
    }
  };

  const togglePlay = () => {
    if (isPlaying) {
      stopAudio();
    } else {
      playAudio();
    }
  };

  return (
    <div className="flex items-center space-x-4">
      <Button
        onClick={togglePlay}
        disabled={!base64Audio || isLoading}
        isLoading={isLoading}
      >
        {isPlaying ? 'Stop' : 'Play Audio'}
      </Button>
      {isLoading && <p className="text-sm text-gray-500">Loading audio...</p>}
    </div>
  );
};

export default AudioPlayer;