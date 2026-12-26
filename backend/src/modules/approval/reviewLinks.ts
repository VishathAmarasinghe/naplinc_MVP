import crypto from 'crypto';
import prisma from '../../shared/database/prisma';
import { appUrl } from '../../shared/mail';
import { sha256 } from '../../shared/security/secrets';
import { DAY_MS, LINK_DAYS } from './approvalRules';

/** A new link for one email. The token is in the answer only; the database keeps its hash. */
export async function createReviewLink(reviewerId: string): Promise<string> {
  const token = crypto.randomBytes(32).toString('hex');
  await prisma.reviewLink.create({
    data: { reviewerId, tokenHash: sha256(token), expiresAt: new Date(Date.now() + LINK_DAYS * DAY_MS) },
  });
  return appUrl(`/review/${token}`);
}

/** The link with its reviewer and round, or null for anything that is not a known token. */
export async function findReviewLink(token: unknown) {
  if (typeof token !== 'string' || !/^[0-9a-f]{64}$/.test(token)) return null;
  return prisma.reviewLink.findUnique({
    where: { tokenHash: sha256(token) },
    include: { reviewer: { include: { round: true } } },
  });
}
