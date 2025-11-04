// services/geminiService.ts
import { GoogleGenAI, Modality } from "@google/genai";
import { fileToBase64 } from './utils';

// Helper to instantiate GoogleGenAI, ensuring the API key is always fresh.
const getGeminiClient = () => {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY environment variable is not set.");
  }
  return new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
};

/**
 * Analyzes an image with a given text prompt using the gemini-2.5-flash model.
 * @param imageFile The image file to analyze.
 * @param prompt The text prompt for analysis.
 * @returns A promise that resolves with the AI's textual analysis.
 */
export async function analyzeImage(imageFile: File, prompt: string): Promise<string> {
  const ai = getGeminiClient();
  const base64Image = await fileToBase64(imageFile);

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: {
      parts: [
        { inlineData: { mimeType: imageFile.type, data: base64Image } },
        { text: prompt },
      ],
    },
  });
  return response.text;
}

/**
 * Analyzes a video frame with a given text prompt using the gemini-2.5-pro model.
 * This function is intended to take a single, representative frame from a video.
 * For comprehensive video analysis, multiple frames or more advanced processing might be needed.
 * @param frameBase64 The base64 string of the video frame (e.g., JPEG).
 * @param prompt The text prompt for analysis.
 * @returns A promise that resolves with the AI's textual analysis.
 */
export async function analyzeVideoFrame(frameBase64: string, prompt: string): Promise<string> {
  const ai = getGeminiClient();
  const response = await ai.models.generateContent({
    model: 'gemini-2.5-pro',
    contents: {
      parts: [
        { inlineData: { mimeType: 'image/jpeg', data: frameBase64 } }, // Assume JPEG for frames
        { text: prompt },
      ],
    },
  });
  return response.text;
}

/**
 * Explains a complex engineering concept using the gemini-2.5-pro model with thinking mode enabled.
 * @param query The engineering concept or question to explain.
 * @returns A promise that resolves with the AI's simplified explanation.
 */
export async function explainConcept(query: string): Promise<string> {
  const ai = getGeminiClient();
  const response = await ai.models.generateContent({
    model: 'gemini-2.5-pro',
    contents: query,
    config: {
      systemInstruction: 'You are a technical assistant that explains engineering concepts simply.',
      thinkingConfig: { thinkingBudget: 32768 }, // Max budget for 2.5 Pro
    },
  });
  return response.text;
}

/**
 * Generates speech from text using the gemini-2.5-flash-preview-tts model.
 * @param text The text to convert to speech.
 * @returns A promise that resolves with the base64 encoded audio data (raw PCM).
 */
export async function generateSpeech(text: string): Promise<string> {
  const ai = getGeminiClient();
  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash-preview-tts',
    contents: [{ parts: [{ text: text }] }],
    config: {
      responseModalities: [Modality.AUDIO],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: 'Kore' }, // Using 'Kore' voice
        },
      },
    },
  });
  const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!base64Audio) {
    throw new Error('No audio data received from TTS API.');
  }
  return base64Audio;
}
