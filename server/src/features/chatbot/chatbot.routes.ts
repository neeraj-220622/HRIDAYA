import express, { Router } from 'express';
import { authenticate, authorizeRoles } from '../../middleware/auth.middleware';
import {
  getChatbotTtsHealthController,
  postChatbotMessageController,
  postChatbotTtsController,
} from './chatbot.controller';
import { CHATBOT_ALLOWED_ROLES } from './chatbot.validator';

const router = Router();

router.use(express.json({ limit: '64kb' }));
router.use(authenticate, authorizeRoles(...CHATBOT_ALLOWED_ROLES));

router.post('/message', postChatbotMessageController);
router.post('/tts', postChatbotTtsController);
router.get('/tts/health', getChatbotTtsHealthController);

export default router;
