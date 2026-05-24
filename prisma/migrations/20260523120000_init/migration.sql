-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "SessionStatus" AS ENUM ('WAITING', 'READY', 'COMPLETED', 'CLOSED');

-- CreateEnum
CREATE TYPE "SwipeDecision" AS ENUM ('LIKE', 'DISLIKE');

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "inviteCode" TEXT NOT NULL,
    "status" "SessionStatus" NOT NULL DEFAULT 'WAITING',
    "finalMovieId" TEXT,
    "movieFeedNextTmdbPage" INTEGER NOT NULL DEFAULT 1,
    "movieFeedTmdbExhausted" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Participant" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "isCreator" BOOLEAN NOT NULL DEFAULT false,
    "leftAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Participant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SessionPreference" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "participantId" TEXT NOT NULL,
    "genreIds" INTEGER[],
    "excludedGenreIds" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "minRating" DOUBLE PRECISION,
    "releaseYearFrom" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SessionPreference_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Movie" (
    "id" TEXT NOT NULL,
    "poiskinoId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "originalTitle" TEXT,
    "description" TEXT,
    "posterUrl" TEXT,
    "rating" DOUBLE PRECISION,
    "releaseYear" INTEGER,
    "durationMinutes" INTEGER,
    "genreIds" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "genres" TEXT[],
    "payload" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Movie_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ParticipantMovieCursor" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "participantId" TEXT NOT NULL,
    "currentMovieId" TEXT,
    "tmdbPage" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ParticipantMovieCursor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SessionDeckMovie" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "movieId" TEXT NOT NULL,
    "rank" INTEGER NOT NULL,
    "score" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SessionDeckMovie_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Swipe" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "participantId" TEXT NOT NULL,
    "movieId" TEXT NOT NULL,
    "decision" "SwipeDecision" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Swipe_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Session_inviteCode_key" ON "Session"("inviteCode");

-- CreateIndex
CREATE INDEX "Session_status_idx" ON "Session"("status");

-- CreateIndex
CREATE UNIQUE INDEX "Participant_tokenHash_key" ON "Participant"("tokenHash");

-- CreateIndex
CREATE INDEX "Participant_sessionId_idx" ON "Participant"("sessionId");

-- CreateIndex
CREATE INDEX "Participant_sessionId_leftAt_idx" ON "Participant"("sessionId", "leftAt");

-- CreateIndex
CREATE INDEX "Participant_sessionId_isCreator_idx" ON "Participant"("sessionId", "isCreator");

-- CreateIndex
CREATE UNIQUE INDEX "SessionPreference_participantId_key" ON "SessionPreference"("participantId");

-- CreateIndex
CREATE INDEX "SessionPreference_sessionId_idx" ON "SessionPreference"("sessionId");

-- CreateIndex
CREATE UNIQUE INDEX "Movie_poiskinoId_key" ON "Movie"("poiskinoId");

-- CreateIndex
CREATE INDEX "Movie_rating_idx" ON "Movie"("rating");

-- CreateIndex
CREATE INDEX "Movie_releaseYear_idx" ON "Movie"("releaseYear");

-- CreateIndex
CREATE UNIQUE INDEX "ParticipantMovieCursor_participantId_key" ON "ParticipantMovieCursor"("participantId");

-- CreateIndex
CREATE INDEX "ParticipantMovieCursor_sessionId_idx" ON "ParticipantMovieCursor"("sessionId");

-- CreateIndex
CREATE INDEX "ParticipantMovieCursor_sessionId_participantId_idx" ON "ParticipantMovieCursor"("sessionId", "participantId");

-- CreateIndex
CREATE INDEX "SessionDeckMovie_sessionId_rank_idx" ON "SessionDeckMovie"("sessionId", "rank");

-- CreateIndex
CREATE UNIQUE INDEX "SessionDeckMovie_sessionId_movieId_key" ON "SessionDeckMovie"("sessionId", "movieId");

-- CreateIndex
CREATE UNIQUE INDEX "SessionDeckMovie_sessionId_rank_key" ON "SessionDeckMovie"("sessionId", "rank");

-- CreateIndex
CREATE INDEX "Swipe_sessionId_movieId_decision_idx" ON "Swipe"("sessionId", "movieId", "decision");

-- CreateIndex
CREATE UNIQUE INDEX "Swipe_sessionId_participantId_movieId_key" ON "Swipe"("sessionId", "participantId", "movieId");

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_finalMovieId_fkey" FOREIGN KEY ("finalMovieId") REFERENCES "Movie"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Participant" ADD CONSTRAINT "Participant_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SessionPreference" ADD CONSTRAINT "SessionPreference_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SessionPreference" ADD CONSTRAINT "SessionPreference_participantId_fkey" FOREIGN KEY ("participantId") REFERENCES "Participant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ParticipantMovieCursor" ADD CONSTRAINT "ParticipantMovieCursor_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ParticipantMovieCursor" ADD CONSTRAINT "ParticipantMovieCursor_participantId_fkey" FOREIGN KEY ("participantId") REFERENCES "Participant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ParticipantMovieCursor" ADD CONSTRAINT "ParticipantMovieCursor_currentMovieId_fkey" FOREIGN KEY ("currentMovieId") REFERENCES "Movie"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SessionDeckMovie" ADD CONSTRAINT "SessionDeckMovie_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SessionDeckMovie" ADD CONSTRAINT "SessionDeckMovie_movieId_fkey" FOREIGN KEY ("movieId") REFERENCES "Movie"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Swipe" ADD CONSTRAINT "Swipe_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Swipe" ADD CONSTRAINT "Swipe_participantId_fkey" FOREIGN KEY ("participantId") REFERENCES "Participant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Swipe" ADD CONSTRAINT "Swipe_movieId_fkey" FOREIGN KEY ("movieId") REFERENCES "Movie"("id") ON DELETE CASCADE ON UPDATE CASCADE;
