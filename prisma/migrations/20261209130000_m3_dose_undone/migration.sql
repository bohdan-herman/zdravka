-- M3: undo of a dose record (US-06). Dose events stay append-only; an undo is
-- a new event with status `undone` that returns the slot to open, so the
-- history keeps both the mistaken record and its undo.
-- AlterEnum
ALTER TYPE "public"."dose_status" ADD VALUE 'undone';
