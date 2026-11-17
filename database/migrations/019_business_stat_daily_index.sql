ALTER TABLE business_stat_events
  ADD KEY ix_business_stat_events_business_type_time (business_idx, event_type, occurred_at);
