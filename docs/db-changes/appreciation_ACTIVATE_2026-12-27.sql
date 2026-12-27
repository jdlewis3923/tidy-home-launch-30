-- RUN ONLY AFTER THE OWNER APPROVES THE STRIPE TEST RESULTS. Data only (no schema change).
-- 1) Website chat + text assistant knowledge (live row = newest by updated_at).
UPDATE public.chatbot_knowledge
SET content = content || E'\n\n## TIDY APPRECIATION BENEFITS (senior and military savings)\n'
  || E'- Tidy offers 10% off recurring memberships for seniors 55 and older, U.S. veterans and active-duty military.\n'
  || E'- It covers every recurring service on the membership (home, lawn, car). Not one-time jobs (Full Detail, Deep Clean, paid add-ons) and not combined with yearly billing (which already saves 10%).\n'
  || E'- With a $50 introductory credit (founding, partner or referral), the 10% starts in month two. Without one, it starts on the first month.\n'
  || E'- One per membership. Earned referral credits still apply. Bundles still earn their free premium add-ons.\n'
  || E'- How to get it: choose "Senior or military savings?" on the price screen, or in Billing in the Customer Center, or ask Customer Care. The member confirms eligibility; Customer Care may contact them to verify. Never ask for documents by text. Pros never check age or military status.\n'
  || E'- Use it only when it fits the customer''s question. English: "Absolutely! Tidy offers 10% off recurring memberships for seniors 55 and older, veterans and active-duty military. Which service can we help you with?" Spanish: "¡Claro! Tidy ofrece un 10% de descuento en las membresías recurrentes para personas de 55 años o más, veteranos y militares en servicio activo. ¿En qué servicio te podemos ayudar?"\n',
    updated_at = now()
WHERE id = (SELECT id FROM public.chatbot_knowledge ORDER BY updated_at DESC LIMIT 1);

-- 2) Turn the benefit on everywhere (site sections, quote, Customer Center, checkout, renewal).
UPDATE public.roadmap_initiatives SET switch_on = true WHERE switch_key = 'appreciation_benefits';
