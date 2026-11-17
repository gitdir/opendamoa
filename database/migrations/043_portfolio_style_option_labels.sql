ALTER TABLE portfolio_style_options
  ADD UNIQUE KEY uq_portfolio_style_group_label (group_idx,label);
