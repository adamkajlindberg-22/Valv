-- Testförening för att prova Valv på riktigt, med påhittade leverantörer och fakturor.
-- 1. Skapa din användare i Supabase: Authentication, Users, Add user.
-- 2. Kör filen i SQL-redigeraren i Supabase. Finns bara en användare väljs den. Finns flera,
--    kör först: set valv.epost = 'din@adress.se';
-- Du blir kassör i "Brf Testlinden". Anna Testsson är en påhittad ledamot som redan har attesterat en faktura.
-- Kör aldrig den här filen i en databas med riktiga föreningar.
do $$
declare
  epost text := nullif(current_setting('valv.epost', true), '');
  uid uuid;
  jag uuid;
  anna uuid;
  f uuid;
  stad uuid;
  energi uuid;
  hiss uuid;
  el uuid;
begin
  if epost is null then
    -- Ingen adress angiven: ta den enda användaren, om det bara finns en.
    if (select count(*) from auth.users) <> 1 then
      raise exception 'Det finns % användare. Skriv först: set valv.epost = ''din@adress.se'';', (select count(*) from auth.users);
    end if;
    select id, email into uid, epost from auth.users;
  else
    select id into uid from auth.users where lower(email) = lower(epost);
  end if;
  if uid is null then
    raise exception 'Hittar ingen användare med adressen %. Skapa användaren under Authentication i Supabase först.', epost;
  end if;
  if exists (select 1 from public.foreningar where orgnr = '769699-0001') then
    raise exception 'Testföreningen finns redan. Ta bort Brf Testlinden först om du vill börja om.';
  end if;

  insert into public.personer (auth_user_id, namn, epost, inloggningssatt)
    values (uid, initcap(split_part(split_part(epost, '@', 1), '.', 1)), epost, 'epostkod')
    on conflict (auth_user_id) do update set epost = excluded.epost
    returning id into jag;
  insert into public.personer (namn, inloggningssatt) values ('Anna Testsson', 'epostkod') returning id into anna;

  insert into public.foreningar (namn, orgnr, typ, verifierad) values ('Brf Testlinden', '769699-0001', 'brf', now()) returning id into f;
  insert into public.roller (forening_id, person_id, roll, firmatecknare, mandat_fran) values
    (f, jag, 'kassor', true, current_date - 200),
    (f, anna, 'ledamot', true, current_date - 200);
  insert into public.attestordning (forening_id, grans, beslutad) values (f, 25000, current_date - 200);

  -- Leverantörerna och deras kända bankgiron läggs in av servern.
  insert into public.leverantorer (forening_id, namn, orgnr, bankgiro) values (f, 'Testgrens Fastighetsservice', '556600-0001', '111-2222') returning id into stad;
  insert into public.leverantorer (forening_id, namn, orgnr, bankgiro) values (f, 'Testström Energi', '556600-0002', '333-4444') returning id into energi;
  insert into public.leverantorer (forening_id, namn, orgnr, bankgiro) values (f, 'Testkraft Hiss AB', '556600-0003', '274-8810') returning id into hiss;
  insert into public.leverantorer (forening_id, namn, orgnr, bankgiro) values (f, 'Testlumen El AB', '556600-0004', '555-6666') returning id into el;

  -- Fakturorna kommer från förvaltarens system. Databasen sätter själv status.
  insert into public.fakturor (forening_id, leverantor_id, fakturanummer, belopp, bankgiro, forfaller) values
    (f, stad, 'T-1001', 18750, '111-2222', current_date + 4),
    (f, energi, 'T-1002', 16220, '333-4444', current_date + 10),
    (f, hiss, 'T-1003', 9400, '5512-0937', current_date + 12),   -- nytt bankgiro: spärras
    (f, el, 'T-1004', 46250, '555-6666', current_date + 14);    -- över gränsen: två attester
  insert into public.attester (forening_id, faktura_id, person_id)
    select f, id, anna from public.fakturor where forening_id = f and fakturanummer = 'T-1004';

  raise notice 'Klart. Logga in i Valv med din e-post och öppna Attest.';
end $$;
