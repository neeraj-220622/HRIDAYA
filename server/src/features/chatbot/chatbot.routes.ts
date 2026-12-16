import { Router } from 'express';
import multer from 'multer';
import { authenticate, authorizeRoles } from '../../middleware/auth.middleware';
import { AppError } from '../../middleware/error.middleware';
import {
  postChatbotMessageController,
  postChatbotTranscribeController,
} from './chatbot.controller';
import { CHATBOT_ALLOWED_ROLES } from './chatbot.validator';

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/ogg',
  'audio/wav',
  'audio/x-wav',
  'audio/mpeg',
  'audio/mp3',
  'audio/mp4',
  'audio/m4a',
  'audio/aac',
]);

const audioUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
  },
  fileFilter: (_req, file, cb) => {
    const baseMime = String(file.mimetype || '')
      .split(';')[0]
      .trim()
      .toLowerCase();
    if (!ALLOWED_AUDIO_MIMES.has(baseMime)) {
      cb(
        new AppError(
          'Unsupported audio format. Use WebM, OGG, WAV, MP3, or M4A.',
          400,
          'CHATBOT_INVALID_AUDIO_TYPE'
        )
      );
      return;
    }
    cb(null, true);
  },
});

const router = Router();

router.use(authenticate, authorizeRoles(...CHATBOT_ALLOWED_ROLES));

router.post('/message', postChatbotMessageController);
router.post(
  '/transcribe',
  audioUpload.single('audio'),
  postChatbotTranscribeController
);

export default router;
