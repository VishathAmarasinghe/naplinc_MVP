import { Router } from 'express';
import { authenticate } from '../auth/auth.middleware';
import { connectedAccountsController } from '../connectedAccounts/connectedAccounts.controller';
import { workspaceImageUploadMiddleware } from '../../shared/uploads/workspaceImageUpload';
import { workspaceAssetUploadMiddleware } from '../../shared/uploads/workspaceAssetUpload';
import { requireAction } from './requireAction';
import { workspacesController } from './workspaces.controller';
import { postGenerationController } from '../postGeneration/postGeneration.controller';
import { approvalSettingsRoutes } from '../approval/approvalSettings.routes';
import { postsRoutes } from '../posts/posts.routes';
import { statusesRoutes } from '../statuses/statuses.routes';
import canvasProjectsRoutes from '../canvasProjects/canvasProjects.routes';
import { canvasTemplatesRoutes } from '../canvasTemplates/canvasTemplates.routes';
import { workspaceUploadsController } from '../workspaceUploads/workspaceUploads.controller';
import { workspaceBrandKitsRoutes } from '../workspaceBrandKits/workspaceBrandKits.routes';
import { contentPlanningRoutes } from '../contentPlanning/contentPlanning.routes';
import contentRepurposeRoutes from '../contentRepurpose/contentRepurpose.routes';
import { ghostwriterController } from '../ghostwriter/ghostwriter.controller';
import { ideationChatController } from '../ideationChat/ideationChat.controller';

const router = Router();

/** Public: LinkedIn redirects here after member authorization (signed state). */
router.get('/linkedin/oauth/callback', (req, res) =>
  connectedAccountsController.linkedInOAuthCallback(req, res)
);

router.use(authenticate);

router.get('/', (req, res) => workspacesController.list(req, res));
router.patch('/me/active', (req, res) => workspacesController.setActive(req, res));
router.post('/invites/accept', (req, res) => workspacesController.acceptInvite(req, res));
router.post('/upload-image', workspaceImageUploadMiddleware, (req, res) =>
  workspacesController.uploadWorkspaceImage(req, res)
);
router.post('/', (req, res) => workspacesController.create(req, res));

/** Working areas: every method needs the right to create content, and is checked before uploads and AI calls. */
for (const area of [
  'ghostwriter',
  'ideation-chat',
  'post-generation-runs',
  'content-plans',
  'content-repurpose',
  'canvas-projects',
  'canvas-templates',
]) {
  router.use(`/:workspaceId/${area}`, requireAction('content.create'));
}

router.get('/:workspaceId/members', requireAction('workspace.read'), (req, res) =>
  workspacesController.members(req, res)
);
router.get('/:workspaceId/uploads', requireAction('workspace.read'), (req, res) =>
  workspaceUploadsController.list(req, res)
);
router.post(
  '/:workspaceId/uploads',
  requireAction('content.create'),
  workspaceAssetUploadMiddleware,
  (req, res) => workspaceUploadsController.upload(req, res)
);
router.post('/:workspaceId/invites', (req, res) => workspacesController.invite(req, res));
router.patch('/:workspaceId/members/:memberId', (req, res) => workspacesController.patchMember(req, res));
router.post('/:workspaceId/members/:memberId/deactivate', (req, res) =>
  workspacesController.deactivateMember(req, res)
);

router.get('/:workspaceId/linkedin-connections', (req, res) => connectedAccountsController.list(req, res));
router.get('/:workspaceId/linkedin/oauth/start', (req, res) =>
  connectedAccountsController.startLinkedInOAuth(req, res)
);
router.delete('/:workspaceId/linkedin-connections/:connectionId', (req, res) =>
  connectedAccountsController.remove(req, res)
);

router.post('/:workspaceId/ghostwriter/sessions', (req, res) =>
  ghostwriterController.createSession(req, res)
);
router.get('/:workspaceId/ghostwriter/sessions/:sessionId', (req, res) =>
  ghostwriterController.getSession(req, res)
);
router.post('/:workspaceId/ghostwriter/sessions/:sessionId/core-idea', (req, res) =>
  ghostwriterController.submitCoreIdea(req, res)
);
router.post('/:workspaceId/ghostwriter/sessions/:sessionId/answers', (req, res) =>
  ghostwriterController.submitAnswer(req, res)
);
router.patch('/:workspaceId/ghostwriter/sessions/:sessionId/summary', (req, res) =>
  ghostwriterController.updateSummary(req, res)
);
router.post('/:workspaceId/ghostwriter/sessions/:sessionId/summary/regenerate', (req, res) =>
  ghostwriterController.regenerateSummary(req, res)
);
router.post('/:workspaceId/ghostwriter/sessions/:sessionId/generate', (req, res) =>
  ghostwriterController.generateDraft(req, res)
);
router.post('/:workspaceId/ghostwriter/sessions/:sessionId/back-to-questions', (req, res) =>
  ghostwriterController.backToQuestions(req, res)
);

router.post('/:workspaceId/ideation-chat/sessions', (req, res) =>
  ideationChatController.createSession(req, res)
);
router.get('/:workspaceId/ideation-chat/sessions/:sessionId', (req, res) =>
  ideationChatController.getSession(req, res)
);
router.post('/:workspaceId/ideation-chat/sessions/:sessionId/messages', (req, res) =>
  ideationChatController.sendMessage(req, res)
);
router.post('/:workspaceId/ideation-chat/sessions/:sessionId/messages/stream', (req, res) =>
  ideationChatController.streamSendMessage(req, res)
);
router.post('/:workspaceId/ideation-chat/sessions/:sessionId/prepare-summary', (req, res) =>
  ideationChatController.prepareSummary(req, res)
);
router.post('/:workspaceId/ideation-chat/sessions/:sessionId/generate', (req, res) =>
  ideationChatController.generateDraft(req, res)
);
router.post('/:workspaceId/ideation-chat/sessions/:sessionId/regenerate-into-run', (req, res) =>
  ideationChatController.regenerateIntoRun(req, res)
);

router.post('/:workspaceId/post-generation-runs/stream', (req, res) =>
  postGenerationController.createStream(req, res)
);
router.post(
  '/:workspaceId/post-generation-runs/:runId/quality-review/remediate',
  (req, res) => postGenerationController.remediateQualityReview(req, res)
);
router.post('/:workspaceId/post-generation-runs/:runId/quality-review', (req, res) =>
  postGenerationController.scoreQualityReview(req, res)
);
router.post('/:workspaceId/post-generation-runs', (req, res) => postGenerationController.create(req, res));
router.get('/:workspaceId/post-generation-runs', (req, res) => postGenerationController.list(req, res));
router.get('/:workspaceId/post-generation-runs/:runId', (req, res) => postGenerationController.get(req, res));
router.use('/:workspaceId/posts', postsRoutes);
router.use('/:workspaceId/approval-settings', approvalSettingsRoutes);
router.use('/:workspaceId/statuses', statusesRoutes);
router.use('/:workspaceId/canvas-projects', canvasProjectsRoutes);
router.use('/:workspaceId/canvas-templates', canvasTemplatesRoutes);
router.use('/:workspaceId/brand-kits', workspaceBrandKitsRoutes);
router.use('/:workspaceId/content-plans', contentPlanningRoutes);
router.use('/:workspaceId/content-repurpose', contentRepurposeRoutes);

router.patch('/:workspaceId', (req, res) => workspacesController.update(req, res));
router.delete('/:workspaceId', (req, res) => workspacesController.remove(req, res));

export default router;
