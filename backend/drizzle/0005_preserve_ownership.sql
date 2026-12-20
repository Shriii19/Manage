-- Check at commit so an ownership transfer can update both membership rows.
-- Cascading removal of an entire team is allowed. Removing its only owner isn't.
CREATE FUNCTION public.check_team_owner() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.role = 'owner'
     AND EXISTS (SELECT 1 FROM public.teams WHERE id = OLD.team_id)
     AND NOT EXISTS (SELECT 1 FROM public.team_members WHERE team_id = OLD.team_id AND role = 'owner')
  THEN
    RAISE EXCEPTION 'Transfer ownership or delete the team first' USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER require_team_owner
AFTER DELETE OR UPDATE ON public.team_members
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION public.check_team_owner();
