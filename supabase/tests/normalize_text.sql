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
