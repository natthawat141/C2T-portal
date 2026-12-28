-- Keep legacy bytes readable until each object has passed read-back verification.
ALTER TABLE "OfficeFile"
  ALTER COLUMN body DROP NOT NULL,
  ADD COLUMN "objectKey" TEXT,
  ADD COLUMN "byteSize" INTEGER,
  ADD CONSTRAINT office_file_storage CHECK (
    (body IS NOT NULL AND "objectKey" IS NULL AND "byteSize" IS NULL)
    OR (body IS NULL AND "objectKey" IS NOT NULL AND "objectKey" ~ '^object:v1:[0-9a-f]{64}$'
        AND "byteSize" IS NOT NULL AND "byteSize" > 0)
  );
