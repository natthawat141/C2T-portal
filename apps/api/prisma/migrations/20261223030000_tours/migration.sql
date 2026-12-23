CREATE TABLE "TourProgress" (
  "surface" TEXT NOT NULL, "cohort" TEXT NOT NULL, "actor" TEXT NOT NULL,
  "role" TEXT NOT NULL, "topic" TEXT NOT NULL, "step" INTEGER NOT NULL,
  "state" TEXT NOT NULL, "completed" BOOLEAN NOT NULL DEFAULT false,
  "updatedAt" DATETIME NOT NULL,
  PRIMARY KEY ("surface", "cohort", "actor", "role", "topic")
);
CREATE INDEX "TourProgress_cohort_surface_topic_idx" ON "TourProgress"("cohort", "surface", "topic");
