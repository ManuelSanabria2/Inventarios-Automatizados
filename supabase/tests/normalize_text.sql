-- Ejecutar con psql -v ON_ERROR_STOP=1 -f supabase/tests/normalize_text.sql
do $$
declare
  caso record;
  resultado text;
  total integer := 0;
begin
  for caso in select * from (values
    ('CÓDO 3/4"', 'codo 3/4 in'),
    ('3/4 pulgadas', '3/4 in'),
    ('1/2 PULGADAS', '1/2 in'),
    ('1/2 pulg', '1/2 in'),
    ('1/2"', '1/2 in'),
    ('1/2', '1/2'),
    ('Ø20  x  3 mm', 'o20 x 3 mm'),
    ('20MM X 50M', '20mm x 50m'),
    ('  TUBO    PVC ', 'tubo pvc'),
    ('áÉÍóÚ Ñ ü', 'aeiou n u'),
    ('Válvula-de_bola', 'valvula de bola'),
    ('A@#$%&B', 'a b'),
    ('12.50 mm', '12.50 mm'),
    ('2"x4"', '2 in x4 in'),
    ('pulgar pulgadasx', 'pulgar pulgadasx'),
    (E'\tCaja\n  AZUL\r', 'caja azul'),
    ('***', ''),
    ('', ''),
    ('T P a P ½"', 't p a p 1/2 in'),
    ('¾ pulg', '3/4 in'),
    ('¼”', '1/4 in'),
    ('⅜″', '3/8 in'),
    ('VÁLVULA Ø20×1/2', 'valvula o20 1/2'),
    ('20x1/2', '20x1/2'),
    ('50 mts', '50 mts'),
    ('2pulg', '2pulg'),
    ('pulg_2', 'pulg 2'),
    ('pulg.', 'in .'),
    ('codo(pulgadas)', 'codo in'),
    ('PULG/PULGADAS', 'in / in'),
    ('tubo 1,5 m', 'tubo 1 5 m'),
    ('AB-123.9', 'ab 123.9'),
    ('3 ⁄ 4', '3 / 4'),
    ('A+B & C=D', 'a b c d'),
    ('ROSCÁDO   en  ACERO', 'roscado en acero'),
    ('Año 2026', 'ano 2026'),
    ('Cable ２０㎜', 'cable 20mm'),
    ('Cœur Æ ß', 'coeur ae ss'),
    ('“llave”', 'in llave in'),
    ('1½ pulgadas', '1 1/2 in'),
    ('🛠️ — TÉ', 'te'),
    ('.../..', '.../..'),
    ('№ 2', 'no 2'),
    ('2 Ó 3', '2 o 3'),
    (null, null)
  ) as casos(entrada, esperado) loop
    resultado := public.normalize_text(caso.entrada);
    if resultado is distinct from caso.esperado then
      raise exception 'Entrada [%], esperado [%], obtenido [%]', caso.entrada, caso.esperado, resultado;
    end if;
    total := total + 1;
  end loop;
  raise notice '% casos correctos', total;
end;
$$;
