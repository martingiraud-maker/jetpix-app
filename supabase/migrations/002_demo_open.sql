-- OPTIONNEL, démo publique uniquement : autorise l'écriture anonyme pour que la démo
-- fonctionne sans comptes. À NE PAS appliquer en production.
create policy "démo écriture stations" on stations for all to anon using (true) with check (true);
create policy "démo écriture registre" on aircraft for all to anon using (true) with check (true);
create policy "démo ajout prises" on captures for insert to anon with check (true);
create policy "démo lecture missions" on missions for select to anon using (true);
create policy "démo écriture missions" on missions for all to anon using (true) with check (true);
create policy "démo lecture kits" on kit_orders for select to anon using (true);
create policy "démo écriture kits" on kit_orders for all to anon using (true) with check (true);
