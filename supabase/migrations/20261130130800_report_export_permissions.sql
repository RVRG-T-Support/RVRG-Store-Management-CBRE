insert into public.application_sections (section_key, section_name, display_order, is_active)
values ('reports_export_excel', 'Reports – Excel Download', 12, true),
       ('reports_export_pdf', 'Reports – PDF Download', 13, true)
on conflict (section_key) do nothing;

insert into public.user_permissions (user_id, section_key, is_allowed)
select id, 'reports_export_excel', true
from public.users_master
where is_active and upper(trim(role)) in ('STORE', 'STOREKEEPER')
on conflict (user_id, section_key) do nothing;
