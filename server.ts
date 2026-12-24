import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { WebSocketServer } from 'ws';
import { GoogleGenAI, Modality } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const server = http.createServer(app);

// Enable large payloads for image and audio data
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Shared Gemini client utility initialized on the server
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Helper with exponential backoff for transient errors
async function withRetry<T>(fn: () => Promise<T>, retries = 4, delayMs = 1200): Promise<T> {
  let lastError: any;
  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      return await fn();
    } catch (err: any) {
      lastError = err;
      const msg = err?.message || String(err);
      const isTransient = msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('429') || err?.status === 503;
      if (attempt < retries - 1 && isTransient) {
        console.warn(`Transient API error, retrying (attempt ${attempt + 1}/${retries})...`);
        await new Promise(r => setTimeout(r, delayMs * Math.pow(1.8, attempt)));
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}

function parseErrorMessage(err: any, fallback = 'Request failed'): string {
  if (!err) return fallback;
  const raw = err.message || String(err);
  try {
    const parsed = JSON.parse(raw);
    if (parsed?.error?.message) {
      return parsed.error.message;
    }
  } catch {}
  return raw || fallback;
}

// Health check endpoint
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

// 1. Text Prompt Architecture Generation
app.post('/api/gemini/generate-text', async (req, res) => {
  try {
    const { role, task, context, constraints, tone, format, input, systemInstruction } = req.body;
    const combinedInput = [
      role ? `ROLE: ${role}` : null,
      task || input ? `TASK: ${task || input}` : null,
      context ? `CONTEXT: ${context}` : null,
      constraints ? `CONSTRAINTS: ${constraints}` : null,
      tone ? `TONE: ${tone}` : null,
      format ? `FORMAT: ${format}` : null,
    ].filter(Boolean).join('\n');

    const defaultSystemInstruction = `You are a world-class Prompt Engineer. 
Your EXCLUSIVE goal is to take the provided components (Role, Task, Context, Constraints, Tone, Format) and architect them into a single, high-performance, professional PROMPT. 

CRITICAL RULES:
1. DO NOT EXECUTE THE TASK. If the task is "Write a story", DO NOT write the story. Instead, write a prompt that tells an AI how to write that story perfectly.
2. The output must be the FINAL PROMPT that a user would copy and paste into another AI chat.
3. Use professional, clear, and structured language (e.g., "Act as...", "Your task is...", "Constraints:", "Output Format:").
4. Do not include any meta-talk like "Here is your prompt". Output ONLY the prompt text.`;

    const response = await withRetry(() => ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents: `Architect a prompt using these components:\n${combinedInput}`,
      config: {
        systemInstruction: systemInstruction || defaultSystemInstruction,
      },
    }));

    res.json({ text: response.text || '' });
  } catch (err: any) {
    console.error('Error in /api/gemini/generate-text:', err);
    res.status(500).json({ error: parseErrorMessage(err, 'Failed to process request') });
  }
});

// 2. Code Generation
app.post('/api/gemini/generate-code', async (req, res) => {
  try {
    const { codeLanguage, codeFramework, codeTask, input } = req.body;
    const prompt = `
      LANGUAGE: ${codeLanguage || 'TypeScript'}
      FRAMEWORK: ${codeFramework || 'React'}
      TASK: ${codeTask || 'Create a Component'}
      DESCRIPTION: ${input}
    `.trim();

    const response = await withRetry(() => ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents: prompt,
      config: {
        systemInstruction: 'You are an expert software engineer. Generate high-quality, clean, and efficient code based on the requirements. Include comments and best practices.',
      },
    }));

    res.json({ text: response.text || '' });
  } catch (err: any) {
    console.error('Error in /api/gemini/generate-code:', err);
    res.status(500).json({ error: parseErrorMessage(err, 'Failed to generate code') });
  }
});

// 3. Image Generation and Editing
app.post('/api/gemini/generate-image', async (req, res) => {
  try {
    const { prompt, image } = req.body;
    let contents: any;
    if (image?.data) {
      contents = {
        parts: [
          {
            inlineData: {
              data: image.data,
              mimeType: image.mimeType || 'image/png',
            },
          },
          { text: prompt || 'Modifica la imagen.' },
        ],
      };
    } else {
      contents = {
        parts: [{ text: prompt || 'An artistic illustration' }],
      };
    }

    const response = await withRetry(() => ai.models.generateContent({
      model: 'gemini-3.1-flash-lite-image',
      contents,
      config: {
        imageConfig: { aspectRatio: '1:1' },
      },
    }));

    let imageUrl = '';
    for (const part of response.candidates?.[0]?.content?.parts || []) {
      if (part.inlineData?.data) {
        const mime = part.inlineData.mimeType || 'image/png';
        imageUrl = `data:${mime};base64,${part.inlineData.data}`;
        break;
      }
    }

    if (!imageUrl) {
      return res.status(500).json({ error: 'No image data returned from Gemini' });
    }

    res.json({ imageUrl });
  } catch (err: any) {
    console.error('Error in /api/gemini/generate-image:', err);
    res.status(500).json({ error: err.message || 'Failed to generate image' });
  }
});

// 4. Text-to-Speech Audio Generation
app.post('/api/gemini/generate-audio', async (req, res) => {
  try {
    const { input, voiceGender, voicePitch, voiceRate } = req.body;
    let audioPrompt = input || 'Hello from Gemini!';
    if (voicePitch !== 'default' || voiceRate !== 'default') {
      const pitchText = voicePitch === 'low' ? 'low pitch' : voicePitch === 'high' ? 'high pitch' : '';
      const rateText = voiceRate === 'slow' ? 'slow speaking rate' : voiceRate === 'fast' ? 'fast speaking rate' : '';
      const modifiers = [pitchText, rateText].filter(Boolean).join(' and ');
      if (modifiers) {
        audioPrompt = `Say with a ${modifiers}: ${input}`;
      }
    }

    const voiceName = voiceGender === 'female' ? 'Kore' : 'Fenrir';
    const response = await withRetry(() => ai.models.generateContent({
      model: 'gemini-3.8-flash-lite-tts',
      contents: [{ parts: [{ text: audioPrompt }] }],
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: { prebuiltVoiceConfig: { voiceName } },
        },
      },
    }));

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
      return res.status(500).json({ error: 'No audio returned from speech model' });
    }

    // In Gemini 3.8-flash-lite-tts unary generateContent, the audio is a complete WAV file
    const audioUrl = `data:audio/wav;base64,${base64Audio}`;
    res.json({ audioUrl });
  } catch (err: any) {
    console.error('Error in /api/gemini/generate-audio:', err);
    res.status(500).json({ error: parseErrorMessage(err, 'Failed to generate audio') });
  }
});

// 5. Song Lyrics & Vocal Demo Generation
app.post('/api/gemini/generate-song', async (req, res) => {
  try {
    const { input, songStyle, songStructure, songLanguage, voiceGender } = req.body;
    const prompt = `Write a ${songStyle || 'Pop'} song in ${songLanguage || 'Español'} about: ${input}. 
    Structure: ${songStructure || 'Verse-Chorus-Verse-Chorus-Bridge-Chorus'}. 
    Include chords in brackets like [C] [G].`;

    const lyricsRes = await withRetry(() => ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents: prompt,
      config: {
        systemInstruction: `You are a professional songwriter. Write structured lyrics in ${songLanguage || 'Español'} with chord suggestions.`,
      },
    }));

    const lyrics = lyricsRes.text || '';
    let audioUrl = '';

    try {
      const cleanLyrics = lyrics.replace(/\[.*?\]/g, '').trim();
      if (cleanLyrics) {
        const voiceName = voiceGender === 'female' ? 'Kore' : 'Fenrir';
        const audioRes = await withRetry(() => ai.models.generateContent({
          model: 'gemini-3.8-flash-lite-tts',
          contents: [{ parts: [{ text: cleanLyrics.slice(0, 1000) }] }],
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName } } },
          },
        }));
        const base64Audio = audioRes.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
        if (base64Audio) {
          audioUrl = `data:audio/wav;base64,${base64Audio}`;
        }
      }
    } catch (e) {
      console.warn('Vocal demo generation failed:', e);
    }

    res.json({ lyrics, audioUrl });
  } catch (err: any) {
    console.error('Error in /api/gemini/generate-song:', err);
    res.status(500).json({ error: parseErrorMessage(err, 'Failed to generate song') });
  }
});

// 6. Multimedia Experience Generation (Lyrics + Cover + Audio + Video)
app.post('/api/gemini/generate-multimedia', async (req, res) => {
  try {
    const { input, songLanguage, voiceGender, voicePitch, voiceRate } = req.body;
    
    // 1. Text/Lyrics
    const textResponse = await ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents: `Write short song lyrics or a poem in ${songLanguage || 'Español'} about: ${input}`,
      config: { systemInstruction: `Write only the lyrics in ${songLanguage || 'Español'}, no intro.` },
    });
    const lyrics = textResponse.text || '';

    // 2. Cover image
    let imageUrl = '';
    try {
      const imageResponse = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite-image',
        contents: { parts: [{ text: `A cinematic album cover for a song about: ${input}` }] },
        config: { imageConfig: { aspectRatio: '1:1' } },
      });
      const imagePart = imageResponse.candidates?.[0]?.content?.parts.find(p => p.inlineData);
      if (imagePart?.inlineData?.data) {
        imageUrl = `data:${imagePart.inlineData.mimeType || 'image/png'};base64,${imagePart.inlineData.data}`;
      }
    } catch (e) {
      console.warn('Cover generation failed:', e);
    }

    // 3. Audio
    let audioUrl = '';
    try {
      let audioPrompt = lyrics;
      if (voicePitch !== 'default' || voiceRate !== 'default') {
        const pitchText = voicePitch === 'low' ? 'low pitch' : voicePitch === 'high' ? 'high pitch' : '';
        const rateText = voiceRate === 'slow' ? 'slow speaking rate' : voiceRate === 'fast' ? 'fast speaking rate' : '';
        const modifiers = [pitchText, rateText].filter(Boolean).join(' and ');
        if (modifiers) audioPrompt = `Say with a ${modifiers}: ${lyrics}`;
      }
      const voiceName = voiceGender === 'female' ? 'Kore' : 'Fenrir';
      const audioRes = await ai.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [{ parts: [{ text: audioPrompt.slice(0, 1000) }] }],
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName } } },
        },
      });
      const base64Audio = audioRes.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (base64Audio) {
        audioUrl = `data:audio/wav;base64,${base64Audio}`;
      }
    } catch (e) {
      console.warn('Audio generation failed:', e);
    }

    // 4. Video (attempt Veo generation)
    let videoUrl = '';
    try {
      let operation = await ai.models.generateVideos({
        model: 'veo-3.1-fast-generate-preview',
        prompt: `A beautiful cinematic music video background for: ${input}`,
        config: { numberOfVideos: 1, resolution: '720p', aspectRatio: '16:9' },
      });
      let attempts = 0;
      while (!operation.done && attempts < 10) {
        await new Promise(r => setTimeout(r, 4000));
        operation = await ai.operations.getVideosOperation({ operation });
        attempts++;
      }
      videoUrl = operation.response?.generatedVideos?.[0]?.video?.uri || '';
    } catch (e) {
      console.warn('Video background generation skipped:', e);
    }

    res.json({ lyrics, imageUrl, audioUrl, videoUrl });
  } catch (err: any) {
    console.error('Error in /api/gemini/generate-multimedia:', err);
    res.status(500).json({ error: parseErrorMessage(err, 'Failed to generate multimedia') });
  }
});

// 7. Video Generation
app.post('/api/gemini/generate-video', async (req, res) => {
  try {
    const { prompt } = req.body;
    let operation = await ai.models.generateVideos({
      model: 'veo-3.1-fast-generate-preview',
      prompt: prompt || 'A cinematic short clip',
      config: { numberOfVideos: 1, resolution: '720p', aspectRatio: '16:9' },
    });

    let attempts = 0;
    while (!operation.done && attempts < 25) {
      await new Promise(r => setTimeout(r, 4000));
      operation = await ai.operations.getVideosOperation({ operation });
      attempts++;
    }

    const videoUrl = operation.response?.generatedVideos?.[0]?.video?.uri;
    if (!videoUrl) {
      return res.status(500).json({ error: 'Video generation timed out or returned no URI' });
    }

    res.json({ videoUrl });
  } catch (err: any) {
    console.error('Error in /api/gemini/generate-video:', err);
    res.status(500).json({ error: parseErrorMessage(err, 'Failed to generate video') });
  }
});

// 8. Lyria Music Generation (Unary and Stream support)
app.post('/api/gemini/generate-music', async (req, res) => {
  try {
    const { prompt, length } = req.body;
    const modelName = length === 'pro' ? 'lyria-3-pro-preview' : 'lyria-3-clip-preview';

    const responseStream = await ai.models.generateContentStream({
      model: modelName,
      contents: prompt || 'A relaxing ambient background track',
    });

    const audioChunks: Buffer[] = [];
    let lyrics = '';
    let mimeType = 'audio/mpeg';

    for await (const chunk of responseStream) {
      const parts = chunk.candidates?.[0]?.content?.parts;
      if (!parts) continue;
      for (const part of parts) {
        if (part.inlineData?.data) {
          if (audioChunks.length === 0 && part.inlineData.mimeType) {
            mimeType = part.inlineData.mimeType;
          }
          audioChunks.push(Buffer.from(part.inlineData.data, 'base64'));
        }
        if (part.text && !lyrics) {
          lyrics = part.text;
        }
      }
    }

    if (audioChunks.length === 0) {
      return res.status(500).json({ error: 'No audio generated by music model' });
    }

    const audioBase64 = Buffer.concat(audioChunks).toString('base64');
    const audioUrl = `data:${mimeType};base64,${audioBase64}`;

    res.json({ audioUrl, lyrics });
  } catch (err: any) {
    console.error('Error in /api/gemini/generate-music:', err);
    res.status(500).json({ error: parseErrorMessage(err, 'Failed to generate music') });
  }
});

// 9. Streaming SSE endpoint for text prompt generation
app.post('/api/gemini/stream-text', async (req, res) => {
  try {
    const { prompt, systemInstruction } = req.body;
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    const responseStream = await ai.models.generateContentStream({
      model: 'gemini-3.8-flash',
      contents: prompt,
      config: {
        systemInstruction,
      },
    });

    for await (const chunk of responseStream) {
      if (chunk.text) {
        res.write(`data: ${JSON.stringify({ text: chunk.text })}\n\n`);
      }
    }
    res.write('data: [DONE]\n\n');
    res.end();
  } catch (err: any) {
    console.error('Error in streaming text:', err);
    res.write(`data: ${JSON.stringify({ error: err.message || 'Streaming failed' })}\n\n`);
    res.end();
  }
});

// Live API WebSocket Setup
const wss = new WebSocketServer({ noServer: true });

server.on('upgrade', (request, socket, head) => {
  const pathname = new URL(request.url || '', `http://${request.headers.host}`).pathname;
  if (pathname === '/live' || pathname === '/api/gemini/live') {
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  }
});

wss.on('connection', async (clientWs) => {
  console.log('Client connected to Live API WebSocket');
  let session: any = null;

  try {
    session = await ai.live.connect({
      model: 'gemini-3.8-live',
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Zephyr' } },
        },
        systemInstruction: 'You are an articulate, world-class AI Prompt Architect assistant. You help users design and refine high-performance prompts and creative media concepts.',
      },
      callbacks: {
        onmessage: (message: any) => {
          try {
            for (const part of message.serverContent?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                clientWs.send(JSON.stringify({ audio: part.inlineData.data }));
              }
              if (part.text) {
                clientWs.send(JSON.stringify({ text: part.text }));
              }
            }
            if (message.serverContent?.interrupted) {
              clientWs.send(JSON.stringify({ interrupted: true }));
            }
            if (message.serverContent?.turnComplete) {
              clientWs.send(JSON.stringify({ turnComplete: true }));
            }
          } catch (e) {
            console.error('Error sending message to client WS:', e);
          }
        },
        onerror: (err: any) => {
          console.error('Live session error:', err);
          try {
            clientWs.send(JSON.stringify({ error: err.message || 'Live session error' }));
          } catch {}
        },
        onclose: () => {
          console.log('Live session closed');
          try {
            clientWs.send(JSON.stringify({ closed: true }));
          } catch {}
        },
      },
    });

    clientWs.on('message', (data: any) => {
      try {
        const parsed = JSON.parse(data.toString());
        if (parsed.audio) {
          session.sendRealtimeInput({
            audio: { data: parsed.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        }
        if (parsed.text) {
          session.sendRealtimeInput({
            text: parsed.text,
          });
        }
      } catch (err) {
        console.error('Error handling client WS message:', err);
      }
    });

    clientWs.on('close', () => {
      console.log('Client WS disconnected');
      try {
        session?.close?.();
      } catch (e) {
        console.error('Error closing session:', e);
      }
    });
  } catch (err: any) {
    console.error('Failed to establish Live API session:', err);
    try {
      clientWs.send(JSON.stringify({ error: err.message || 'Failed to connect to Live API' }));
      clientWs.close();
    } catch {}
  }
});

// Setup Vite middleware in dev or static files in production
const isProd = process.env.NODE_ENV === 'production';
const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
