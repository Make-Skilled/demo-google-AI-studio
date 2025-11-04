// services/utils.ts

/**
 * Decodes a base64 string into a Uint8Array.
 * @param base64 The base64 string to decode.
 * @returns A Uint8Array representing the decoded binary data.
 */
export function decode(base64: string): Uint8Array {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

/**
 * Decodes raw PCM audio data into an AudioBuffer.
 * This is necessary because the Gemini Live API returns raw PCM, not standard audio files.
 * @param data The Uint8Array containing the raw PCM audio data.
 * @param ctx The AudioContext to create the AudioBuffer in.
 * @param sampleRate The sample rate of the audio data (e.g., 24000 for Gemini TTS).
 * @param numChannels The number of audio channels (e.g., 1 for mono).
 * @returns A Promise that resolves with the decoded AudioBuffer.
 */
export async function decodeAudioData(
  data: Uint8Array,
  ctx: AudioContext,
  sampleRate: number,
  numChannels: number,
): Promise<AudioBuffer> {
  const dataInt16 = new Int16Array(data.buffer);
  const frameCount = dataInt16.length / numChannels;
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0; // Convert to float32
    }
  }
  return buffer;
}

/**
 * Converts a File object to a base64 encoded string, stripping the data URL prefix.
 * @param file The File object to convert.
 * @returns A Promise that resolves with the base64 string.
 */
export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const base64String = reader.result?.toString().split(',')[1];
      if (base64String) {
        resolve(base64String);
      } else {
        reject(new Error("Failed to convert file to base64."));
      }
    };
    reader.onerror = (error) => reject(error);
    reader.readAsDataURL(file);
  });
}

/**
 * Captures a single frame from a video element at a specified time and returns it as a base64 JPEG string.
 * @param videoElement The HTMLVideoElement to capture from.
 * @param time The time (in seconds) in the video to capture the frame.
 * @returns A Promise that resolves with the base64 JPEG string of the captured frame.
 */
export function captureVideoFrame(videoElement: HTMLVideoElement, time: number): Promise<string> {
  return new Promise((resolve, reject) => {
    // Check if video element is valid
    if (!videoElement || !(videoElement instanceof HTMLVideoElement)) {
      reject(new Error('Invalid video element'));
      return;
    }

    // Check if video has valid dimensions
    if (!videoElement.videoWidth || !videoElement.videoHeight) {
      reject(new Error('Video dimensions are not available. The video may not be loaded properly.'));
      return;
    }

    // Check if duration is available
    if (!videoElement.duration || isNaN(videoElement.duration)) {
      reject(new Error('Video duration not available. Ensure video is loaded.'));
      return;
    }

    // Ensure we have a valid time to capture
    const captureTime = Math.min(Math.max(0, time), videoElement.duration);
    
    // Function to actually capture the frame
    const captureFrame = () => {
      try {
        const canvas = document.createElement('canvas');
        // Use the actual video dimensions
        canvas.width = videoElement.videoWidth;
        canvas.height = videoElement.videoHeight;
        
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          throw new Error('Could not get canvas context.');
        }
        
        // Draw the video frame to canvas
        ctx.drawImage(videoElement, 0, 0, canvas.width, canvas.height);
        
        // Convert to base64 with high quality
        const base64Image = canvas.toDataURL('image/jpeg', 1.0).split(',')[1];
        if (!base64Image) {
          throw new Error('Failed to convert frame to base64.');
        }
        
        return base64Image;
      } catch (error) {
        throw new Error(`Frame capture failed: ${error.message}`);
      }
    };

    const onSeeked = () => {
      try {
        const base64Image = captureFrame();
        resolve(base64Image);
      } catch (error) {
        reject(error);
      } finally {
        cleanup();
      }
    };

    const onError = (e: Event) => {
      reject(new Error(`Video error during seek: ${e.type}`));
      cleanup();
    };

    const cleanup = () => {
      videoElement.removeEventListener('seeked', onSeeked);
      videoElement.removeEventListener('error', onError);
      videoElement.removeEventListener('loadeddata', onLoaded);
    };

    const onLoaded = () => {
      videoElement.currentTime = captureTime;
    };

    // Set up event listeners
    videoElement.addEventListener('seeked', onSeeked);
    videoElement.addEventListener('error', onError);
    videoElement.addEventListener('loadeddata', onLoaded);

    // Start loading the video if it hasn't started
    if (videoElement.readyState < 2) {
      videoElement.load();
    } else {
      videoElement.currentTime = captureTime;
    }
  });
}
