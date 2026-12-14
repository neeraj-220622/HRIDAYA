import { Request, Response } from 'express';
import { AppError } from '../../middleware/error.middleware';
import { asyncHandler } from '../../utils/asyncHandler';
import { generateChatbotReply } from './chatbot.service';
import { postChatbotMessageSchema } from './chatbot.validator';

export const postChatbotMessageController = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required.', 401);
    }

    const input = postChatbotMessageSchema.parse(req.body);
    const data = await generateChatbotReply({
      userId: req.user.id,
      role: req.user.role,
      input,
    });

    res.status(200).json({
      success: true,
      data,
    });
  }
);
