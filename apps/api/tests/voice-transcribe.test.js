import { describe, it, expect, vi, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import { createVoiceRouter } from '../src/modules/voice/voice.routes.js';

function createTestVoiceApp() {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.requestId = 'req-voice-test';
    next();
  });
  const authenticate = (req, _res, next) => {
    req.auth = { userId: '00000000-0000-4000-8000-000000000001', sessionId: 'sess-1' };
    next();
  };
  app.use(
    '/api/v1',
    createVoiceRouter({
      sequelize: {},
      env: { INTERNAL_AI_URL: 'http://127.0.0.1:8000', INTERNAL_AI_KEY: 'test-ai-key' },
      authenticate,
    })
  );
  return app;
}

describe('POST /api/v1/voice/transcribe', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('rejects invalid audio mimeType with 422 VALIDATION_ERROR', async () => {
    const app = createTestVoiceApp();
    const res = await request(app).post('/api/v1/voice/transcribe').send({
      audioBase64: 'SGVsbG8=',
      mimeType: 'text/plain',
      language: 'hi-IN',
    });
    expect(res.status).toBe(422);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('forwards valid audio payload to AI service and returns transcript', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        proposal_only: true,
        transcript: 'Aaj 500 rupaye kharch kiye',
        language: 'hi-IN',
        confidence: 0.94,
      }),
    });

    const app = createTestVoiceApp();
    const res = await request(app).post('/api/v1/voice/transcribe').send({
      audioBase64: 'SGVsbG8=',
      mimeType: 'audio/webm',
      language: 'hi-IN',
    });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toEqual({
      transcript: 'Aaj 500 rupaye kharch kiye',
      language: 'hi-IN',
      confidence: 0.94,
    });
    expect(globalThis.fetch).toHaveBeenCalledWith(
      'http://127.0.0.1:8000/internal/v1/speech/transcribe',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ 'X-Internal-AI-Key': 'test-ai-key' }),
      })
    );
  });

  it('returns 503 SPEECH_PROVIDER_UNAVAILABLE when AI speech provider is unconfigured or offline', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 503,
    });

    const app = createTestVoiceApp();
    const res = await request(app).post('/api/v1/voice/transcribe').send({
      audioBase64: 'SGVsbG8=',
      mimeType: 'audio/mp4',
      language: 'en-IN',
    });

    expect(res.status).toBe(503);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('SPEECH_PROVIDER_UNAVAILABLE');
  });
});
