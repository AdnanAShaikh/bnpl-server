-- AlterTable: cast enum columns to TEXT instead of drop/recreate
ALTER TABLE "Product"
  ALTER COLUMN "status"   TYPE TEXT,
  ALTER COLUMN "termType" TYPE TEXT;

-- Set defaults
ALTER TABLE "Product"
  ALTER COLUMN "status"   SET DEFAULT 'Active',
  ALTER COLUMN "termType" SET DEFAULT 'Monthly';

-- DropEnum
DROP TYPE IF EXISTS "Status";
DROP TYPE IF EXISTS "TermType";