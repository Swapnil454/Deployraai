import AiUsage from '../models/AiUsage.js';

export const trackAiUsage = async (userId, projectId, feature, meta = {}) => {
  try {
    if (!userId || !feature) return;

    await AiUsage.create({
      userId,
      projectId: projectId || null,
      feature,
      model: meta?.model || undefined,
      tokensUsed: typeof meta?.tokensUsed === 'number' ? meta.tokensUsed : undefined,
      promptTokens: typeof meta?.promptTokens === 'number' ? meta.promptTokens : undefined,
      completionTokens: typeof meta?.completionTokens === 'number' ? meta.completionTokens : undefined,
    });
  } catch (error) {
    console.error(`[AI Tracker] Failed to log usage for ${feature}:`, error.message);
  }
};
