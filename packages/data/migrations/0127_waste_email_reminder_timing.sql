-- +goose Up
ALTER TABLE public.waste_email_reminder_subscription_items
  ADD COLUMN lead_days smallint,
  ADD COLUMN reminder_local_time time(0) without time zone,
  ADD CONSTRAINT waste_email_reminder_subscription_items_timing_check CHECK (
    (lead_days IS NULL AND reminder_local_time IS NULL)
    OR (lead_days IS NOT NULL AND lead_days BETWEEN 0 AND 14
      AND reminder_local_time IS NOT NULL AND reminder_local_time < TIME '24:00'
      AND EXTRACT(SECOND FROM reminder_local_time) = 0)
  );

-- +goose Down
ALTER TABLE public.waste_email_reminder_subscription_items
  DROP CONSTRAINT waste_email_reminder_subscription_items_timing_check,
  DROP COLUMN reminder_local_time,
  DROP COLUMN lead_days;
