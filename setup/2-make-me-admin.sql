-- Run this once, after you have registered in LabWire with your own address.
-- Replace the address below first. It must show one row with is_admin = true.
update public.profiles
   set is_admin = true, status = 'approved', decided_at = now()
 where email = lower('YOUR-EMAIL@example.com')
returning email, status, is_admin;
