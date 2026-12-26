-- Run once on every database after `prisma db push`: the posts that were there before the board get
-- a place by their last change. Can be run again without harm.
UPDATE posts SET "boardRank" = extract(epoch from "updatedAt") * 1000 WHERE "boardRank" = 0;
