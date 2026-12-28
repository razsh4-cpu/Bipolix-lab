-- Additive only: optional web link on equipment, inventory items, tasks, activities and developments.
ALTER TABLE "Equipment" ADD COLUMN "link" TEXT;
ALTER TABLE "InventoryItem" ADD COLUMN "link" TEXT;
ALTER TABLE "Task" ADD COLUMN "link" TEXT;
ALTER TABLE "Activity" ADD COLUMN "link" TEXT;
ALTER TABLE "Development" ADD COLUMN "link" TEXT;
