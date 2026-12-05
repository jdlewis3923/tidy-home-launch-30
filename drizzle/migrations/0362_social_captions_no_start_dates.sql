DO $m$
DECLARE pairs text[][] := ARRAY[
 ['Main launch December 7; founding paid visits start the week of December 14.','Service begins this December. We''ll confirm your exact first visit date and time before you''re ever charged.'],
 ['Lanzamiento principal el 7 de diciembre; visitas pagadas fundadoras desde la semana del 14 de diciembre.','El servicio comienza este diciembre. Confirmaremos la fecha exacta de su primera visita antes de cualquier cobro.'],
 ['Founding first paid visits start the week of December 14.','Service begins this December. We''ll confirm your exact first visit date and time before you''re ever charged.'],
 ['Las primeras visitas pagadas fundadoras comienzan la semana del 14 de diciembre.','El servicio comienza este diciembre. Confirmaremos la fecha exacta de su primera visita antes de cualquier cobro.']];
 i int;
BEGIN
 FOR i IN 1..array_length(pairs,1) LOOP
  UPDATE public.social_launch_posts SET
    caption=replace(caption,pairs[i][1],pairs[i][2]),
    template_copy=replace(template_copy,pairs[i][1],pairs[i][2]),
    updated_at=now()
  WHERE posted_at IS NULL AND id IN ('838b5be3-c059-4781-b9ec-0b8e849a29d6','bee1308a-c0f5-4535-802e-f94ffb9fabad');
 END LOOP;
END $m$;