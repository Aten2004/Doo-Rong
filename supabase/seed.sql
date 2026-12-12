-- ════════════════════════════════════════════════════════════════════════════
-- DOO RONG (ดูโรง) — 9 Reference Auditoriums (Exact Order)
-- Mirrors src/lib/seed-rangsit.ts.
-- TODO: Replace placeholder brand / branch / theater names with official names.
-- ════════════════════════════════════════════════════════════════════════════

insert into public.cinema_chains (id, slug, display_name, placeholder_note) values
  ('00000000-0000-4000-8000-000000000001', 'cineplex-th', 'CinePlex TH (Template A)',
   'White-label placeholder — not affiliated with any cinema brand.')
on conflict (id) do update set display_name = excluded.display_name;

insert into public.branches (id, chain_id, slug, display_name, location_area, placeholder_note, is_active) values
  ('00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-000000000001', 'rangsit-01',
   'Rangsit Flagship Complex (Ref: Rangsit-01)', 'Rangsit, Pathum Thani',
   'Layout modeled on the 9 reference auditorium layouts.', true)
on conflict (id) do update set display_name = excluded.display_name, placeholder_note = excluded.placeholder_note;

delete from public.auditoriums
where branch_id = '00000000-0000-4000-8000-000000000101'
  and id not in ('00000000-0000-4000-8000-000000001101', '00000000-0000-4000-8000-000000001102', '00000000-0000-4000-8000-000000001004', '00000000-0000-4000-8000-000000001007', '00000000-0000-4000-8000-000000001008', '00000000-0000-4000-8000-000000001009', '00000000-0000-4000-8000-000000001010', '00000000-0000-4000-8000-000000001014', '00000000-0000-4000-8000-000000001015');

insert into public.auditoriums (
  id, branch_id, code, display_name, screen_type, screen_width_m, screen_height_m,
  screen_curve_radius_m, distance_to_first_row_m, row_pitch_m, riser_height_m,
  glb_model_url, model_config_json, seat_layout_json, sort_order
) values (
  '00000000-0000-4000-8000-000000001101', '00000000-0000-4000-8000-000000000101', 'IMAX', 'IMAX Laser Ref (Ref: IMAX)', 'giant',
  20.3, 10.7, 28,
  4.8, 1.08, 0.48,
  null, null, '{"aisleWidthM":1.5,"sideAisleWidthM":1.3,"screenBottomM":0.65,"flatFrontRows":1,"backSpaceM":1.8,"idealFovDeg":64,"acousticCenter":[0,15.2],"zones":{"normal":{"labelTh":"ที่นั่งปกติ","labelEn":"Normal"},"honeymoon":{"labelTh":"ฮันนีมูน","labelEn":"Honeymoon"},"double_sofa":{"labelTh":"ดับเบิลโซฟา (คู่)","labelEn":"Double Sofa"},"premium":{"labelTh":"พรีเมียม","labelEn":"Premium"},"opera":{"labelTh":"โอเปร่าแชร์ (VIP)","labelEn":"Opera Chair"}},"rows":[{"label":"O","zone":"normal","blocks":[11,11]},{"label":"N","zone":"normal","blocks":[13,13]},{"label":"M","zone":"normal","blocks":[15,15]},{"label":"L","zone":"normal","blocks":[16,16]},{"label":"K","zone":"normal","blocks":[16,16]},{"label":"J","zone":"normal","blocks":[16,16]},{"label":"I","zone":"normal","blocks":[16,16]},{"label":"H","zone":"normal","blocks":[16,16]},{"label":"G","zone":"normal","blocks":[16,16],"gapBeforeM":1.45},{"label":"F","zone":"normal","blocks":[16,16]},{"label":"E","zone":"normal","blocks":[16,16]},{"label":"D","zone":"normal","blocks":[16,16]},{"label":"C","zone":"premium","blocks":[15,15]},{"label":"B","zone":"premium","blocks":[15,15]},{"label":"A","zone":"premium","blocks":[15,15]},{"label":"VP","zone":"opera","blocks":[2,2,2,2,2,2,2,2,2,2],"gapBeforeM":0.9,"pitchM":1.75,"seatWidthM":0.72,"blockGapM":0.56}]}'::jsonb, 1
) on conflict (id) do update set
  code = excluded.code,
  display_name = excluded.display_name,
  screen_type = excluded.screen_type,
  screen_width_m = excluded.screen_width_m,
  screen_height_m = excluded.screen_height_m,
  screen_curve_radius_m = excluded.screen_curve_radius_m,
  distance_to_first_row_m = excluded.distance_to_first_row_m,
  row_pitch_m = excluded.row_pitch_m,
  riser_height_m = excluded.riser_height_m,
  seat_layout_json = excluded.seat_layout_json,
  sort_order = excluded.sort_order;

insert into public.auditoriums (
  id, branch_id, code, display_name, screen_type, screen_width_m, screen_height_m,
  screen_curve_radius_m, distance_to_first_row_m, row_pitch_m, riser_height_m,
  glb_model_url, model_config_json, seat_layout_json, sort_order
) values (
  '00000000-0000-4000-8000-000000001102', '00000000-0000-4000-8000-000000000101', 'GLS', 'GLS Ref (Ref: GLS)', 'giant',
  19.6, 8.2, 34,
  4.9, 1.1, 0.42,
  null, null, '{"aisleWidthM":2.4,"sideAisleWidthM":1.3,"screenBottomM":0.85,"flatFrontRows":1,"backSpaceM":1.8,"idealFovDeg":58,"acousticCenter":[0,15],"zones":{"normal":{"labelTh":"ที่นั่งปกติ","labelEn":"Normal"},"honeymoon":{"labelTh":"ฮันนีมูน","labelEn":"Honeymoon"},"double_sofa":{"labelTh":"ดับเบิลโซฟา (คู่)","labelEn":"Double Sofa"},"premium":{"labelTh":"พรีเมียม","labelEn":"Premium"},"opera":{"labelTh":"โอเปร่าแชร์ (VIP)","labelEn":"Opera Chair"}},"rows":[{"label":"O","zone":"normal","blocks":[13,13]},{"label":"N","zone":"normal","blocks":[13,13]},{"label":"M","zone":"normal","blocks":[13,13]},{"label":"L","zone":"normal","blocks":[13,13]},{"label":"K","zone":"normal","blocks":[13,13]},{"label":"J","zone":"normal","blocks":[13,13]},{"label":"I","zone":"normal","blocks":[13,13]},{"label":"H","zone":"normal","blocks":[13,13]},{"label":"G","zone":"normal","blocks":[13,13],"gapBeforeM":1.45},{"label":"F","zone":"normal","blocks":[13,13]},{"label":"E","zone":"normal","blocks":[13,13]},{"label":"D","zone":"normal","blocks":[13,13]},{"label":"C","zone":"honeymoon","blocks":[13,13]},{"label":"B","zone":"honeymoon","blocks":[13,13]},{"label":"A","zone":"opera","blocks":[30],"seatWidthM":0.58,"pitchM":1.2},{"label":"VP","zone":"opera","blocks":[2,2,2,2,2,2,2,2,2],"gapBeforeM":0.85,"pitchM":1.75,"seatWidthM":0.74,"blockGapM":0.52}]}'::jsonb, 2
) on conflict (id) do update set
  code = excluded.code,
  display_name = excluded.display_name,
  screen_type = excluded.screen_type,
  screen_width_m = excluded.screen_width_m,
  screen_height_m = excluded.screen_height_m,
  screen_curve_radius_m = excluded.screen_curve_radius_m,
  distance_to_first_row_m = excluded.distance_to_first_row_m,
  row_pitch_m = excluded.row_pitch_m,
  riser_height_m = excluded.riser_height_m,
  seat_layout_json = excluded.seat_layout_json,
  sort_order = excluded.sort_order;

insert into public.auditoriums (
  id, branch_id, code, display_name, screen_type, screen_width_m, screen_height_m,
  screen_curve_radius_m, distance_to_first_row_m, row_pitch_m, riser_height_m,
  glb_model_url, model_config_json, seat_layout_json, sort_order
) values (
  '00000000-0000-4000-8000-000000001004', '00000000-0000-4000-8000-000000000101', 'T04', 'Theater 04 (Ref: Theater 4)', 'standard',
  15.6, 6.5, 48,
  4.8, 1.08, 0.36,
  null, null, '{"aisleWidthM":1.1,"sideAisleWidthM":1.2,"screenBottomM":1.05,"flatFrontRows":1,"backSpaceM":1.8,"idealFovDeg":50,"zones":{"normal":{"labelTh":"ที่นั่งปกติ","labelEn":"Normal"},"honeymoon":{"labelTh":"ฮันนีมูน","labelEn":"Honeymoon"},"double_sofa":{"labelTh":"ดับเบิลโซฟา (คู่)","labelEn":"Double Sofa"},"premium":{"labelTh":"พรีเมียม","labelEn":"Premium"},"opera":{"labelTh":"โอเปร่าแชร์ (VIP)","labelEn":"Opera Chair"}},"rows":[{"label":"O","zone":"normal","blocks":[22]},{"label":"N","zone":"normal","blocks":[22]},{"label":"M","zone":"normal","blocks":[22]},{"label":"L","zone":"normal","blocks":[22]},{"label":"K","zone":"normal","blocks":[22]},{"label":"J","zone":"normal","blocks":[22]},{"label":"I","zone":"normal","blocks":[22]},{"label":"H","zone":"normal","blocks":[22]},{"label":"G","zone":"normal","blocks":[22],"gapBeforeM":1.4},{"label":"F","zone":"normal","blocks":[22]},{"label":"E","zone":"normal","blocks":[22]},{"label":"D","zone":"normal","blocks":[22]},{"label":"C","zone":"honeymoon","blocks":[22]},{"label":"B","zone":"honeymoon","blocks":[22]},{"label":"A","zone":"honeymoon","blocks":[22]},{"label":"VP","zone":"opera","blocks":[2,2,2,2,2,2],"gapBeforeM":0.85,"pitchM":1.7,"seatWidthM":0.72,"blockGapM":0.72}]}'::jsonb, 3
) on conflict (id) do update set
  code = excluded.code,
  display_name = excluded.display_name,
  screen_type = excluded.screen_type,
  screen_width_m = excluded.screen_width_m,
  screen_height_m = excluded.screen_height_m,
  screen_curve_radius_m = excluded.screen_curve_radius_m,
  distance_to_first_row_m = excluded.distance_to_first_row_m,
  row_pitch_m = excluded.row_pitch_m,
  riser_height_m = excluded.riser_height_m,
  seat_layout_json = excluded.seat_layout_json,
  sort_order = excluded.sort_order;

insert into public.auditoriums (
  id, branch_id, code, display_name, screen_type, screen_width_m, screen_height_m,
  screen_curve_radius_m, distance_to_first_row_m, row_pitch_m, riser_height_m,
  glb_model_url, model_config_json, seat_layout_json, sort_order
) values (
  '00000000-0000-4000-8000-000000001007', '00000000-0000-4000-8000-000000000101', 'T07', 'Theater 07 (Ref: Theater 7)', 'standard',
  10.8, 4.6, 40,
  4.2, 1.05, 0.34,
  null, null, '{"aisleWidthM":1,"sideAisleWidthM":1.15,"screenBottomM":1,"flatFrontRows":1,"backSpaceM":1.6,"idealFovDeg":46,"zones":{"normal":{"labelTh":"ที่นั่งปกติ","labelEn":"Normal"},"honeymoon":{"labelTh":"ฮันนีมูน","labelEn":"Honeymoon"},"double_sofa":{"labelTh":"ดับเบิลโซฟา (คู่)","labelEn":"Double Sofa"},"premium":{"labelTh":"พรีเมียม","labelEn":"Premium"},"opera":{"labelTh":"โอเปร่าแชร์ (VIP)","labelEn":"Opera Chair"}},"rows":[{"label":"M","zone":"normal","blocks":[11]},{"label":"L","zone":"normal","blocks":[11]},{"label":"K","zone":"normal","blocks":[11]},{"label":"J","zone":"normal","blocks":[11]},{"label":"I","zone":"normal","blocks":[11]},{"label":"H","zone":"normal","blocks":[11],"gapBeforeM":1.35},{"label":"G","zone":"normal","blocks":[11]},{"label":"F","zone":"normal","blocks":[11]},{"label":"E","zone":"normal","blocks":[11]},{"label":"D","zone":"normal","blocks":[11]},{"label":"C","zone":"normal","blocks":[11]},{"label":"B","zone":"honeymoon","blocks":[11]},{"label":"A","zone":"honeymoon","blocks":[11]}]}'::jsonb, 4
) on conflict (id) do update set
  code = excluded.code,
  display_name = excluded.display_name,
  screen_type = excluded.screen_type,
  screen_width_m = excluded.screen_width_m,
  screen_height_m = excluded.screen_height_m,
  screen_curve_radius_m = excluded.screen_curve_radius_m,
  distance_to_first_row_m = excluded.distance_to_first_row_m,
  row_pitch_m = excluded.row_pitch_m,
  riser_height_m = excluded.riser_height_m,
  seat_layout_json = excluded.seat_layout_json,
  sort_order = excluded.sort_order;

insert into public.auditoriums (
  id, branch_id, code, display_name, screen_type, screen_width_m, screen_height_m,
  screen_curve_radius_m, distance_to_first_row_m, row_pitch_m, riser_height_m,
  glb_model_url, model_config_json, seat_layout_json, sort_order
) values (
  '00000000-0000-4000-8000-000000001008', '00000000-0000-4000-8000-000000000101', 'T08', 'Theater 08 (Ref: Theater 8)', 'standard',
  12.6, 5.3, 42,
  4.3, 1.06, 0.35,
  null, null, '{"aisleWidthM":1,"sideAisleWidthM":1.15,"screenBottomM":1,"flatFrontRows":1,"backSpaceM":1.6,"idealFovDeg":48,"zones":{"normal":{"labelTh":"ที่นั่งปกติ","labelEn":"Normal"},"honeymoon":{"labelTh":"ฮันนีมูน","labelEn":"Honeymoon"},"double_sofa":{"labelTh":"ดับเบิลโซฟา (คู่)","labelEn":"Double Sofa"},"premium":{"labelTh":"พรีเมียม","labelEn":"Premium"},"opera":{"labelTh":"โอเปร่าแชร์ (VIP)","labelEn":"Opera Chair"}},"rows":[{"label":"K","zone":"normal","blocks":[16]},{"label":"J","zone":"normal","blocks":[16]},{"label":"I","zone":"normal","blocks":[16]},{"label":"H","zone":"normal","blocks":[16],"gapBeforeM":1.35},{"label":"G","zone":"normal","blocks":[16]},{"label":"F","zone":"normal","blocks":[16]},{"label":"E","zone":"normal","blocks":[16]},{"label":"D","zone":"normal","blocks":[16]},{"label":"C","zone":"normal","blocks":[16]},{"label":"B","zone":"honeymoon","blocks":[16]},{"label":"A","zone":"honeymoon","blocks":[16]}]}'::jsonb, 5
) on conflict (id) do update set
  code = excluded.code,
  display_name = excluded.display_name,
  screen_type = excluded.screen_type,
  screen_width_m = excluded.screen_width_m,
  screen_height_m = excluded.screen_height_m,
  screen_curve_radius_m = excluded.screen_curve_radius_m,
  distance_to_first_row_m = excluded.distance_to_first_row_m,
  row_pitch_m = excluded.row_pitch_m,
  riser_height_m = excluded.riser_height_m,
  seat_layout_json = excluded.seat_layout_json,
  sort_order = excluded.sort_order;

insert into public.auditoriums (
  id, branch_id, code, display_name, screen_type, screen_width_m, screen_height_m,
  screen_curve_radius_m, distance_to_first_row_m, row_pitch_m, riser_height_m,
  glb_model_url, model_config_json, seat_layout_json, sort_order
) values (
  '00000000-0000-4000-8000-000000001009', '00000000-0000-4000-8000-000000000101', 'T09', 'Theater 09 (Ref: Theater 9 / Kids-style)', 'standard',
  13.8, 5.8, 45,
  4.4, 1.08, 0.34,
  null, null, '{"aisleWidthM":1,"sideAisleWidthM":1.2,"screenBottomM":1,"flatFrontRows":1,"backSpaceM":1.6,"idealFovDeg":48,"zones":{"normal":{"labelTh":"ที่นั่งปกติ","labelEn":"Normal"},"honeymoon":{"labelTh":"ฮันนีมูน","labelEn":"Honeymoon"},"double_sofa":{"labelTh":"ดับเบิลโซฟา (คู่)","labelEn":"Double Sofa"},"premium":{"labelTh":"พรีเมียม","labelEn":"Premium"},"opera":{"labelTh":"โอเปร่าแชร์ (VIP)","labelEn":"Opera Chair"}},"rows":[{"label":"K","zone":"double_sofa","blocks":[2,2,2,2,2,2],"seatWidthM":0.62,"blockGapM":0.44,"pitchM":1.45,"align":"left"},{"label":"J","zone":"double_sofa","blocks":[2,2,2,2,2,2],"seatWidthM":0.62,"blockGapM":0.44,"pitchM":1.45,"align":"left"},{"label":"I","zone":"double_sofa","blocks":[2,2,2,2,2,2,2],"seatWidthM":0.62,"blockGapM":0.44,"pitchM":1.45,"align":"left"},{"label":"H","zone":"normal","blocks":[17],"gapBeforeM":1.4,"align":"left"},{"label":"G","zone":"normal","blocks":[17],"align":"left"},{"label":"F","zone":"normal","blocks":[17],"align":"left"},{"label":"E","zone":"normal","blocks":[17],"align":"left"},{"label":"D","zone":"normal","blocks":[19],"align":"left"},{"label":"C","zone":"honeymoon","blocks":[19],"align":"left"},{"label":"B","zone":"honeymoon","blocks":[19],"align":"left"},{"label":"A","zone":"honeymoon","blocks":[19],"align":"left"}]}'::jsonb, 6
) on conflict (id) do update set
  code = excluded.code,
  display_name = excluded.display_name,
  screen_type = excluded.screen_type,
  screen_width_m = excluded.screen_width_m,
  screen_height_m = excluded.screen_height_m,
  screen_curve_radius_m = excluded.screen_curve_radius_m,
  distance_to_first_row_m = excluded.distance_to_first_row_m,
  row_pitch_m = excluded.row_pitch_m,
  riser_height_m = excluded.riser_height_m,
  seat_layout_json = excluded.seat_layout_json,
  sort_order = excluded.sort_order;

insert into public.auditoriums (
  id, branch_id, code, display_name, screen_type, screen_width_m, screen_height_m,
  screen_curve_radius_m, distance_to_first_row_m, row_pitch_m, riser_height_m,
  glb_model_url, model_config_json, seat_layout_json, sort_order
) values (
  '00000000-0000-4000-8000-000000001010', '00000000-0000-4000-8000-000000000101', 'T10', 'Theater 10 (Ref: Theater 10)', 'standard',
  12.4, 5.2, 40,
  4.2, 1.05, 0.35,
  null, null, '{"aisleWidthM":1,"sideAisleWidthM":1.15,"screenBottomM":1,"flatFrontRows":1,"backSpaceM":1.6,"idealFovDeg":47,"zones":{"normal":{"labelTh":"ที่นั่งปกติ","labelEn":"Normal"},"honeymoon":{"labelTh":"ฮันนีมูน","labelEn":"Honeymoon"},"double_sofa":{"labelTh":"ดับเบิลโซฟา (คู่)","labelEn":"Double Sofa"},"premium":{"labelTh":"พรีเมียม","labelEn":"Premium"},"opera":{"labelTh":"โอเปร่าแชร์ (VIP)","labelEn":"Opera Chair"}},"rows":[{"label":"K","zone":"normal","blocks":[16]},{"label":"J","zone":"normal","blocks":[16]},{"label":"I","zone":"normal","blocks":[16]},{"label":"H","zone":"normal","blocks":[16],"gapBeforeM":1.35},{"label":"G","zone":"normal","blocks":[16]},{"label":"F","zone":"normal","blocks":[16]},{"label":"E","zone":"normal","blocks":[16]},{"label":"D","zone":"normal","blocks":[16]},{"label":"C","zone":"normal","blocks":[16]},{"label":"B","zone":"honeymoon","blocks":[16]},{"label":"A","zone":"honeymoon","blocks":[16]}]}'::jsonb, 7
) on conflict (id) do update set
  code = excluded.code,
  display_name = excluded.display_name,
  screen_type = excluded.screen_type,
  screen_width_m = excluded.screen_width_m,
  screen_height_m = excluded.screen_height_m,
  screen_curve_radius_m = excluded.screen_curve_radius_m,
  distance_to_first_row_m = excluded.distance_to_first_row_m,
  row_pitch_m = excluded.row_pitch_m,
  riser_height_m = excluded.riser_height_m,
  seat_layout_json = excluded.seat_layout_json,
  sort_order = excluded.sort_order;

insert into public.auditoriums (
  id, branch_id, code, display_name, screen_type, screen_width_m, screen_height_m,
  screen_curve_radius_m, distance_to_first_row_m, row_pitch_m, riser_height_m,
  glb_model_url, model_config_json, seat_layout_json, sort_order
) values (
  '00000000-0000-4000-8000-000000001014', '00000000-0000-4000-8000-000000000101', 'T14', 'Theater 14 (Ref: Theater 14)', 'standard',
  12.8, 5.4, 44,
  4.4, 1.06, 0.35,
  null, null, '{"aisleWidthM":1,"sideAisleWidthM":1.15,"screenBottomM":1,"flatFrontRows":1,"backSpaceM":1.6,"idealFovDeg":48,"zones":{"normal":{"labelTh":"ที่นั่งปกติ","labelEn":"Normal"},"honeymoon":{"labelTh":"ฮันนีมูน","labelEn":"Honeymoon"},"double_sofa":{"labelTh":"ดับเบิลโซฟา (คู่)","labelEn":"Double Sofa"},"premium":{"labelTh":"พรีเมียม","labelEn":"Premium"},"opera":{"labelTh":"โอเปร่าแชร์ (VIP)","labelEn":"Opera Chair"}},"rows":[{"label":"K","zone":"normal","blocks":[16]},{"label":"J","zone":"normal","blocks":[16]},{"label":"I","zone":"normal","blocks":[16]},{"label":"H","zone":"normal","blocks":[16],"gapBeforeM":1.35},{"label":"G","zone":"normal","blocks":[16]},{"label":"F","zone":"normal","blocks":[16]},{"label":"E","zone":"normal","blocks":[16]},{"label":"D","zone":"normal","blocks":[16]},{"label":"C","zone":"normal","blocks":[16]},{"label":"B","zone":"honeymoon","blocks":[16]},{"label":"A","zone":"honeymoon","blocks":[16]}]}'::jsonb, 8
) on conflict (id) do update set
  code = excluded.code,
  display_name = excluded.display_name,
  screen_type = excluded.screen_type,
  screen_width_m = excluded.screen_width_m,
  screen_height_m = excluded.screen_height_m,
  screen_curve_radius_m = excluded.screen_curve_radius_m,
  distance_to_first_row_m = excluded.distance_to_first_row_m,
  row_pitch_m = excluded.row_pitch_m,
  riser_height_m = excluded.riser_height_m,
  seat_layout_json = excluded.seat_layout_json,
  sort_order = excluded.sort_order;

insert into public.auditoriums (
  id, branch_id, code, display_name, screen_type, screen_width_m, screen_height_m,
  screen_curve_radius_m, distance_to_first_row_m, row_pitch_m, riser_height_m,
  glb_model_url, model_config_json, seat_layout_json, sort_order
) values (
  '00000000-0000-4000-8000-000000001015', '00000000-0000-4000-8000-000000000101', 'T15', 'Theater 15 (Ref: Theater 15)', 'standard',
  15, 6.3, 46,
  4.7, 1.08, 0.37,
  null, null, '{"aisleWidthM":1.1,"sideAisleWidthM":1.2,"screenBottomM":1.05,"flatFrontRows":1,"backSpaceM":1.7,"idealFovDeg":50,"zones":{"normal":{"labelTh":"ที่นั่งปกติ","labelEn":"Normal"},"honeymoon":{"labelTh":"ฮันนีมูน","labelEn":"Honeymoon"},"double_sofa":{"labelTh":"ดับเบิลโซฟา (คู่)","labelEn":"Double Sofa"},"premium":{"labelTh":"พรีเมียม","labelEn":"Premium"},"opera":{"labelTh":"โอเปร่าแชร์ (VIP)","labelEn":"Opera Chair"}},"rows":[{"label":"N","zone":"normal","blocks":[20]},{"label":"M","zone":"normal","blocks":[20]},{"label":"L","zone":"normal","blocks":[20]},{"label":"K","zone":"normal","blocks":[20]},{"label":"J","zone":"normal","blocks":[20]},{"label":"I","zone":"normal","blocks":[20]},{"label":"H","zone":"normal","blocks":[20],"gapBeforeM":1.4},{"label":"G","zone":"normal","blocks":[20]},{"label":"F","zone":"normal","blocks":[20]},{"label":"E","zone":"normal","blocks":[20]},{"label":"D","zone":"normal","blocks":[20]},{"label":"C","zone":"normal","blocks":[20]},{"label":"B","zone":"honeymoon","blocks":[20]},{"label":"A","zone":"honeymoon","blocks":[20]}]}'::jsonb, 9
) on conflict (id) do update set
  code = excluded.code,
  display_name = excluded.display_name,
  screen_type = excluded.screen_type,
  screen_width_m = excluded.screen_width_m,
  screen_height_m = excluded.screen_height_m,
  screen_curve_radius_m = excluded.screen_curve_radius_m,
  distance_to_first_row_m = excluded.distance_to_first_row_m,
  row_pitch_m = excluded.row_pitch_m,
  riser_height_m = excluded.riser_height_m,
  seat_layout_json = excluded.seat_layout_json,
  sort_order = excluded.sort_order;
