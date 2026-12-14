import { Router } from 'express';
import { authenticate, authorizeRoles } from '../../middleware/auth.middleware';
import { postChatbotMessageController } from './chatbot.controller';
import { CHATBOT_ALLOWED_ROLES } from './chatbot.validator';

const router = Router();

router.use(authenticate, authorizeRoles(...CHATBOT_ALLOWED_ROLES));

router.post('/message', postChatbotMessageController);

export default router;
