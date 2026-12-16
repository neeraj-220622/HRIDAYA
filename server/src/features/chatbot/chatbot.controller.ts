import { Request, Response } from 'express';
import { AppError } from '../../middleware/error.middleware';
import { asyncHandler } from '../../utils/asyncHandler';
import {
  ChatbotProviderAppError,
  generateChatbotReply,
  transcribeChatbotAudio,
} from './chatbot.service';
import {
  FormMetaPayload,
  getFormDefinitionForRole,
} from './chatbot.formRegistry';
import { chatbotLanguageSchema } from './chatbot.language';
import {
  getAllowedRoutesForRole,
  postChatbotMessageSchema,
} from './chatbot.validator';

export const postChatbotMessageController = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required.', 401);
    }

    const parsedInput = postChatbotMessageSchema.parse(req.body);
    const context = parsedInput.context;
    let safeContext: typeof parsedInput.context = context
      ? {
          ...context,
          descriptionDraft: undefined,
          currentRoute:
            context.currentRoute &&
            getAllowedRoutesForRole(req.user.role).includes(context.currentRoute)
              ? context.currentRoute
              : undefined,
          conversationFormActive: Boolean(
            context.conversationFormActive && context.activeFormId
          ),
        }
      : undefined;

    if (context?.activeFormId) {
      const form = getFormDefinitionForRole(context.activeFormId, req.user.role);
      if (!form) {
        throw new AppError(
          'That form is not available for your account.',
          400,
          'CHATBOT_INVALID_FORM'
        );
      }
      const formValues = context.formValues ?? {};
      const suppliedFields = Object.keys(formValues);
      if (
        suppliedFields.some(
          (field) => !form.fields.some((definition) => definition.id === field)
        )
      ) {
        throw new AppError(
          'The form context contains an unrecognized field.',
          400,
          'CHATBOT_INVALID_CONTEXT'
        );
      }
      const formMeta = context.formMeta as FormMetaPayload | undefined;
      const safeValues: Record<string, string | number | boolean | null> = {};
      for (const [field, value] of Object.entries(formValues)) {
        const definition = form.fields.find((item) => item.id === field)!;
        if (value === null || value === '') continue;
        if (
          definition.type === 'number' &&
          typeof value === 'number' &&
          Number.isFinite(value) &&
          (definition.min === undefined || value >= definition.min)
        ) {
          safeValues[field] = value;
        } else if (definition.type === 'boolean' && typeof value === 'boolean') {
          safeValues[field] = value;
        } else if (
          definition.type === 'enum' &&
          typeof value === 'string' &&
          definition.options?.includes(value)
        ) {
          safeValues[field] = value;
        } else if (
          definition.type === 'date' &&
          typeof value === 'string' &&
          /^\d{4}-\d{2}-\d{2}$/.test(value)
        ) {
          safeValues[field] = value;
        } else if (
          definition.type === 'datetime' &&
          typeof value === 'string' &&
          /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(value)
        ) {
          safeValues[field] = value;
        } else if (
          definition.type === 'time' &&
          typeof value === 'string' &&
          /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
        ) {
          safeValues[field] = value;
        } else if (definition.type === 'file' && typeof value === 'string') {
          safeValues[field] = value.slice(0, 120);
        } else if (
          definition.type === 'string' &&
          typeof value === 'string' &&
          value.length <= (definition.maxLength ?? 1500)
        ) {
          safeValues[field] = value;
        }
      }

      const manuallyEditedFields = context.manuallyEditedFields ?? [];
      if (
        manuallyEditedFields.some(
          (field) => !form.fields.some((definition) => definition.id === field)
        )
      ) {
        throw new AppError(
          'The manual edit list contains an unrecognized field.',
          400,
          'CHATBOT_INVALID_CONTEXT'
        );
      }

      safeContext = {
        ...context,
        descriptionDraft:
          context.descriptionDraft &&
          context.descriptionDraft.formId === form.formId &&
          form.fields.some(
            (field) =>
              field.id === context.descriptionDraft!.field &&
              field.semantic === 'description'
          )
            ? context.descriptionDraft
            : undefined,
        conversationFormActive: Boolean(
          context.conversationFormActive && context.activeFormId
        ),
        formValues: safeValues,
        formMeta,
        currentRoute:
          context.currentRoute &&
          getAllowedRoutesForRole(req.user.role).includes(context.currentRoute)
            ? context.currentRoute
            : undefined,
      };
    } else if (Object.keys(context?.formValues ?? {}).length > 0) {
      throw new AppError(
        'Form values require a registered active form.',
        400,
        'CHATBOT_INVALID_CONTEXT'
      );
    }

    const input = { ...parsedInput, context: safeContext };
    try {
      const data = await generateChatbotReply({
        userId: req.user.id,
        role: req.user.role,
        input,
      });

      res.status(200).json({
        success: true,
        data,
      });
    } catch (error) {
      if (error instanceof ChatbotProviderAppError) {
        res.status(error.statusCode).json({
          success: false,
          code: error.code,
          message: error.message,
          diagnostics: error.diagnostics,
        });
        return;
      }
      throw error;
    }
  }
);

export const postChatbotTranscribeController = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required.', 401);
    }

    const file = (req as Request & { file?: Express.Multer.File }).file;
    if (!file || !file.buffer || file.buffer.length === 0) {
      throw new AppError(
        'Audio recording file is required for transcription.',
        400,
        'CHATBOT_AUDIO_REQUIRED'
      );
    }

    const rawLang = String((req.body as { language?: string } | undefined)?.language ?? 'te');
    const normalizedLang = rawLang.slice(0, 2).toLowerCase();
    const language = chatbotLanguageSchema.parse(
      normalizedLang === 'te' || normalizedLang === 'hi' || normalizedLang === 'en'
        ? normalizedLang
        : 'en'
    );

    try {
      const result = await transcribeChatbotAudio({
        userId: req.user.id,
        audioBuffer: file.buffer,
        mimeType: file.mimetype,
        fileName: file.originalname || 'speech.webm',
        language,
      });

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      if (error instanceof ChatbotProviderAppError) {
        res.status(error.statusCode).json({
          success: false,
          code: error.code,
          message: error.message,
          diagnostics: error.diagnostics,
        });
        return;
      }
      throw error;
    }
  }
);
