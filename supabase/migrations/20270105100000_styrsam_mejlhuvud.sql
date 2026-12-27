-- Alla mejl från Styrsam får samma brevhuvud som mejlet med inloggningskoden, så att man ser vem brevet kommer från
-- innan man läser det. Ramen läggs på när mejlet skickas, så att inget brev kan glömma den.

create function public.brev_ram(p_amne text, p_html text) returns text
language sql immutable set search_path = '' as $$
  select '<!doctype html><html lang="sv"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>'
    || public.brev_ren(p_amne) || '</title></head><body style="margin:0;padding:24px 20px;background:#ffffff">'
    || '<p style="font-family:Avenir Next,Segoe UI,Helvetica Neue,Arial,sans-serif;font-weight:600;font-size:20px;line-height:1.3;color:#161B24;max-width:560px;margin:0 0 24px;padding-bottom:10px;border-bottom:2px solid #A8823A">Styrsam</p>'
    || p_html || '</body></html>'
$$;
revoke all on function public.brev_ram(text, text) from public, anon, authenticated;

-- Knappen har samma färg som i appen, och står i en tabellcell så att den ser ut som en knapp också i Outlook.
create or replace function public.brev_lank() returns text
language sql stable security definer set search_path = '' as $$
  select '<table role="presentation" cellpadding="0" cellspacing="0" style="margin:28px 0"><tr><td style="background:#161B24;border-radius:8px;padding:14px 22px"><a href="' || public.brev_ren(varde)
      || '" style="color:#ffffff;text-decoration:none;font-size:18px">Öppna Styrsam</a></td></tr></table>'
      || '<p style="font-size:16px;color:#525A66">Fungerar inte knappen går du till ' || public.brev_ren(varde) || '</p>'
  from public.brev_installningar where nyckel = 'app_adress'
$$;

create or replace function public.brev_skicka(p_epost text, p_namn text, p_amne text, p_html text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_nyckel text;
  v_fran text := (select varde from public.brev_installningar where nyckel = 'avsandare_epost');
  v_fran_namn text := (select varde from public.brev_installningar where nyckel = 'avsandare_namn');
begin
  if v_fran is null or p_epost is null then return false; end if;
  if not exists (select 1 from pg_catalog.pg_proc pr join pg_catalog.pg_namespace ns on ns.oid = pr.pronamespace
                 where ns.nspname = 'net' and pr.proname = 'http_post') then
    return false;
  end if;
  if pg_catalog.to_regclass('vault.decrypted_secrets') is null then return false; end if;
  execute 'select decrypted_secret from vault.decrypted_secrets where name = $1 limit 1' into v_nyckel using 'brevo_api_key';
  if v_nyckel is null or length(trim(v_nyckel)) = 0 then return false; end if;
  execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 8000)'
    using 'https://api.brevo.com/v3/smtp/email',
      jsonb_build_object(
        'sender', jsonb_build_object('name', coalesce(v_fran_namn, 'Styrsam'), 'email', v_fran),
        'to', jsonb_build_array(jsonb_build_object('email', p_epost, 'name', coalesce(nullif(trim(p_namn), ''), p_epost))),
        'subject', p_amne,
        'htmlContent', public.brev_ram(p_amne, p_html)),
      jsonb_build_object('api-key', trim(v_nyckel), 'content-type', 'application/json', 'accept', 'application/json');
  return true;
end $$;
