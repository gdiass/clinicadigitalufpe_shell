-- Página de status: contagem diária por parte e incidentes.
CREATE TABLE "status_daily" (
    "componentId" TEXT NOT NULL,
    "part" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "okCount" INTEGER NOT NULL DEFAULT 0,
    "totalCount" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "status_daily_pkey" PRIMARY KEY ("componentId","part","day")
);

CREATE INDEX "status_daily_day_idx" ON "status_daily"("day");

CREATE TABLE "status_incidents" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "componentId" TEXT NOT NULL,
    "part" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL,
    "endedAt" TIMESTAMP(3),
    CONSTRAINT "status_incidents_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "status_incidents_endedAt_idx" ON "status_incidents"("endedAt");
CREATE INDEX "status_incidents_startedAt_idx" ON "status_incidents"("startedAt");
