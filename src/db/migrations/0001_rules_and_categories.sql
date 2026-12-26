-- Bump version and updated_at on each edit, so conflicts can be detected.
CREATE FUNCTION touch_versioned() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.version := OLD.version + 1;
  NEW.updated_at := clock_timestamp();
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE FUNCTION touch_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := clock_timestamp();
  RETURN NEW;
END $$;
--> statement-breakpoint
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['trips','destinations','itineraries','itinerary_items','budgets','expenses'] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION touch_versioned()', t || '_touch', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['users','user_profiles','user_preferences','trip_members','trip_invitations'] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION touch_updated_at()', t || '_touch', t);
  END LOOP;
END $$;
--> statement-breakpoint
-- At commit, what people paid and what they owe must both equal the expense.
CREATE FUNCTION check_expense_balance() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  target uuid;
  total numeric;
  paid numeric;
  owed numeric;
BEGIN
  IF TG_TABLE_NAME = 'expenses' THEN
    target := NEW.id;
  ELSIF TG_OP = 'DELETE' THEN
    target := OLD.expense_id;
  ELSE
    target := NEW.expense_id;
  END IF;
  SELECT amount INTO total FROM expenses WHERE id = target;
  IF NOT FOUND THEN RETURN NULL; END IF;
  SELECT coalesce(sum(paid_amount), 0), coalesce(sum(owed_amount), 0)
    INTO paid, owed FROM expense_contributions WHERE expense_id = target;
  IF paid <> total OR owed <> total THEN
    RAISE EXCEPTION 'expense % does not balance: amount %, paid %, owed %', target, total, paid, owed
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END $$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER expenses_balance AFTER INSERT OR UPDATE OF amount ON expenses
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_expense_balance();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER expense_contributions_balance AFTER INSERT OR UPDATE OR DELETE ON expense_contributions
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_expense_balance();
--> statement-breakpoint
INSERT INTO expense_categories (slug, name) VALUES
  ('accommodation', 'Accommodation'),
  ('transportation', 'Transportation'),
  ('food', 'Food & drinks'),
  ('activities', 'Activities'),
  ('shopping', 'Shopping'),
  ('entertainment', 'Entertainment'),
  ('fees', 'Visas & fees'),
  ('other', 'Other');
