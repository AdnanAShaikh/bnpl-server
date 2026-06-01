-- AlterTable
ALTER TABLE "AccessRole" ADD COLUMN     "isProtected" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "isProtected" BOOLEAN NOT NULL DEFAULT false;
