import { randomUUID } from 'node:crypto';
import { Request, Response } from 'express';
import { AppError } from '../../middleware/error.middleware';
import { asyncHandler } from '../../utils/asyncHandler';
import { generateChatbotReply } from './chatbot.service';
import { postChatbotMessageSchema, postTtsSchema } from './chatbot.validator';
import { checkMithiTtsHealth, synthesizeSpeechWithCharvi } from './tts.service';

export const postChatbotMessageController = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required.', 401);
    }

    const requestId = randomUUID().slice(0, 8);
    const input = postChatbotMessageSchema.parse(req.body);
    const data = await generateChatbotReply({
      requestId,
      userId: req.user.id,
      role: req.user.role,
      input,
    });

    res.setHeader('X-Chatbot-Request-Id', requestId);
    res.status(200).json({
      success: true,
      data,
    });
  }
);

export const postChatbotTtsController = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required.', 401);
    }

    const input = postTtsSchema.parse(req.body);
    const { audioBuffer, contentType, ttsMs } = await synthesizeSpeechWithCharvi({
      userId: req.user.id,
      text: input.text,
      language: input.language,
    });

    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Length', String(audioBuffer.length));
    res.setHeader('X-TTS-Ms', String(ttsMs));
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).send(audioBuffer);
  }
);

export const getChatbotTtsHealthController = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required.', 401);
    }

    const status = await checkMithiTtsHealth();
    res.status(200).json({
      success: true,
      data: status,
    });
  }
);
