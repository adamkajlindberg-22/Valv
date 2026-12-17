-- Foten i påminnelsemejlen lovade att Styrsam aldrig ber om betalningar i ett mejl. Men föreningens egen faktura
-- från Styrsam kan komma med mejl, så löftet gällde inte. Foten säger nu det som alltid gäller.
create or replace function public.brev_fot() returns text
language sql stable security definer set search_path = '' as $$
  select '<p style="font-size:16px;color:#555">Styrsam ber aldrig om koder eller lösenord i ett mejl, och byter aldrig sitt bankgiro i ett mejl. '
      || 'Du kan alltid öppna Styrsam som vanligt i stället för att använda länken.</p>'
      || '<p style="font-size:16px;color:#555">Vill du inte ha de här mejlen stänger du av dem under Meny i Styrsam.</p>'
$$;
