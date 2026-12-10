-- CreateEnum
CREATE TYPE "GreenhouseBoardStatus" AS ENUM ('ok', 'not_found', 'error');

-- CreateTable
CREATE TABLE "greenhouse_boards" (
    "boardToken" TEXT NOT NULL,
    "status" "GreenhouseBoardStatus" NOT NULL,
    "jobCount" INTEGER,
    "checkedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "greenhouse_boards_pkey" PRIMARY KEY ("boardToken")
);
